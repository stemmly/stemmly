<script lang="ts" module>
  /**
   * Änderung am Text des Schreibfelds: ersetzt `start`–`end` durch `text`
   * und setzt danach die Auswahl.
   */
  export interface TextEdit {
    start: number;
    end: number;
    text: string;
    selStart: number;
    selEnd: number;
  }

  export type LineKind = "heading" | "list" | "quote";

  const LINE_PREFIX: Record<LineKind, string> = { heading: "## ", list: "- ", quote: "> " };
  const LINE_TEST: Record<LineKind, RegExp> = { heading: /^\s*#{1,6}\s+/, list: /^\s*[-*•]\s+/, quote: /^\s*>\s?/ };
  /** Zeilenanfang einer Überschrift, Aufzählung oder eines Zitats. */
  const ANY_PREFIX = /^\s*(?:#{1,6}\s+|[-*•]\s+|>\s?)/;

  const stars = (count: number) => "*".repeat(count);

  /** Teil einer Zeile: Zeilenanfang/Leerraum, Kern ohne Sternchen, Zahl der Sternchen, Leerraum am Ende. */
  function splitSegment(segment: string, atLineStart: boolean) {
    const lead = (atLineStart ? /^\s*(?:#{1,6}\s+|[-*•]\s+|>\s?)?\s*/ : /^\s*/).exec(segment)![0];
    const rest = segment.slice(lead.length);
    const core = rest.trimEnd();
    const trail = rest.slice(core.length);
    const before = /^\*{0,3}/.exec(core)![0].length;
    const after = /\*{0,3}$/.exec(core)![0].length;
    const count = core.length > before + after ? Math.min(before, after) : 0;
    return { lead, core: core.slice(count, core.length - count), count, trail };
  }

  /**
   * Fett (`count` 2) oder kursiv (`count` 1) für die Auswahl: setzt die
   * Sternchen oder entfernt sie wieder, wenn die Auswahl schon so
   * formatiert ist. Beides zugleich sind drei Sternchen (`***so***`).
   * Ohne Auswahl entsteht ein markierter Platzhalter zum Überschreiben.
   */
  export function toggleInline(value: string, start: number, end: number, count: 1 | 2, sample: string): TextEdit {
    const marker = stars(count);
    const placeholder = (): TextEdit => ({
      start,
      end,
      text: marker + sample + marker,
      selStart: start + count,
      selEnd: start + count + sample.length,
    });
    if (start === end) return placeholder();
    // Sternchen direkt um die Auswahl gehören dazu (Wort markiert, Zeichen stehen außen)
    if (!value.slice(start, end).includes("\n")) {
      for (let i = 0; i < 3 && value[start - 1] === "*"; i++) start--;
      for (let i = 0; i < 3 && value[end] === "*"; i++) end++;
    }
    const atLineStart = start === 0 || value[start - 1] === "\n";
    const segments = value
      .slice(start, end)
      .split("\n")
      .map((segment, i) => splitSegment(segment, i > 0 || atLineStart));
    const filled = segments.filter((s) => s.core);
    if (filled.length === 0) return placeholder();
    // Bit 2 = fett, Bit 1 = kursiv (3 = beides); hat jede Zeile die Formatierung schon, fällt sie weg
    const has = (s: { count: number }) => (s.count & count) !== 0;
    const remove = filled.every(has);
    const next = (s: { count: number }) => stars(remove ? s.count & ~count : s.count | count);
    const text = segments.map((s) => (s.core ? s.lead + next(s) + s.core + next(s) + s.trail : s.lead + s.trail)).join("\n");
    if (segments.length > 1) return { start, end, text, selStart: start, selEnd: start + text.length };
    const selStart = start + segments[0].lead.length + next(segments[0]).length;
    return { start, end, text, selStart, selEnd: selStart + segments[0].core.length };
  }

  /**
   * Zwischenüberschrift, Aufzählung oder Zitat für die Zeilen der Auswahl:
   * setzt den Zeilenanfang (ein anderer wird ersetzt) oder entfernt ihn,
   * wenn alle Zeilen ihn schon haben.
   */
  export function toggleLinePrefix(value: string, start: number, end: number, kind: LineKind): TextEdit {
    const from = value.lastIndexOf("\n", start - 1) + 1;
    // endet die Auswahl am Anfang einer Zeile, zählt diese Zeile nicht mehr mit
    const last = end > start && value[end - 1] === "\n" ? end - 1 : end;
    let to = value.indexOf("\n", last);
    if (to < 0) to = value.length;
    const lines = value.slice(from, to).split("\n");
    const filled = lines.filter((l) => l.trim());
    const remove = filled.length > 0 && filled.every((l) => LINE_TEST[kind].test(l));
    const text = lines
      .map((line) => {
        if (!line.trim() && lines.length > 1) return line;
        const rest = line.replace(ANY_PREFIX, "");
        return remove ? rest : LINE_PREFIX[kind] + rest;
      })
      .join("\n");
    if (start !== end) return { start: from, end: to, text, selStart: from, selEnd: from + text.length };
    const caret = Math.max(from, start + text.length - (to - from));
    return { start: from, end: to, text, selStart: caret, selEnd: caret };
  }

  /**
   * Fügt `line` als eigene Zeile ein: in die leere Zeile der Schreibmarke,
   * sonst hinter die aktuelle Zeile, mit je einer Leerzeile Abstand zum Text.
   * `select` (Stelle innerhalb von `line`) setzt die Schreibmarke dorthin,
   * sonst steht sie danach in einer neuen Zeile.
   */
  export function insertOwnLine(value: string, pos: number, line: string, select?: number): TextEdit {
    const lineStart = value.lastIndexOf("\n", pos - 1) + 1;
    let lineEnd = value.indexOf("\n", pos);
    if (lineEnd < 0) lineEnd = value.length;
    const blank = !value.slice(lineStart, lineEnd).trim();
    const start = blank ? lineStart : lineEnd;
    const before = value.slice(0, start);
    const after = value.slice(lineEnd);
    const pre = !before.trim() || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
    const post = after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
    const text = pre + line + post;
    // folgt noch Text, bleibt die Schreibmarke am Ende der neuen Zeile (das nächste Foto landet direkt darunter)
    const caret = select !== undefined ? start + pre.length + select : after.trim() ? start + pre.length + line.length : start + text.length;
    return { start, end: lineEnd, text, selStart: caret, selEnd: caret };
  }

  /**
   * Eingabetaste in einer Aufzählung oder einem Zitat: setzt die nächste
   * Zeile gleich fort; in einer leeren solchen Zeile endet die Aufzählung.
   */
  export function continueLine(value: string, pos: number): TextEdit | undefined {
    const from = value.lastIndexOf("\n", pos - 1) + 1;
    const line = value.slice(from, pos);
    const m = /^(\s*(?:[-*•]\s+|>\s?))(.*)$/.exec(line);
    if (!m) return undefined;
    if (!m[2].trim()) {
      // leerer Listenpunkt: Zeichen entfernen, normale Zeile
      const rest = value.indexOf("\n", pos);
      if (value.slice(pos, rest < 0 ? value.length : rest).trim()) return undefined;
      return { start: from, end: pos, text: "", selStart: from, selEnd: from };
    }
    const prefix = /^\s*>$/.test(m[1]) ? m[1] + " " : m[1];
    const text = "\n" + prefix;
    return { start: pos, end: pos, text, selStart: pos + text.length, selEnd: pos + text.length };
  }
</script>

<script lang="ts">
  /**
   * Schreibfeld einer Geschichte: Werkzeugleiste (fett, kursiv,
   * Zwischenüberschrift, Aufzählung, Zitat, Foto), Umschalter
   * „Schreiben | Vorschau“ und das Textfeld. Die Formatierung steht als
   * einfache Zeichen im Text (`**fett**`, `- Punkt` …).
   */
  import { tick } from "svelte";
  import { addMediaObject, mediaOf, storyImageLine, type GedcomNode, type MediaInfo } from "@stemmly/gedcom-core";
  import Bold from "@lucide/svelte/icons/bold";
  import Italic from "@lucide/svelte/icons/italic";
  import Heading2 from "@lucide/svelte/icons/heading-2";
  import List from "@lucide/svelte/icons/list";
  import Quote from "@lucide/svelte/icons/quote";
  import ImageIcon from "@lucide/svelte/icons/image";
  import ImagePlus from "@lucide/svelte/icons/image-plus";
  import MediaImg from "./MediaImg.svelte";
  import StoryContent from "./StoryContent.svelte";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { api, ApiError } from "../api";
  import { IS_DEMO, IS_DESKTOP, message } from "../platform";
  import { desktop, errorText } from "../platform/desktop";
  import { invalidateMediaCache } from "../media";

  let {
    body = $bindable(),
    owner,
    mode = $bindable("write"),
  }: {
    body: string;
    /** Nur das Textfeld oder dazu die Vorschau (nebeneinander, wenn der Platz reicht). */
    mode?: "write" | "preview";
    /** Xref der Person oder Familie, zu der die Geschichte gehört (für die Fotoauswahl). */
    owner: string;
  } = $props();

  const t = $derived(i18n.t.storyDialog);
  const uid = $props.id();
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : i18n.locale === "de" ? "Strg" : "Ctrl";

  let area = $state<HTMLTextAreaElement>();
  let width = $state(0);
  /** Breit genug, um Text und Vorschau nebeneinander zu zeigen (ab etwa 40rem). */
  const wide = $derived(width >= 40 * parseFloat(getComputedStyle(document.documentElement).fontSize));
  const showPreview = $derived(mode === "preview");
  const showArea = $derived(mode === "write" || wide);

  // --- Formatieren ---

  function apply(edit: TextEdit) {
    if (!area) return;
    area.focus();
    area.setSelectionRange(edit.start, edit.end);
    let done = edit.start === edit.end && !edit.text;
    if (!done) {
      // über den Browser einfügen, damit Strg+Z im Textfeld weiter funktioniert
      try {
        done = edit.text ? document.execCommand("insertText", false, edit.text) : document.execCommand("delete");
      } catch {
        done = false;
      }
    }
    if (!done) area.setRangeText(edit.text, edit.start, edit.end, "end");
    body = area.value;
    area.setSelectionRange(edit.selStart, edit.selEnd);
  }

  function inline(count: 1 | 2) {
    if (!area) return;
    apply(toggleInline(area.value, area.selectionStart, area.selectionEnd, count, count === 2 ? t.boldSample : t.italicSample));
  }

  function linePrefix(kind: LineKind) {
    if (!area) return;
    apply(toggleLinePrefix(area.value, area.selectionStart, area.selectionEnd, kind));
  }

  function onKeydown(e: KeyboardEvent) {
    if (!area || e.isComposing) return;
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey) {
      const key = e.key.toLowerCase();
      if (key === "b" || key === "i") {
        e.preventDefault();
        inline(key === "b" ? 2 : 1);
      }
    } else if (e.key === "Enter" && !e.shiftKey && !e.altKey && area.selectionStart === area.selectionEnd) {
      const edit = continueLine(area.value, area.selectionStart);
      if (edit) {
        e.preventDefault();
        apply(edit);
      }
    }
  }

  // --- Fotos ---

  let photoOpen = $state(false);
  let photoButton = $state<HTMLButtonElement>();
  let fileInput = $state<HTMLInputElement>();

  const ownerNode = (xref: string): GedcomNode | undefined => app.model?.individual(xref) ?? app.model?.family(xref);
  const isImage = (m: MediaInfo) => /^https?:\/\//.test(m.url) || /\.(jpe?g|png|gif|webp|bmp|avif)$/i.test(m.url);
  const fileName = (path: string) => path.split(/[\\/]/).pop() ?? path;

  /** Fotos, die schon an der Person bzw. an der Familie und ihren Partnern hängen. */
  const photos = $derived.by(() => {
    const node = ownerNode(owner);
    if (!node || !app.model) return [];
    const nodes = node.tag === "FAM" ? [node, ...app.model.parentsIn(node)] : [node];
    const seen = new Set<string>();
    return nodes
      .flatMap((n) => mediaOf(n, app.model ?? undefined))
      .filter(isImage)
      .filter((m) => !seen.has(m.url) && !!seen.add(m.url));
  });

  /** Setzt das Foto als eigene Zeile an die Schreibmarke; ohne Titel steht sie danach in der Bildunterschrift. */
  function insertPhoto(path: string, caption: string) {
    if (!area) return;
    const clean = caption.trim();
    apply(insertOwnLine(area.value, area.selectionEnd, storyImageLine(path, clean), clean ? undefined : 2));
  }

  async function pickPhoto(m: MediaInfo) {
    photoOpen = false;
    await tick();
    insertPhoto(m.url, m.title ?? "");
  }

  /** Neues Foto: wie im Personen-Editor — Server-Baum lädt hoch, Desktop kopiert nach medien/. */
  function addPhoto() {
    if (app.treeId) fileInput?.click();
    else if (IS_DESKTOP && app.localPath) void addPhotosDesktop();
    else void message(IS_DEMO ? i18n.t.demo.noPhotos : i18n.t.personEdit.photosNeedSavedTree);
  }

  /** Verknüpft das Foto mit der Person bzw. Familie (erstes Foto = Hauptfoto) und fügt es in den Text ein. */
  function linkMedia(relPath: string) {
    app.commit((m) => {
      const node = m.individual(owner) ?? m.family(owner);
      if (!node) return;
      addMediaObject(node, {
        file: relPath,
        form: relPath.split(".").pop()?.toLowerCase(),
        primary: mediaOf(node, app.model ?? undefined).length === 0,
      });
    });
    insertPhoto(relPath, "");
  }

  async function uploadPhotos(files: FileList) {
    try {
      for (const file of Array.from(files)) {
        const media = await api.uploadMedia(app.treeId!, file);
        linkMedia(media.relPath);
      }
      invalidateMediaCache();
      photoOpen = false;
    } catch (e) {
      await message(e instanceof ApiError ? e.message : i18n.t.personEdit.uploadFailed);
    }
  }

  async function addPhotosDesktop() {
    try {
      const sources = await desktop.pickImages();
      for (const source of sources) linkMedia(await desktop.importMedia(app.localPath!, source));
      invalidateMediaCache();
      if (sources.length > 0) photoOpen = false;
    } catch (e) {
      await message(i18n.t.personEdit.importFailed(errorText(e)));
    }
  }

  /** Schließt die offene Fotoauswahl (für Escape); false, wenn keine offen war. */
  export function closePhotos(): boolean {
    if (!photoOpen) return false;
    photoOpen = false;
    photoButton?.focus();
    return true;
  }

  /** Setzt den Fokus ins Textfeld (ans Ende). */
  export function focus() {
    area?.focus();
    area?.setSelectionRange(area.value.length, area.value.length);
  }
</script>

<div class="editor" bind:clientWidth={width}>
  <div class="bar">
    <div class="tools" role="group" aria-label={t.toolbar}>
      <button class="ghost icon" type="button" data-format="bold" title="{t.bold} ({mod}+B)" aria-label={t.bold} disabled={!showArea} onclick={() => inline(2)}>
        <Bold size={16} />
      </button>
      <button class="ghost icon" type="button" data-format="italic" title="{t.italic} ({mod}+I)" aria-label={t.italic} disabled={!showArea} onclick={() => inline(1)}>
        <Italic size={16} />
      </button>
      <span class="sep" aria-hidden="true"></span>
      <button class="ghost icon" type="button" data-format="heading" title={t.heading} aria-label={t.heading} disabled={!showArea} onclick={() => linePrefix("heading")}>
        <Heading2 size={16} />
      </button>
      <button class="ghost icon" type="button" data-format="list" title={t.list} aria-label={t.list} disabled={!showArea} onclick={() => linePrefix("list")}>
        <List size={16} />
      </button>
      <button class="ghost icon" type="button" data-format="quote" title={t.quote} aria-label={t.quote} disabled={!showArea} onclick={() => linePrefix("quote")}>
        <Quote size={16} />
      </button>
      <span class="sep" aria-hidden="true"></span>
      <button
        class="ghost photo-toggle"
        class:open={photoOpen}
        type="button"
        data-action="story-photo"
        aria-expanded={photoOpen}
        aria-controls="{uid}-photos"
        disabled={!showArea}
        bind:this={photoButton}
        onclick={() => (photoOpen = !photoOpen)}
      >
        <ImageIcon size={16} />{t.photo}
      </button>
    </div>
    <span class="mode" role="group" aria-label={t.mode}>
      <button type="button" data-mode="write" class:active={mode === "write"} aria-pressed={mode === "write"} onclick={() => (mode = "write")}>
        {t.modeWrite}
      </button>
      <button
        type="button"
        data-mode="preview"
        class:active={mode === "preview"}
        aria-pressed={mode === "preview"}
        onclick={() => {
          mode = "preview";
          if (!wide) photoOpen = false;
        }}
      >
        {t.modePreview}
      </button>
    </span>
  </div>

  {#if photoOpen}
    <div class="photos" id="{uid}-photos" role="group" aria-label={t.photosTitle}>
      <div class="thumbs">
        {#each photos as m (m.url)}
          {@const label = m.title ?? fileName(m.url)}
          <button class="thumb" type="button" data-photo={m.url} title={label} aria-label={t.insertPhotoNamed(label)} onclick={() => pickPhoto(m)}>
            <span class="fallback"><ImageIcon size={20} /></span>
            <MediaImg src={m.url} alt="" />
          </button>
        {:else}
          <span class="none">{t.photosEmpty}</span>
        {/each}
        <button type="button" class="add" data-action="story-photo-new" onclick={addPhoto}><ImagePlus size={16} />{t.addPhoto}</button>
      </div>
      <p class="hint">{t.photoHint}</p>
      <input
        bind:this={fileInput}
        type="file"
        accept="image/jpeg,image/png,image/gif,image/webp"
        multiple
        hidden
        onchange={(e) => {
          const input = e.currentTarget;
          if (input.files?.length) void uploadPhotos(input.files);
          input.value = "";
        }}
      />
    </div>
  {/if}

  <div class="panes" class:split={showPreview && wide}>
    <textarea
      bind:this={area}
      bind:value={body}
      data-field="story-body"
      aria-label={t.fieldBody}
      aria-describedby="{uid}-hint"
      placeholder={t.bodyPlaceholder}
      rows="12"
      hidden={!showArea}
      onkeydown={onKeydown}
    ></textarea>
    {#if showPreview}
      <section class="preview" data-story-preview aria-label={t.preview}>
        {#if body.trim()}
          <StoryContent {body} />
        {:else}
          <p class="empty">{t.previewEmpty}</p>
        {/if}
      </section>
    {/if}
  </div>

  <p class="hint" id="{uid}-hint">{t.hint}</p>
</div>

<style>
  .editor {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    min-width: 0;
  }

  .bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .tools {
    display: flex;
    align-items: center;
    gap: 0.15rem;
  }

  .sep {
    width: 1px;
    height: 1.25rem;
    background: var(--border);
    margin: 0 0.25rem;
  }

  .photo-toggle.open {
    background: var(--accent-soft);
    color: var(--accent-text);
  }

  /* Umschalter wie bei den Darstellungen des Stammbaums */
  .mode {
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    overflow: hidden;
    background: var(--panel);
  }

  .mode button {
    border: none;
    border-radius: 0;
    padding: 0.25rem 0.7rem;
    background: none;
  }

  .mode button + button {
    border-left: 1px solid var(--border);
  }

  .mode button:hover:not(.active) {
    background: var(--hover);
  }

  .mode button.active {
    background: var(--accent);
    color: var(--on-accent);
  }

  .mode button:focus-visible {
    box-shadow: inset 0 0 0 2px var(--panel), inset 0 0 0 4px var(--accent-text);
  }

  .photos {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel-2);
  }

  .thumbs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .thumb {
    position: relative;
    width: 4.5rem;
    height: 4.5rem;
    padding: 0;
    overflow: hidden;
    background: var(--hover);
  }

  .thumb:hover:not(:disabled) {
    border-color: var(--accent-text);
  }

  .thumb .fallback {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--faint);
  }

  .thumb :global(img) {
    position: relative;
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .none {
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  .panes {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.75rem;
  }

  .panes.split {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  textarea {
    width: 100%;
    min-height: 18rem;
    resize: vertical;
    padding: 0.75rem 0.9rem;
    font-size: var(--fs-lg);
    line-height: 1.6;
  }

  .preview {
    min-height: 18rem;
    padding: 0.75rem 0.9rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel-2);
    overflow-y: auto;
  }

  /* nebeneinander: die Vorschau ist so hoch wie das Textfeld und rollt selbst */
  .split .preview {
    height: 0;
    min-height: 100%;
  }

  .empty {
    margin: 0;
    color: var(--muted);
  }

  .hint {
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
</style>
