/**
 * Online-Demo (Homepage, `vite --mode demo`): lädt die erfundene
 * Beispiel-Familie aus den Dateien der Seite. Es gibt keinen Server und keine
 * Anmeldung; Änderungen und Einstellungen leben nur im Arbeitsspeicher
 * dieses Browserfensters, auf dem Gerät wird nichts gespeichert.
 */
import { normalizeLocale } from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { i18n } from "./i18n.svelte";
import { treeSettings } from "./settings.svelte";

const SAMPLE_FILE = "musterfamilie.ged";
const base = (): string => import.meta.env.BASE_URL;

/** Fotos, die in dieser Sitzung dazukamen (aus einem Änderungspaket): Pfad → Objekt-URL. */
const added = new Map<string, string>();

class DemoState {
  /** Die Beispiel-Familie ließ sich nicht laden. */
  failed = $state(false);

  /** Lädt die Beispiel-Familie; `?lang=en` in der Adresse wählt die Sprache. */
  async load(): Promise<void> {
    const lang = new URLSearchParams(location.search).get("lang");
    if (lang) i18n.set(normalizeLocale(lang));
    this.failed = false;
    try {
      const res = await fetch(`${base()}${SAMPLE_FILE}`);
      if (!res.ok) throw new Error(String(res.status));
      app.load(await res.text(), SAMPLE_FILE);
      // Einstellungen des Baums („geprüft“, Austausch) gelten nur bis zum
      // Schließen; die Demo speichert nichts auf dem Gerät (lib/storage.ts)
      void treeSettings.open({ kind: "local", key: "demo" }, "demo");
    } catch {
      this.failed = true;
    }
  }

  /** Adresse eines Fotos der Beispiel-Familie bzw. eines in dieser Sitzung übernommenen. */
  mediaUrl(path: string): string {
    return added.get(path) ?? `${base()}${path.split("/").map(encodeURIComponent).join("/")}`;
  }

  /** Nimmt ein Foto aus einem Änderungspaket nur in den Arbeitsspeicher; liefert den relativen Pfad. */
  storeMedia(name: string, bytes: Uint8Array, type: string): string {
    const clean = name.replace(/[^A-Za-z0-9_.-]/g, "_").replace(/^\.+/, "") || "foto";
    let path = `medien/${clean}`;
    for (let i = 1; added.has(path); i++) path = `medien/${clean.replace(/(\.[^.]*)?$/, `-${i}$1`)}`;
    added.set(path, URL.createObjectURL(new Blob([bytes as BlobPart], { type })));
    return path;
  }

  /** Adressen der Homepage, zu der die Demo gehört (sie liegt dort unter `/demo/`). */
  get homeUrl(): string {
    return i18n.locale === "de" ? "../" : "../en/";
  }
  get downloadUrl(): string {
    return `${this.homeUrl}download/`;
  }
}

export const demo = new DemoState();
