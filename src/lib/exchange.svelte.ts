/**
 * Austausch in der Familie: Dienstschicht zwischen Oberfläche und Kernmodul.
 *
 * Senden:   `preview()` → `create()` → `save()` bzw. `mail()`
 * Empfangen: `openPath()`/`openBytes()` → `answer()` für offene Zuordnungen →
 *            `apply()`; die Vorschau steht in `exchange.incoming.plan`.
 *
 * Übernommen wird in einem Schritt (`app.commit`), also mit Strg+Z rückgängig
 * zu machen; gespeichert wird wie immer erst durch den Nutzer.
 */
import {
  aiProvenance,
  mediaMimeType,
  GedcomModel,
  ExchangeError,
  applyImport,
  buildExchange,
  createEmptyTree,
  draftExchange,
  ensureUids,
  exchangeFileName,
  formerMediaNames,
  matchPersons,
  nameOf,
  newUid,
  notSameKey,
  noteExchange,
  packExchange,
  parseMediaLog,
  parseGedcom,
  planImport,
  requiredMedia,
  resolveMatch,
  serializeGedcom,
  uidOf,
  unpackExchange,
  UID_RECORD_TAGS,
  type Decision,
  type ExchangeContentOptions,
  type ExchangeDraft,
  type ExchangePackage,
  type ExchangeSettings,
  type ImportPlan,
  type PersonMatch,
} from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { treeSettings } from "./settings.svelte";
import { api } from "./api";
import { i18n } from "./i18n.svelte";
import { APP_VERSION, openExternal } from "./links";
import { IS_DEMO, IS_DESKTOP, saveBinaryFile } from "./platform";
import { demo } from "./demo.svelte";
import { desktop, errorText } from "./platform/desktop";
import { invalidateMediaCache, readMediaBytes } from "./media";
import { openLocalPath } from "./local-file";

export interface SendOptions extends ExchangeContentOptions {
  /** Name, unter dem das Paket verschickt wird. */
  senderName: string;
  /** An wen das Paket geht (frei wählbar, für die Übersicht). */
  recipient: string;
  message: string;
}

export interface CreatedPackage {
  bytes: Uint8Array;
  fileName: string;
  draft: ExchangeDraft;
  /** Fotos, die nicht mitgeschickt werden konnten (Datei fehlt oder kein Bild). */
  skippedMedia: string[];
  recipient: string;
  created: Date;
}

export interface IncomingPackage {
  fileName: string;
  pkg: ExchangePackage;
  /** Inhalt des Pakets als Modell (wird beim Übernehmen nicht verändert). */
  model: GedcomModel;
  matches: PersonMatch[];
  /** Vorschau; null, solange Zuordnungen offen sind. */
  plan: ImportPlan | null;
  /** Dieses Paket wurde schon einmal übernommen. */
  alreadyReceived: boolean;
  /** Stand des eigenen Stammbaums, auf den sich Zuordnung und Vorschau beziehen. */
  base: GedcomModel;
  /** Vorschläge einer KI (kein Paket von Verwandten): Quelle „KI-Vorschlag (ungeprüft)“, kein Kontakt. */
  ai?: { modelName?: string };
}

export interface ImportSummary {
  accepted: number;
  newPersons: number;
  changedPersons: number;
  /** Eine betroffene Person zum Hinspringen. */
  firstPerson?: string;
  /** Fotos, die nicht gespeichert werden konnten. */
  failedMedia: number;
}

/** Text einer Fehlermeldung beim Öffnen eines Pakets. */
export function exchangeErrorText(e: unknown): string {
  if (e instanceof ExchangeError) {
    const texts = i18n.t.exchangeCommon.errors as Record<string, string>;
    return texts[e.code] ?? e.message;
  }
  return errorText(e);
}

class ExchangeState {
  /** Geöffnetes Paket in der Durchsicht (unveränderlich; Änderungen ersetzen das Objekt). */
  incoming = $state.raw<IncomingPackage | null>(null);
  /** Paket, das geöffnet wurde, bevor ein Stammbaum offen war. */
  pendingPath = $state<string | null>(null);
  busy = $state(false);
  private previews = new Map<string, string>();
  private declined: string[] = [];
  /** Dateinamen vor „Medien sortieren…“: Verwandte schicken Fotos noch unter ihnen. */
  private formerNames: ReadonlyMap<string, string[]> = new Map();

  get settings(): ExchangeSettings {
    return treeSettings.data.exchange;
  }

  /** Ob sich der eigene Stammbaum geändert hat, seit die Vorschau berechnet wurde. */
  get stale(): boolean {
    return !!this.incoming && this.incoming.base !== app.model;
  }

  /** Offene Fragen „Ist das dieselbe Person?“. */
  get questions(): PersonMatch[] {
    return this.incoming?.matches.filter((m) => m.kind === "ask") ?? [];
  }

  // --- Senden --------------------------------------------------------------

  /** Datensätze, die vor dem ersten Senden noch eine Kennung bekommen. */
  missingUids(): number {
    return app.model?.file.records.filter((r) => r.xref && UID_RECORD_TAGS.includes(r.tag) && !uidOf(r)).length ?? 0;
  }

  /** Was mit diesen Einstellungen verschickt würde (ohne etwas zu ändern). */
  preview(options: ExchangeContentOptions): ExchangeDraft | null {
    return app.model ? draftExchange(app.model, options) : null;
  }

  /**
   * Erstellt das Paket. Vergibt vorher fehlende Kennungen (eine rückgängig
   * machbare Änderung am Stammbaum) und merkt sich den Absendernamen.
   */
  async create(options: SendOptions): Promise<CreatedPackage> {
    if (!app.model) throw new Error("kein Stammbaum offen");
    this.busy = true;
    try {
      if (app.canEdit && this.missingUids() > 0) app.commit((m) => void ensureUids(m));
      const treeId = this.settings.treeId || newUid();
      const senderName = options.senderName.trim();
      if (treeId !== this.settings.treeId || senderName !== this.settings.senderName) {
        await treeSettings.update({ exchange: { ...this.settings, treeId, senderName } });
      }
      const created = new Date();
      const draft = draftExchange(app.model, options);
      const { pkg, skippedMedia } = await buildExchange(
        draft,
        {
          sender: { name: senderName, id: treeId },
          recipient: options.recipient,
          message: options.message,
          app: `Stemmly ${APP_VERSION}`,
          living: options.living,
          now: created,
        },
        readMedia,
      );
      return { bytes: packExchange(pkg), fileName: exchangeFileName(senderName, created), draft, skippedMedia, recipient: options.recipient.trim(), created };
    } finally {
      this.busy = false;
    }
  }

  /** Speichert das Paket (Desktop: Speichern-Dialog, Web: Download). Liefert den Pfad, true (Web) oder null bei Abbruch. */
  async save(created: CreatedPackage): Promise<string | true | null> {
    let result: string | true | null;
    if (IS_DESKTOP) {
      result = await desktop.savePackage(created.fileName, created.bytes);
    } else {
      await saveBinaryFile(created.fileName, created.bytes, "application/zip", i18n.t.desktopDialogs.filterPackage);
      result = true;
    }
    if (result && created.recipient) {
      await treeSettings.update({ exchange: noteExchange(this.settings, { name: created.recipient }, "sent", created.created) });
    }
    return result;
  }

  /**
   * „Per E-Mail senden“: speichert das Paket, öffnet eine neue Nachricht im
   * Mailprogramm und zeigt die Datei im Dateimanager — anhängen muss der
   * Nutzer sie selbst (ein Mailprogramm lässt sich von außen keinen Anhang
   * geben).
   */
  async mail(created: CreatedPackage): Promise<string | true | null> {
    const saved = await this.save(created);
    if (!saved) return null;
    const t = i18n.t.exchangeCommon;
    const url = `mailto:?subject=${encodeURIComponent(t.mailSubject(this.settings.senderName))}&body=${encodeURIComponent(t.mailBody(created.fileName))}`;
    await openExternal(url);
    if (IS_DESKTOP && typeof saved === "string") {
      try {
        await desktop.revealInFolder(saved);
      } catch {
        // ohne Dateimanager: die Datei liegt trotzdem am gewählten Ort
      }
    }
    return saved;
  }

  // --- Empfangen -------------------------------------------------------------

  /** Desktop: öffnet ein Paket per Pfad. Ohne offenen Stammbaum wird es vorgemerkt. */
  async openPath(path: string): Promise<string | null> {
    if (!app.model) {
      this.pendingPath = path;
      return null;
    }
    try {
      return await this.openBytes(await desktop.readPackage(path), path.split(/[\\/]/).pop() ?? path);
    } catch (e) {
      return exchangeErrorText(e);
    }
  }

  /** Öffnet das vorgemerkte Paket, sobald ein Stammbaum offen ist. */
  async openPending(): Promise<string | null> {
    const path = this.pendingPath;
    if (!path || !app.model) return null;
    this.pendingPath = null;
    return this.openPath(path);
  }

  /**
   * Desktop: fängt mit dem vorgemerkten Paket einen neuen Stammbaum an — für
   * Verwandte, die noch keinen eigenen haben. Legt eine leere Datei an,
   * öffnet sie und zeigt das Paket zur Durchsicht; übernommen wird wie
   * immer erst mit „Übernehmen“, gespeichert erst durch den Nutzer.
   * Liefert einen Fehlertext oder null (auch bei Abbruch).
   */
  async startTreeFromPending(): Promise<string | null> {
    const path = this.pendingPath;
    if (!path || !IS_DESKTOP) return null;
    let bytes: Uint8Array;
    let pkg: ExchangePackage;
    try {
      bytes = await desktop.readPackage(path);
      pkg = await unpackExchange(bytes);
    } catch (e) {
      return exchangeErrorText(e);
    }
    const target = await desktop.pickNewGedcom(`${i18n.t.exchangeCommon.newTreeFileName}.ged`);
    if (!target) return null;
    try {
      await desktop.saveGedcom(target, createEmptyTree(pkg.manifest.recipient ?? ""), null);
    } catch (e) {
      return errorText(e);
    }
    const failed = await openLocalPath(target);
    if (failed) return failed;
    this.pendingPath = null;
    return this.openBytes(bytes, path.split(/[\\/]/).pop() ?? path);
  }

  /** Prüft und öffnet ein Paket; liefert einen Fehlertext oder null. */
  async openBytes(bytes: Uint8Array, fileName: string): Promise<string | null> {
    const log = IS_DESKTOP && app.localPath ? await desktop.mediaFolderInfo(app.localPath).then((i) => i.log, () => null) : null;
    this.formerNames = log ? formerMediaNames(parseMediaLog(log)) : new Map();
    if (!app.model) return i18n.t.exchangeCommon.needTree;
    this.busy = true;
    try {
      return this.openPackage(await unpackExchange(bytes), fileName);
    } catch (e) {
      return exchangeErrorText(e);
    } finally {
      this.busy = false;
    }
  }

  /** Öffnet ein Paket zur Durchsicht (auch eines aus Vorschlägen einer KI). */
  openPackage(pkg: ExchangePackage, fileName: string, ai?: { modelName?: string }): string | null {
    if (!app.model) return i18n.t.exchangeCommon.needTree;
    const model = new GedcomModel(parseGedcom(pkg.gedcom));
    if (model.individuals.size === 0) return i18n.t.exchangeCommon.errors.empty;
    this.close();
    this.declined = [];
    this.setIncoming(fileName, pkg, model, matchPersons(app.model, model, { placeholders: pkg.manifest.placeholders, notSame: this.settings.notSame }), ai);
    app.view = "family";
    return null;
  }

  private setIncoming(fileName: string, pkg: ExchangePackage, model: GedcomModel, matches: PersonMatch[], ai = this.incoming?.ai) {
    const base = app.model!;
    const open = matches.some((m) => m.kind === "ask");
    this.incoming = {
      fileName,
      pkg,
      model,
      matches,
      plan: open ? null : planImport(base, model, matches, pkg.manifest, { formerNames: this.formerNames }),
      alreadyReceived: !ai && this.settings.received.includes(pkg.manifest.id),
      base,
      ai,
    };
  }

  /** Antwort auf „Ist das dieselbe Person?“: `local` = ja (diese), null = nein (neue Person). */
  answer(incoming: string, local: string | null): void {
    const cur = this.incoming;
    if (!cur) return;
    const matches = cur.matches.map((m) => ({ ...m, candidates: [...m.candidates] }));
    if (local === null) {
      const m = matches.find((x) => x.incoming === incoming);
      const theirs = cur.model.individuals.get(incoming);
      const mine = m?.local ? cur.base.individuals.get(m.local) : undefined;
      const key = theirs && mine ? notSameKey(theirs, mine) : undefined;
      if (key) this.declined.push(key);
    }
    resolveMatch(matches, incoming, local);
    this.setIncoming(cur.fileName, cur.pkg, cur.model, matches);
  }

  /** Berechnet Zuordnung und Vorschau neu (nach Änderungen am eigenen Stammbaum). */
  refresh(): void {
    const cur = this.incoming;
    if (!cur || !app.model) return;
    this.setIncoming(cur.fileName, cur.pkg, cur.model, matchPersons(app.model, cur.model, { placeholders: cur.pkg.manifest.placeholders, notSame: [...this.settings.notSame, ...this.declined] }));
  }

  /** Vorschaubild eines Fotos aus dem Paket (`ProposalItem.mediaFiles`). */
  mediaPreview(file: string): string | null {
    const bytes = this.incoming?.pkg.media.get(file);
    if (!bytes) return null;
    let url = this.previews.get(file);
    if (!url) {
      url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mediaMimeType(file) }));
      this.previews.set(file, url);
    }
    return url;
  }

  /** Name einer Person des Pakets bzw. des eigenen Stammbaums (für die Zuordnungsfragen). */
  personName(xref: string, side: "incoming" | "local"): string {
    const node = side === "incoming" ? this.incoming?.model.individuals.get(xref) : app.model?.individual(xref);
    return node ? nameOf(node).full : "";
  }

  /**
   * Übernimmt die angenommenen Vorschläge als eine rückgängig machbare
   * Änderung. Wirft mit lesbarem Text, wenn etwas nicht geht; der Stammbaum
   * bleibt dann unverändert.
   */
  async apply(decisions: Record<string, Decision>): Promise<ImportSummary> {
    const cur = this.incoming;
    if (!cur?.plan || !app.model) throw new Error(i18n.t.exchangeCommon.needTree);
    if (this.stale) throw new Error(i18n.t.exchangeCommon.stale);
    if (!app.canEdit) throw new Error(i18n.t.exchangeCommon.readOnly);
    this.busy = true;
    try {
      // 1. Fotos der angenommenen Vorschläge speichern
      const mediaPaths: Record<string, string> = {};
      let failedMedia = 0;
      for (const file of requiredMedia(cur.plan, decisions)) {
        const bytes = cur.pkg.media.get(file);
        if (!bytes) continue;
        try {
          mediaPaths[file] = await storeMedia(file, bytes);
        } catch {
          failedMedia += 1;
        }
      }
      // 2. Auf einer Kopie anwenden (frisch eingelesenes Paket, dieselbe Zuordnung → dieselben Vorschläge)
      const fresh = new GedcomModel(parseGedcom(cur.pkg.gedcom));
      const plan = planImport(app.model, fresh, cur.matches, cur.pkg.manifest, { formerNames: this.formerNames });
      const work = new GedcomModel(parseGedcom(serializeGedcom(app.model.file)));
      const created = new Date(cur.pkg.manifest.created);
      const result = applyImport(work, fresh, cur.matches, plan, {
        decisions,
        mediaPaths,
        // KI-Vorschläge tragen immer ihre Herkunft; Pakete von Verwandten nach Einstellung
        provenance: cur.ai
          ? { ...aiProvenance(cur.ai.modelName, created), created }
          : this.settings.provenance
            ? { sender: cur.pkg.manifest.sender.name, created }
            : null,
      });
      // 3. Als eine Änderung in den offenen Stammbaum übernehmen
      if (result.accepted > 0) {
        app.commit((m) => {
          m.file.records = result.model.file.records;
        }, true);
        invalidateMediaCache();
      }
      // 4. Merken: Paket übernommen, Kontakt, „nicht dieselbe Person“ (nicht bei KI-Vorschlägen)
      const sender = cur.pkg.manifest.sender;
      if (cur.ai) {
        const first = result.newPersons[0] ?? result.changedPersons[0];
        this.close();
        return { accepted: result.accepted, newPersons: result.newPersons.length, changedPersons: result.changedPersons.length, firstPerson: first, failedMedia };
      }
      let next = noteExchange(this.settings, { name: sender.name, id: sender.id || undefined }, "received", new Date());
      next = {
        ...next,
        received: [...new Set([...next.received, cur.pkg.manifest.id])],
        notSame: [...new Set([...next.notSame, ...this.declined])],
      };
      await treeSettings.update({ exchange: next });
      const first = result.newPersons[0] ?? result.changedPersons[0];
      this.close();
      return {
        accepted: result.accepted,
        newPersons: result.newPersons.length,
        changedPersons: result.changedPersons.length,
        firstPerson: first,
        failedMedia,
      };
    } finally {
      this.busy = false;
    }
  }

  /** Schließt das Paket, ohne etwas zu übernehmen. */
  close(): void {
    for (const url of this.previews.values()) URL.revokeObjectURL(url);
    this.previews.clear();
    this.incoming = null;
  }

  /** Herkunft übernommener Angaben als Quelle vermerken (Einstellung des Stammbaums). */
  async setProvenance(on: boolean): Promise<void> {
    await treeSettings.update({ exchange: { ...this.settings, provenance: on } });
  }
}

/** Liest ein Foto des offenen Stammbaums als Bytes (null, wenn es fehlt); auch für GEDZIP. */
export async function readMedia(path: string): Promise<Uint8Array | null> {
  // Internetadressen kommen nicht ins Paket (sonst würde ein fremder Server abgefragt)
  if (/^https?:\/\//.test(path)) return null;
  return readMediaBytes(path);
}

/** Speichert ein Foto aus einem Paket beim offenen Stammbaum; liefert den relativen Pfad. */
async function storeMedia(file: string, bytes: Uint8Array): Promise<string> {
  // laufende Nummer des Pakets („0007-“) wieder abnehmen: es bleibt der ursprüngliche Name
  const name = (file.split("/").pop() ?? file).replace(/^\d{4}-/, "");
  // der Server nimmt nur Bilder an und erkennt sie am Inhaltstyp
  if (app.treeId) return (await api.uploadMedia(app.treeId, new File([bytes as BlobPart], name, { type: mediaMimeType(name) }))).relPath;
  if (IS_DESKTOP && app.localPath) return desktop.importMediaBytes(app.localPath, name, bytes);
  if (IS_DEMO) return demo.storeMedia(name, bytes, mediaMimeType(name));
  throw new Error("kein Speicherort für Fotos");
}

export const exchange = new ExchangeState();
