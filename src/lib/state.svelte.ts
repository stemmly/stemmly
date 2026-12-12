import type { GedcomFile, GedcomNode } from "@stemmly/gedcom-core";
import { parseGedcom } from "@stemmly/gedcom-core";
import { serializeGedcom } from "@stemmly/gedcom-core";
import { GedcomModel } from "@stemmly/gedcom-core";
import { validate, importReport, type ImportReport } from "@stemmly/gedcom-core";
import { recordSnapshot, stampChanges } from "@stemmly/gedcom-core";
import { mergeThreeWay, type MergeSide, type RecordConflict } from "@stemmly/gedcom-core";

/** Offener Speicherkonflikt, den der Nutzer je Datensatz entscheidet. */
export interface PendingConflict {
  conflicts: RecordConflict[];
  mine: GedcomModel;
  theirs: GedcomModel;
  fromMine: number;
  fromTheirs: number;
  resolve: (choices: Record<string, MergeSide> | null) => void;
}
import { api, ApiError, type TreeFull, type TreeRole } from "./api";
import { ask, saveTextFile } from "./platform";
import { desktop, errorText, isCmdError, type LocalFile } from "./platform/desktop";
import { treeSettings } from "./settings.svelte";
import { addRecent } from "./platform/recent";

export type ViewId = "tree" | "list" | "pedigree" | "fan" | "relation" | "map" | "sources" | "research" | "stats";

export const VIEW_LABELS: Record<ViewId, string> = {
  tree: "Stammbaum",
  list: "Personen",
  pedigree: "Ahnentafel",
  fan: "Fächer",
  relation: "Verwandtschaft",
  map: "Karte",
  sources: "Quellen",
  research: "Prüfen",
  stats: "Statistik",
};

const MAX_UNDO = 100;

export type ResearchTab = "issues" | "gaps" | "integrity" | "duplicates" | "changes" | "tasks";

class AppState {
  model = $state<GedcomModel | null>(null);
  fileName = $state("");
  view = $state<ViewId>("tree");
  /** Aktiver Reiter der Ansicht „Prüfen“. */
  researchTab = $state<ResearchTab>("issues");
  /** Server hat lebende Personen für diesen Leser bereinigt (Anzahl), sonst null. */
  privacyFiltered = $state<number | null>(null);
  /** Importbericht der zuletzt geladenen Datei (null = ausgeblendet). */
  importReport = $state<ImportReport | null>(null);
  /**
   * Umschalter der Baumansichten: gewählte Elternfamilie je Person (Xref →
   * Familien-Xref), solange die Datei offen ist; sonst die bevorzugte.
   */
  parentChoice = $state<Record<string, string>>({});
  /** Person im Zentrum der Baum-/Tafel-Ansichten. */
  focusXref = $state<string | null>(null);
  /** Person im Detailpanel (null = Panel zu). */
  detailXref = $state<string | null>(null);
  /** Detailpanel im Bearbeitungsmodus. */
  editing = $state(false);
  dirty = $state(false);
  canUndo = $state(false);
  canRedo = $state(false);
  /** ID des serverseitig geladenen Baums (null = kein Server-Baum offen). */
  treeId = $state<string | null>(null);
  /** Aktuelle Server-Version des Baums (für optimistisches Sperren). */
  version = $state(0);
  /** Rolle des Nutzers am offenen Server-Baum (null = lokale Datei). */
  role = $state<TreeRole | null>(null);
  /** Desktop: absoluter Pfad der geöffneten lokalen .ged-Datei (null = keine). */
  localPath = $state<string | null>(null);
  /** Desktop: Datei war nicht UTF-8 → erstes Speichern als neue Datei vorschlagen. */
  convertedFrom = $state<string | null>(null);
  /** Desktop: Datei wurde außerhalb der App geändert (seit Öffnen/Speichern). */
  externalChange = $state(false);
  /** Wird bei Medien-Änderungen hochgezählt, um Bild-Anzeigen zu aktualisieren. */
  mediaVersion = $state(0);
  /** Speicherkonflikt mit offenen Entscheidungen (Dialog). */
  conflict = $state<PendingConflict | null>(null);
  /** Kurzer Hinweis als Banner (z. B. nach automatischem Zusammenführen). */
  notice = $state<string | null>(null);
  /** Server: Stand beim Laden bzw. letzten Speichern — Basis für Konflikte. */
  private baseText: string | null = null;
  /** Desktop: Inhalts-Fingerabdruck beim Öffnen/letzten Speichern (Konflikterkennung). */
  private localStamp: string | null = null;
  /** Desktop: `.bak` wird vor dem ersten Überschreiben pro Sitzung angelegt. */
  private backupDone = false;
  /** Undo/Redo als serialisierte Snapshots (Datei ist klein, Parsen ist billig). */
  private undoStack: string[] = [];
  private redoStack: string[] = [];

  load(text: string, fileName: string) {
    const file: GedcomFile = parseGedcom(text);
    const model = new GedcomModel(file);
    this.model = model;
    this.fileName = fileName;
    this.notice = null;
    this.importReport = importReport(model);
    this.localPath = null;
    this.localStamp = null;
    this.backupDone = false;
    this.externalChange = false;
    // Bild-URLs neu auflösen (gleiche relative Pfade in verschiedenen Bäumen).
    this.mediaVersion += 1;
    this.dirty = false;
    this.editing = false;
    this.undoStack = [];
    this.redoStack = [];
    this.syncUndoFlags();
    const first = model.file.records.find((r) => r.tag === "INDI");
    this.focusXref = first?.xref ?? null;
    this.detailXref = null;
    this.relationA = null;
    this.relationB = null;
    this.parentChoice = {};
  }

  /** Zeigt in den Baumansichten die angegebene Elternfamilie einer Person. */
  showParentFamily(xref: string, famXref: string) {
    this.parentChoice = { ...this.parentChoice, [xref]: famXref };
  }

  /** Baumansichten: zur nächsten Elternfamilie der Person wechseln. */
  cycleParentFamily(xref: string) {
    const indi = this.model?.individual(xref);
    if (!indi || !this.model) return;
    const fams = this.model.parentFamiliesOf(indi);
    if (fams.length < 2) return;
    const current = this.model.parentFamily(indi, "preferred", this.parentChoice[xref]);
    const i = fams.findIndex((p) => p.fam === current);
    this.showParentFamily(xref, fams[(i + 1) % fams.length].fam.xref!);
  }

  /** Lädt einen vom Server geholten Baum und merkt sich ID, Version und Rolle. */
  loadServerTree(tree: TreeFull) {
    this.load(tree.gedcomText, tree.name);
    this.baseText = tree.gedcomText;
    this.treeId = tree.id;
    this.version = tree.version;
    this.role = tree.role;
    this.privacyFiltered = tree.privacy?.filtered ? tree.privacy.living : null;
    // Bereinigte Fassung: Importbericht bezieht sich nicht auf den echten Baum
    if (this.privacyFiltered !== null) this.importReport = null;
    void treeSettings.open({ kind: "server", treeId: tree.id, canWrite: tree.role !== "viewer" }, tree.id);
  }

  /** Desktop: lädt eine lokale GEDCOM-Datei (voller Schreibzugriff). */
  loadLocal(file: LocalFile) {
    this.load(file.text, file.name);
    this.treeId = null;
    this.version = 0;
    this.role = null;
    this.localPath = file.path;
    this.localStamp = file.stamp;
    this.privacyFiltered = null;
    desktop.setDefaultDirFromFile(file.path);
    void treeSettings.open({ kind: "desktop", path: file.path }, file.path);
    this.convertedFrom = null;
    this.noteConversion(file.convertedFrom);
  }

  /**
   * Merkt eine Umwandlung der Zeichenkodierung im Importbericht vor. Bei
   * lokalen Dateien gilt der Stand als geändert (die Platte hat noch die alte
   * Kodierung) und wird beim Speichern als neue Datei vorgeschlagen.
   */
  noteConversion(convertedFrom: string | undefined) {
    if (!convertedFrom || !this.model) return;
    this.importReport = { ...(this.importReport ?? importReport(this.model)), convertedFrom };
    if (this.localPath) {
      this.convertedFrom = convertedFrom;
      this.dirty = true;
    }
  }

  /** Ob der Nutzer den offenen Baum bearbeiten darf (alles außer Leserolle). */
  get canEdit(): boolean {
    return this.role !== "viewer";
  }

  /** Schließt den aktuellen Baum und kehrt zur Übersicht zurück. */
  closeTree() {
    treeSettings.close();
    this.baseText = null;
    this.notice = null;
    this.privacyFiltered = null;
    this.model = null;
    this.treeId = null;
    this.version = 0;
    this.role = null;
    this.fileName = "";
    this.localPath = null;
    this.localStamp = null;
    this.convertedFrom = null;
    this.externalChange = false;
    this.dirty = false;
    this.editing = false;
    this.detailXref = null;
    this.focusXref = null;
    this.undoStack = [];
    this.redoStack = [];
    this.syncUndoFlags();
  }

  focusPerson(): GedcomNode | undefined {
    return this.model?.individual(this.focusXref ?? undefined);
  }

  /** Verwandtschaftsrechner: Ausgangsperson A und (optional) Zielperson B. */
  relationA = $state<string | null>(null);
  relationB = $state<string | null>(null);

  /** Öffnet den Verwandtschaftsrechner mit `xref` als Person B. */
  showRelation(xref: string) {
    this.relationA ??= this.homeXref();
    if (this.relationA === xref) this.relationA = this.focusXref !== xref ? this.focusXref : null;
    this.relationB = xref;
    this.view = "relation";
  }

  /** Bezugsperson: die erste Person der Datei (bei MyHeritage der Baum-Eigentümer). */
  homeXref(): string | null {
    return this.model?.file.records.find((r) => r.tag === "INDI")?.xref ?? null;
  }

  /** Setzt Fokus (Baum-Zentrum) und öffnet das Detailpanel. */
  show(xref: string) {
    this.focusXref = xref;
    this.detailXref = xref;
  }

  // --- Bearbeiten ---

  /**
   * Führt eine Mutation am Baum aus: Snapshot für Undo, Mutation, dann
   * Modell-Indizes neu aufbauen (löst zugleich die Svelte-Reaktivität aus).
   */
  commit(mutate: (model: GedcomModel) => void) {
    if (!this.model) return;
    this.undoStack.push(serializeGedcom(this.model.file));
    if (this.undoStack.length > MAX_UNDO) this.undoStack.shift();
    this.redoStack = [];
    // Änderungsdatum (CHAN) an geänderten/neuen Datensätzen, abschaltbar
    const before = treeSettings.data.changeDates ? recordSnapshot(this.model.file) : null;
    mutate(this.model);
    if (before) stampChanges(this.model.file, before, new Date());
    this.model = new GedcomModel(this.model.file);
    this.dirty = true;
    this.syncUndoFlags();
  }

  undo() {
    this.restore(this.undoStack, this.redoStack);
  }

  redo() {
    this.restore(this.redoStack, this.undoStack);
  }

  private restore(from: string[], to: string[]) {
    if (!this.model || from.length === 0) return;
    to.push(serializeGedcom(this.model.file));
    this.model = new GedcomModel(parseGedcom(from.pop()!));
    this.dirty = true;
    this.syncUndoFlags();
    // Falls die gerade angezeigte Person nicht mehr existiert (rückgängig
    // gemachtes Anlegen), Auswahl bereinigen.
    if (this.detailXref && !this.model.individuals.has(this.detailXref)) {
      this.detailXref = null;
      this.editing = false;
    }
    if (this.focusXref && !this.model.individuals.has(this.focusXref)) {
      this.focusXref = this.model.file.records.find((r) => r.tag === "INDI")?.xref ?? null;
    }
  }

  private syncUndoFlags() {
    this.canUndo = this.undoStack.length > 0;
    this.canRedo = this.redoStack.length > 0;
  }

  /**
   * Speichert den Baum: Server-Baum per PUT mit Versionsprüfung, lokale Datei
   * (Desktop) atomar mit Konfliktprüfung, sonst als Download. Bei
   * strukturellen Problemen wird vor dem Überschreiben rückgefragt. Liefert
   * einen Fehlertext oder null.
   */
  async save(): Promise<string | null> {
    if (!this.model) return null;
    const text = serializeGedcom(this.model.file);

    const problems = validate(this.model);
    let force = false;
    if (problems.length > 0) {
      const ok = await ask(
        `Die Datei enthält ${problems.length} Problem(e):\n\n` +
          problems.slice(0, 10).join("\n") +
          "\n\nTrotzdem speichern?",
      );
      if (!ok) return "Speichern abgebrochen.";
      force = true;
    }

    if (this.treeId) return this.putToServer(text, force);
    if (this.localPath && this.convertedFrom) return this.saveConverted(text);
    if (this.localPath) return this.saveLocal(text, false);

    await saveTextFile(this.fileName || "stammbaum.ged", text);
    this.dirty = false;
    return null;
  }

  /**
   * Desktop: erste Speicherung einer umgewandelten Datei (ANSEL, ANSI …).
   * Vorschlag ist eine neue Datei, damit das Original für das Programm, das
   * es erzeugt hat, lesbar bleibt. „Nein“ überschreibt das Original (mit
   * Sicherung `.bak`).
   */
  private async saveConverted(text: string): Promise<string | null> {
    // Gramps-Dateien nie mit GEDCOM überschreiben: immer „Speichern unter“
    const gramps = !!this.convertedFrom?.startsWith("Gramps");
    const asNew =
      gramps ||
      (await ask(
        `Die Datei lag in ${this.convertedFrom} vor und wird jetzt als UTF-8 gespeichert.\n\n` +
          "Als neue Datei speichern? Das Original bleibt dann unverändert erhalten.\n" +
          "(„Nein“ überschreibt das Original; vorher wird eine Sicherung .bak angelegt.)",
      ));
    if (!asNew) {
      const err = await this.saveLocal(text, false);
      if (!err) this.convertedFrom = null;
      return err;
    }
    // Gramps-Datei → gleicher Name als .ged; umkodierte GEDCOM → „-utf8.ged“
    const isGed = /\.ged$/i.test(this.fileName);
    const base = this.fileName.replace(/\.(ged|gramps)$/i, "");
    const newPath = await desktop.pickSaveGedcom(isGed ? `${base}-utf8.ged` : `${base}.ged`);
    if (!newPath) return "Speichern abgebrochen.";
    try {
      this.localStamp = await desktop.saveGedcom(newPath, text, null, true);
    } catch (e) {
      return `Speichern fehlgeschlagen: ${errorText(e)}`;
    }
    this.localPath = newPath;
    this.fileName = newPath.split(/[\\/]/).pop() ?? newPath;
    this.backupDone = true;
    this.dirty = false;
    this.externalChange = false;
    this.convertedFrom = null;
    desktop.setDefaultDirFromFile(newPath);
    await treeSettings.moveTo({ kind: "desktop", path: newPath });
    addRecent(newPath, this.fileName);
    return null;
  }

  /**
   * Server-Konflikt (409): fremde Fassung holen und nach Datensätzen mit der
   * eigenen zusammenführen (Basis = Stand beim Laden/letzten Speichern).
   * Haben beide denselben Datensatz geändert, entscheidet der Nutzer.
   */
  private async mergeAndRetry(mineText: string, force: boolean): Promise<string | null> {
    const stale = "Konflikt: Der Baum wurde zwischenzeitlich geändert. Bitte neu laden — ungespeicherte Änderungen gehen dabei verloren.";
    if (!this.baseText || !this.treeId) return stale;
    let theirs: TreeFull;
    try {
      ({ tree: theirs } = await api.getTree(this.treeId));
    } catch {
      return stale;
    }
    if (theirs.privacy?.filtered) return stale;
    const merge = mergeThreeWay(this.baseText, mineText, theirs.gedcomText);
    let choices: Record<string, MergeSide> = {};
    if (merge.conflicts.length > 0) {
      const picked = await new Promise<Record<string, MergeSide> | null>((resolve) => {
        this.conflict = {
          conflicts: merge.conflicts,
          mine: new GedcomModel(parseGedcom(mineText)),
          theirs: new GedcomModel(parseGedcom(theirs.gedcomText)),
          fromMine: merge.fromMine,
          fromTheirs: merge.fromTheirs,
          resolve,
        };
      });
      this.conflict = null;
      if (!picked) return "Speichern abgebrochen — deine Änderungen sind noch nicht gespeichert.";
      choices = picked;
    }
    const merged = merge.build(choices);
    this.version = theirs.version;
    this.baseText = theirs.gedcomText;
    const err = await this.putToServer(merged, force);
    if (err) return err;
    // Zusammengeführten Stand übernehmen; Undo würde fremde Änderungen zurücknehmen
    const detail = this.detailXref;
    this.model = new GedcomModel(parseGedcom(merged));
    this.undoStack = [];
    this.redoStack = [];
    this.syncUndoFlags();
    if (detail && !this.model.individuals.has(detail)) this.detailXref = null;
    const n = merge.fromTheirs;
    this.notice =
      `Der Baum wurde zwischenzeitlich von jemand anderem geändert. Zusammengeführt und gespeichert: ` +
      `${n === 1 ? "eine fremde Änderung" : `${n} fremde Änderungen`} übernommen` +
      (merge.conflicts.length ? `, ${merge.conflicts.length} Konflikt${merge.conflicts.length === 1 ? "" : "e"} nach deiner Auswahl entschieden.` : ".");
    return null;
  }

  /** Desktop: lokale Datei schreiben; bei externer Änderung rückfragen. */
  private async saveLocal(text: string, overwrite: boolean): Promise<string | null> {
    const path = this.localPath!;
    try {
      this.localStamp = await desktop.saveGedcom(
        path,
        text,
        overwrite ? null : this.localStamp,
        !this.backupDone,
      );
      this.backupDone = true;
      this.dirty = false;
      this.externalChange = false;
      return null;
    } catch (e) {
      if (isCmdError(e) && e.kind === "conflict") {
        const ok = await ask(
          "Die Datei wurde außerhalb der App geändert, seit sie geöffnet wurde.\n\n" +
            "Trotzdem mit dem Stand in der App überschreiben? " +
            "(Die Version auf der Festplatte wird vorher als .bak gesichert.)",
        );
        return ok ? this.saveLocal(text, true) : "Speichern abgebrochen.";
      }
      return `Speichern fehlgeschlagen: ${errorText(e)}`;
    }
  }

  /** Desktop: prüft (z. B. bei Fensterfokus), ob die Datei extern geändert wurde. */
  async checkExternalChange(): Promise<void> {
    if (!this.localPath || !this.localStamp) return;
    try {
      const stamp = await desktop.fileStamp(this.localPath);
      this.externalChange = stamp !== this.localStamp;
    } catch {
      // Datei momentan nicht lesbar (z. B. Netzlaufwerk) — beim Speichern erneut prüfen.
    }
  }

  /** Desktop: Datei neu von der Platte laden (verwirft ungespeicherte Änderungen). */
  async reloadLocal(): Promise<string | null> {
    if (!this.localPath) return null;
    try {
      const focus = this.focusXref;
      const view = this.view;
      this.loadLocal(await desktop.openGedcom(this.localPath));
      this.view = view;
      if (focus && this.model?.individuals.has(focus)) this.focusXref = focus;
      return null;
    } catch (e) {
      return `Neu laden fehlgeschlagen: ${errorText(e)}`;
    }
  }

  private async putToServer(text: string, force: boolean): Promise<string | null> {
    try {
      const { tree } = await api.putTree(this.treeId!, { gedcomText: text, version: this.version, force });
      this.version = tree.version;
      this.baseText = text;
      this.dirty = false;
      return null;
    } catch (e) {
      if (e instanceof ApiError) {
        if (e.status === 409) return this.mergeAndRetry(text, force);
        if (e.status === 422 && !force) {
          const list = (e.body?.problems ?? []).slice(0, 10).join("\n");
          if (await ask(`Die Datei enthält Probleme:\n\n${list}\n\nTrotzdem speichern?`)) {
            return this.putToServer(text, true);
          }
          return "Speichern abgebrochen.";
        }
        if (e.status === 401) return "Nicht mehr angemeldet. Bitte erneut einloggen.";
        return e.message;
      }
      return "Speichern fehlgeschlagen (Netzwerkfehler).";
    }
  }
}

export const app = new AppState();

// --- Hash-Routing: #/<view>/<id ohne @>, z. B. #/tree/I500001 ---

export function xrefToId(xref: string): string {
  return xref.replace(/@/g, "");
}

export function idToXref(id: string): string {
  return `@${id}@`;
}

export function syncHashFromState() {
  if (!app.model || !app.focusXref) return;
  const hash = `#/${app.view}/${xrefToId(app.focusXref)}`;
  if (location.hash !== hash) history.replaceState(null, "", hash);
}

export function applyHashToState() {
  const m = /^#\/([a-z]+)(?:\/([A-Za-z0-9_]+))?$/.exec(location.hash);
  if (!m || !(m[1] in VIEW_LABELS)) return;
  app.view = m[1] as ViewId;
  if (m[2] && app.model?.individuals.has(idToXref(m[2]))) {
    app.focusXref = idToXref(m[2]);
  }
}
