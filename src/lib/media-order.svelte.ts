/**
 * Ordnung im Medien-Ordner (PLAN-ERWEITERUNGEN 21, nur Desktop): Vorschlag
 * für neue Dateien, „Medien sortieren…“ samt Rückweg und das Auflösen
 * früherer Pfade nach dem Wiederherstellen einer Sicherung.
 *
 * Was wohin gehört, entscheidet der Kern (`media-order.ts`), verschoben wird
 * im Rust-Teil (`media_move.rs`); hier steht die Reihenfolge der Schritte.
 */
import {
  applyMediaMoves,
  diskKey,
  isRemoteMedia,
  lastMediaSort,
  MAX_MEDIA_NAME,
  mediaOverview,
  MediaOrder,
  mediaTargetOf,
  parseMediaLog,
  photoKey,
  resolveMovedMedia,
  suggestMediaPath,
  type GedcomNode,
  type MediaLogBatch,
  type MediaMove,
} from "@stemmly/gedcom-core";
import { app } from "./state.svelte";
import { i18n } from "./i18n.svelte";
import { ask, IS_DESKTOP } from "./platform";
import { desktop } from "./platform/desktop";
import { treeSettings } from "./settings.svelte";
import { invalidateMediaCache } from "./media";

/** Ob für den offenen Stammbaum eine Ablageregel gilt. */
export function mediaRulesActive(): boolean {
  return IS_DESKTOP && !!app.localPath && !app.treeId && treeSettings.data.media.template !== "off";
}

export interface FolderState {
  log: MediaLogBatch[];
  /** Weitere `.ged`-Dateien im selben Ordner. */
  trees: string[];
  /** Dateien im Ordner `medien`. */
  files: string[];
  /** Verweise (`photoKey`), deren Datei da ist. */
  present: Set<string>;
  /** Höchstlänge eines Dateinamens (Windows: ganzer Pfad unter 260 Zeichen). */
  maxName: number;
}

/** Prüft Ordner und Verweise des offenen Stammbaums. */
export async function readFolder(): Promise<FolderState> {
  const path = app.localPath!;
  const refs = app.model ? mediaOverview(app.model).filter((i) => !i.remote).map((i) => i.url) : [];
  const [info, scan] = await Promise.all([desktop.mediaFolderInfo(path), desktop.scanMedia(path, refs)]);
  return {
    log: info.log ? parseMediaLog(info.log) : [],
    trees: info.trees,
    files: scan.files,
    present: new Set(refs.filter((_, i) => scan.status[i] === "ok").map(photoKey)),
    // 250 minus Ordner des Stammbaums, „/medien/“ und Platz für zwei Unterordner
    maxName: Math.min(MAX_MEDIA_NAME, Math.max(50, 250 - info.base - 8 - 60)),
  };
}

// --- Neue Dateien ablegen ---

export interface PlacedFile {
  source: string;
  target: string;
}

export interface PlaceRequest {
  files: PlacedFile[];
  occupied: Set<string>;
  resolve: (files: PlacedFile[] | null) => void;
}

/** Offene Rückfrage „Wohin mit den neuen Dateien?“ (zeigt `App.svelte`). */
export const placement = $state<{ pending: PlaceRequest | null }>({ pending: null });

/** Schlägt Ordner und Namen vor und lässt sie bestätigen; null bei Abbruch. */
export async function placeFiles(sources: string[], at: GedcomNode | undefined): Promise<PlacedFile[] | null> {
  const model = app.model!;
  const rules = treeSettings.data.media;
  const folder = await readFolder();
  const occupied = new Set(folder.files.map(diskKey));
  const order = new MediaOrder(model, rules);
  const target = (at && mediaTargetOf(model, at)) ?? { record: "" };
  const taken = new Set(occupied);
  const files = sources.map((source) => {
    const path = suggestMediaPath(order, model, rules, target, source, { occupied: taken, maxName: folder.maxName });
    taken.add(diskKey(path));
    return { source, target: path };
  });
  const result = await new Promise<PlacedFile[] | null>((resolve) => {
    placement.pending = { files, occupied, resolve };
  });
  placement.pending = null;
  return result;
}

// --- Vorhandene Dateien verschieben ---

const BATCH = 20;

const localTime = (d = new Date()): string => {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
};

/**
 * Verschiebt Dateien und passt alle Verweise an: kopieren → Stammbaum
 * speichern → alte Dateien entfernen. Bis zum Speichern lässt jeder Fehler
 * alles, wie es war (und wird geworfen). Liefert die alten Dateien, die sich
 * danach nicht entfernen ließen.
 */
export async function moveMedia(moves: MediaMove[], undo: boolean, onProgress: (done: number) => void): Promise<string[]> {
  const path = app.localPath!;
  const t = i18n.t.mediaSort;
  if (app.dirty) throw new Error(t.needsSaved);
  await app.checkExternalChange();
  if (app.externalChange) throw new Error(t.changedOutside);
  const copied: MediaMove[] = [];
  try {
    for (let i = 0; i < moves.length; i += BATCH) {
      const batch = moves.slice(i, i + BATCH);
      await desktop.mediaCopy(path, batch, undo);
      copied.push(...batch);
      onProgress(copied.length);
    }
    await app.saveMovedMedia((m) => applyMediaMoves(m, moves));
  } catch (e) {
    if (copied.length > 0) await desktop.mediaDiscard(path, copied).catch(() => undefined);
    throw e;
  }
  try {
    return (await desktop.mediaFinish(path, moves, localTime(), undo)).left;
  } catch {
    // Der Stammbaum zeigt schon auf die neuen Dateien; die alten liegen nur noch doppelt da
    return moves.map((m) => m.from);
  } finally {
    invalidateMediaCache();
  }
}

/** Was „Letzte Sortierung rückgängig machen“ zurückholt: Dateien, die noch am neuen Ort liegen und deren alter Platz frei ist. */
export function undoableMoves(folder: FolderState): { time: string; moves: MediaMove[]; skipped: number } | null {
  const last = lastMediaSort(folder.log);
  if (!last) return null;
  const files = new Set(folder.files.map(diskKey));
  const moves = last.moves
    .map((m) => ({ from: photoKey(m.to), to: photoKey(m.from) }))
    .filter((m) => folder.present.has(m.from) && !files.has(diskKey(m.to)));
  return { time: last.time, moves, skipped: last.moves.length - moves.length };
}

/**
 * Zeigen Verweise auf Orte, an denen vor einer Sortierung Dateien lagen
 * (ältere Sicherung wiederhergestellt oder geöffnet), bietet Stemmly an, sie
 * anzupassen. Gespeichert wird wie üblich. Fehler bleiben still: Das Öffnen
 * darf daran nicht scheitern, die Ansicht „Fotos“ zeigt fehlende Dateien.
 */
export async function offerMovedMedia(): Promise<void> {
  const path = app.localPath;
  const model = app.model;
  if (!IS_DESKTOP || !path || !model) return;
  try {
    const { log } = await desktop.mediaFolderInfo(path);
    if (!log) return;
    const refs = mediaOverview(model).map((i) => i.url).filter((u) => !isRemoteMedia(u));
    if (refs.length === 0) return;
    const { status } = await desktop.scanMedia(path, refs);
    const moved = [...resolveMovedMedia(parseMediaLog(log), refs.filter((_, i) => status[i] === "missing"))];
    if (moved.length === 0) return;
    const there = (await desktop.scanMedia(path, moved.map(([, to]) => to))).status;
    const moves = moved.filter((_, i) => there[i] === "ok").map(([from, to]) => ({ from, to }));
    if (moves.length === 0 || app.model !== model) return;
    if (!(await ask(i18n.t.mediaSort.repairAsk(moves.length)))) return;
    app.commit((m) => applyMediaMoves(m, moves));
    invalidateMediaCache();
    app.notice = i18n.t.mediaSort.repaired(moves.length);
  } catch {
    /* siehe oben */
  }
}
