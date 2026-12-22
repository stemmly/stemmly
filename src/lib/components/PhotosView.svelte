<script lang="ts">
  /**
   * Ansicht „Fotos“ (PLAN-ERWEITERUNGEN 15): alle Fotos und Dokumente des
   * Stammbaums als Übersicht, dazu „Datei fehlt“ (Verweis ohne Datei, mit
   * Datei suchen / Ordner durchsuchen), „Nicht verwendet“ (Bild im Ordner
   * `medien` ohne Verweis, mit Zuordnen) und „Aus dem Internet“ (mit Jetzt
   * sichern). Stemmly löscht hier keine Dateien; Verweise werden nur nach
   * Rückfrage entfernt und lassen sich rückgängig machen.
   */
  import {
    childValue,
    isDocumentMedia,
    isImageMedia,
    eventLabels,
    mediaFileName,
    mediaOverview,
    nameOf,
    photoKey,
    relinkMedia,
    removeMediaReferences,
    tagPerson,
    type GedcomNode,
    type MediaItem,
    type MediaUse,
  } from "@stemmly/gedcom-core";
  import FileText from "@lucide/svelte/icons/file-text";
  import ImageOff from "@lucide/svelte/icons/image-off";
  import Images from "@lucide/svelte/icons/images";
  import FolderCog from "@lucide/svelte/icons/folder-cog";
  import FolderSearch from "@lucide/svelte/icons/folder-search";
  import FolderTree from "@lucide/svelte/icons/folder-tree";
  import CloudDownload from "@lucide/svelte/icons/cloud-download";
  import { app } from "../state.svelte";
  import { ui } from "../ui.svelte";
  import { i18n } from "../i18n.svelte";
  import { ask, message, IS_DESKTOP } from "../platform";
  import { desktop, errorText } from "../platform/desktop";
  import { invalidateMediaCache } from "../media";
  import { rescue, rescuePhotos } from "../actions.svelte";
  import { normalize } from "../util";
  import MediaImg from "./MediaImg.svelte";
  import MediaViewer from "./MediaViewer.svelte";
  import PhotoTagger from "./PhotoTagger.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import EmptyState from "./ui/EmptyState.svelte";

  type Tab = "all" | "missing" | "unused" | "remote";
  type Kind = "all" | "person" | "family" | "event" | "evidence" | "source" | "story" | "unlinked";

  const t = $derived(i18n.t.photosView);
  const local = $derived(IS_DESKTOP && !!app.localPath);

  let tab = $state<Tab>("all");
  let kind = $state<Kind>("all");
  let query = $state("");
  let taggerUrl = $state<string | null>(null);
  /** Geöffnetes Dokument (PDF). */
  let documentItem = $state<{ url: string; title?: string } | null>(null);
  let assignFile = $state<string | null>(null);
  let busy = $state(false);

  const items = $derived(app.model ? mediaOverview(app.model) : []);
  const localItems = $derived(items.filter((i) => !i.remote));
  const remoteItems = $derived(items.filter((i) => i.remote));

  // --- Dateien prüfen (Desktop) ---
  let scan = $state<{ status: Map<string, "ok" | "outside" | "missing">; files: string[] } | null>(null);
  let scanError = $state<string | null>(null);
  const refsKey = $derived(localItems.map((i) => i.url).join("\n"));

  $effect(() => {
    const path = app.localPath;
    const refs = refsKey ? refsKey.split("\n") : [];
    void app.mediaVersion;
    if (!local || !path) {
      scan = null;
      return;
    }
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const res = await desktop.scanMedia(path, refs);
        if (stale) return;
        scan = { status: new Map(refs.map((r, i) => [photoKey(r), res.status[i]])), files: res.files };
        scanError = null;
      } catch (e) {
        if (!stale) scanError = t.scanFailed(errorText(e));
      }
    }, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  });

  // Noch nicht geprüfte Verweise (gerade umgebogen) zählen nicht als fehlend
  const missing = $derived(scan ? localItems.filter((i) => ["missing", "outside"].includes(scan!.status.get(i.key) ?? "")) : []);
  const unused = $derived.by(() => {
    if (!scan) return [];
    const used = new Set(items.map((i) => photoKey(i.url).toLowerCase()));
    return scan.files.filter((f) => !used.has(photoKey(f).toLowerCase()));
  });
  /** Lässt sich suchen und kopieren: Bilder und PDF. */
  const supported = (i: MediaItem) => i.image || isDocumentMedia(i.url);
  const missingFiles = $derived(missing.filter((i) => supported(i) && scan?.status.get(i.key) === "missing"));

  const TABS: Tab[] = ["all", "missing", "unused", "remote"];
  const count = (id: Tab): number | undefined =>
    id === "all" ? items.length : id === "missing" ? (scan ? missing.length : undefined) : id === "unused" ? (scan ? unused.length : undefined) : remoteItems.length;

  // --- Anzeige ---
  const labels = $derived(eventLabels());

  function personName(xref: string | undefined): string {
    const p = xref ? app.model?.individual(xref) : undefined;
    return p ? nameOf(p).full : "";
  }

  function useName(u: MediaUse): string {
    const r = u.record;
    if (r.tag === "INDI") return nameOf(r).full;
    if (r.tag === "FAM") {
      const names = ["HUSB", "WIFE"].map((tag) => personName(childValue(r, tag))).filter(Boolean);
      return t.familyOf(names.join(" & ") || (r.xref ?? ""));
    }
    if (r.tag === "SOUR") return childValue(r, "TITL") ?? childValue(r, "ABBR") ?? r.xref ?? "";
    return r.xref ?? "";
  }

  function useNote(u: MediaUse): string {
    if (u.evidence) return t.use.evidence(u.event ? (labels[u.event] ?? u.event) : "");
    if (u.kind === "event") return t.use.event(labels[u.event ?? ""] ?? u.event ?? "");
    if (u.kind === "unlinked") return t.use.unlinked;
    if (u.kind === "source") return t.use.source;
    if (u.kind === "story") return t.use.story;
    if (u.kind === "other") return t.use.other;
    return "";
  }

  /** Person zum Anklicken: die Person selbst bzw. ein Partner der Familie. */
  function personOf(u: MediaUse): string | undefined {
    if (u.record.tag === "INDI") return u.record.xref;
    if (u.record.tag === "FAM") return childValue(u.record, "HUSB") ?? childValue(u.record, "WIFE");
    return undefined;
  }

  const isKind = (u: MediaUse, k: Kind) => (k === "evidence" ? !!u.evidence : u.kind === k);

  function matchesKind(i: MediaItem): boolean {
    return kind === "all" || i.uses.some((u) => isKind(u, kind));
  }

  function matchesQuery(i: MediaItem): boolean {
    const q = normalize(query.trim());
    if (!q) return true;
    const hay = [i.url, i.title ?? "", ...i.uses.map(useName)].map((s) => normalize(s)).join("\n");
    return hay.includes(q);
  }

  const shown = $derived.by(() => {
    const list = tab === "missing" ? missing : tab === "remote" ? remoteItems : items;
    return list.filter((i) => matchesKind(i) && matchesQuery(i));
  });
  const shownUnused = $derived.by(() => {
    const q = normalize(query.trim());
    return q ? unused.filter((f) => normalize(f).includes(q)) : unused;
  });

  const KINDS: Kind[] = ["all", "person", "family", "event", "evidence", "source", "story", "unlinked"];
  const kindCount = (k: Kind) => (k === "all" ? items.length : items.filter((i) => i.uses.some((u) => isKind(u, k))).length);

  const LIMIT = 300;
  const USES = 3;

  // --- Aktionen ---
  async function run(action: () => Promise<void>) {
    if (busy) return;
    busy = true;
    try {
      await action();
    } catch (e) {
      await message(t.actionFailed(errorText(e)));
    } finally {
      busy = false;
    }
  }

  /** Kopiert eine Datei nach `medien/` und lässt die Verweise darauf zeigen. */
  async function copyAndRelink(item: MediaItem, source: string) {
    const rel = await desktop.importMedia(app.localPath!, source);
    app.commit((m) => relinkMedia(m, item.key, rel));
    invalidateMediaCache();
    app.notice = t.relinked(mediaFileName(item.url));
  }

  const locate = (item: MediaItem) =>
    run(async () => {
      const [picked] = await desktop.pickImages(true);
      if (picked) await copyAndRelink(item, picked);
    });

  const copyIn = (item: MediaItem) => run(() => copyAndRelink(item, item.url));

  const searchFolder = () =>
    run(async () => {
      const dir = await desktop.pickFolder(t.pickFolder);
      if (!dir) return;
      const wanted = missingFiles;
      const found = await desktop.findMediaFiles(dir, [...new Set(wanted.map((i) => mediaFileName(i.url)))]);
      const mapped = new Map<string, string>();
      const failed: string[] = [];
      for (const item of wanted) {
        const source = found[mediaFileName(item.url).toLowerCase()];
        if (!source) continue;
        try {
          mapped.set(item.key, await desktop.importMedia(app.localPath!, source));
        } catch (e) {
          failed.push(`${mediaFileName(item.url)} (${errorText(e)})`);
        }
      }
      if (mapped.size > 0) {
        app.commit((m) => {
          for (const [key, rel] of mapped) relinkMedia(m, key, rel);
        });
        invalidateMediaCache();
      }
      let text = t.folderResult(mapped.size, wanted.length);
      if (failed.length > 0) text += t.copyFailed(failed.length, failed.slice(0, 8).join("\n"));
      if (mapped.size > 0) text += t.saveHint;
      await message(text);
    });

  const removeRefs = (item: MediaItem) =>
    run(async () => {
      const places = item.uses.length;
      if (!(await ask(t.removeAsk(mediaFileName(item.url), places, item.uses.some((u) => u.kind === "story"))))) return;
      app.commit((m) => removeMediaReferences(m, item.key), true);
      app.notice = t.removed(mediaFileName(item.url));
    });

  function assign(xref: string) {
    const file = assignFile;
    assignFile = null;
    if (!file) return;
    app.commit((m) => tagPerson(m, file, xref, undefined));
    app.notice = t.assigned(personName(xref));
  }

  const reveal = (file: string) =>
    run(async () => {
      const path = app.localPath!;
      const sep = path.includes("\\") && !path.includes("/") ? "\\" : "/";
      const dir = path.slice(0, Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")));
      await desktop.revealInFolder(`${dir}${sep}${file.split("/").join(sep)}`);
    });

  function tabKey(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    tab = next;
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  }
</script>

{#snippet thumb(item: MediaItem, broken: boolean)}
  {#if item.image && !broken}
    <button class="thumb" onclick={() => (taggerUrl = item.url)} title={t.openPhoto(item.title ?? mediaFileName(item.url))} aria-label={t.openPhoto(item.title ?? mediaFileName(item.url))}>
      <MediaImg src={item.url} alt={item.title ?? ""} loading="lazy">
        {#snippet fallback()}<ImageOff size={28} aria-hidden="true" />{/snippet}
      </MediaImg>
    </button>
  {:else if !broken && isDocumentMedia(item.url)}
    <button class="thumb placeholder" onclick={() => (documentItem = item)} title={i18n.t.evidence.openDocument(item.title ?? mediaFileName(item.url))} aria-label={i18n.t.evidence.openDocument(item.title ?? mediaFileName(item.url))}>
      <FileText size={28} aria-hidden="true" />
    </button>
  {:else}
    <div class="thumb placeholder" aria-hidden="true">
      {#if broken}<ImageOff size={28} />{:else}<FileText size={28} />{/if}
    </div>
  {/if}
{/snippet}

{#snippet usesList(item: MediaItem)}
  <ul class="uses">
    {#each item.uses.slice(0, USES) as u, idx (idx)}
      {@const xref = personOf(u)}
      {@const note = useNote(u)}
      <li>
        {#if xref}
          <button class="link" onclick={() => app.show(xref)}>{useName(u)}</button>
        {:else}
          <span>{useName(u)}</span>
        {/if}
        {#if note}<span class="note">· {note}</span>{/if}
      </li>
    {/each}
    {#if item.uses.length > USES}<li class="note">{t.more(item.uses.length - USES)}</li>{/if}
  </ul>
{/snippet}

<div class="photos">
  <div class="bar">
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="tabs" role="tablist" aria-label={t.tabsLabel} onkeydown={tabKey}>
      {#each TABS as id (id)}
        {@const n = count(id)}
        <button role="tab" data-tab={id} aria-selected={tab === id} tabindex={tab === id ? 0 : -1} class:active={tab === id} onclick={() => (tab = id)}>
          {t.tabs[id]}{#if n !== undefined}{" "}<span class="count" class:alert={id === "missing" && n > 0}>{n}</span>{/if}
        </button>
      {/each}
    </div>
    <input type="search" class="filter" placeholder={t.searchPlaceholder} aria-label={t.searchPlaceholder} bind:value={query} />
  </div>

  {#if tab === "all"}
    <p class="intro">{t.hint}</p>
    {#if local && app.canEdit}
      <div class="actions">
        <button onclick={() => ui.open("mediaSort")} data-action="media-sort"><FolderTree size={16} />{i18n.t.mediaSort.open}</button>
        <button class="ghost" onclick={() => ui.open("mediaRules")} data-action="media-rules"><FolderCog size={16} />{i18n.t.mediaRules.open}</button>
      </div>
    {/if}
    <div class="kinds" role="group" aria-label={t.kindsLabel}>
      {#each KINDS as k (k)}
        {@const n = kindCount(k)}
        {#if k === "all" || n > 0}
          <button class="compact" class:active={kind === k} aria-pressed={kind === k} data-kind={k} onclick={() => (kind = k)}>
            {t.kinds[k]} <span class="count">{n}</span>
          </button>
        {/if}
      {/each}
    </div>
  {:else if tab === "missing"}
    <p class="intro">{t.missingHint}</p>
    {#if local && app.canEdit && missingFiles.length > 0}
      <div class="actions">
        <button class="primary" onclick={searchFolder} disabled={busy} title={t.searchFolderTitle} data-action="photos-search-folder">
          <FolderSearch size={16} />
          {t.searchFolder}
        </button>
      </div>
    {/if}
  {:else if tab === "unused"}
    <p class="intro">{t.unusedHint}</p>
  {:else}
    <p class="intro">{t.remoteHint}</p>
    {#if remoteItems.length > 0 && app.canEdit}
      <div class="actions">
        {#if local}
          <button class="primary" onclick={() => rescuePhotos(remoteItems.length)} disabled={rescue.progress !== null} data-action="photos-rescue">
            <CloudDownload size={16} />
            {rescue.progress !== null ? i18n.t.app.rescuingPhotos(rescue.progress) : t.rescue}
          </button>
        {:else}
          <p class="muted">{t.remoteDesktopOnly}</p>
        {/if}
      </div>
    {/if}
  {/if}

  {#if (tab === "missing" || tab === "unused") && !local}
    <p class="muted">{t.desktopOnly}</p>
  {:else if (tab === "missing" || tab === "unused") && !scan}
    {#if scanError}<p class="error" role="alert">{scanError}</p>{:else}<p class="muted">{t.scanning}</p>{/if}
  {:else if tab === "unused"}
    {#if unused.length === 0}
      <EmptyState icon={Images} title={t.emptyUnused} compact positive />
    {:else if shownUnused.length === 0}
      <EmptyState title={t.emptyFilter} compact />
    {:else}
      <ul class="grid" data-unused-list>
        {#each shownUnused.slice(0, LIMIT) as file (file)}
          <li class="card" data-unused={file}>
            {@render thumb({ url: file, key: file, remote: false, image: isImageMedia(file), uses: [] }, false)}
            <div class="body">
              <span class="name" title={file}>{mediaFileName(file)}</span>
              <div class="card-actions">
                {#if app.canEdit}<button class="compact" onclick={() => (assignFile = file)} data-action="photos-assign">{t.assign}</button>{/if}
                <button class="compact ghost" onclick={() => reveal(file)}>{t.reveal}</button>
              </div>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  {:else if shown.length === 0}
    {#if tab === "missing"}
      <EmptyState icon={Images} title={t.emptyMissing} compact positive />
    {:else if tab === "remote"}
      <EmptyState icon={Images} title={t.emptyRemote} compact positive />
    {:else if items.length === 0}
      <EmptyState icon={Images} title={t.empty} />
    {:else}
      <EmptyState title={t.emptyFilter} compact />
    {/if}
  {:else}
    <p class="summary muted" data-summary>{t.files(shown.length)}</p>
    <ul class="grid" data-photo-list>
      {#each shown.slice(0, LIMIT) as item (item.key)}
        {@const status = scan?.status.get(item.key)}
        {@const broken = tab === "missing" && status === "missing"}
        <li class="card" class:broken data-photo={item.url}>
          {@render thumb(item, broken)}
          <div class="body">
            <span class="name" title={item.url}>{item.title ?? mediaFileName(item.url)}</span>
            {#if item.title}<span class="file" title={item.url}>{mediaFileName(item.url)}</span>{/if}
            {#if tab === "missing" && status === "outside"}<span class="warn">{t.outside}</span>{/if}
            {@render usesList(item)}
            {#if tab === "missing" && local && app.canEdit}
              <div class="card-actions">
                {#if status === "outside" && supported(item)}
                  <button class="compact" onclick={() => copyIn(item)} disabled={busy} title={t.copyInTitle} data-action="photos-copy-in">{t.copyIn}</button>
                {:else if supported(item)}
                  <button class="compact" onclick={() => locate(item)} disabled={busy} title={t.locateTitle} data-action="photos-locate">{t.locate}</button>
                {/if}
                <button class="compact ghost" onclick={() => removeRefs(item)} disabled={busy} data-action="photos-remove">{t.removeRefs}</button>
              </div>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if taggerUrl}
  <PhotoTagger url={taggerUrl} onclose={() => (taggerUrl = null)} />
{/if}
{#if documentItem}
  <MediaViewer items={[{ url: documentItem.url, title: documentItem.title }]} onclose={() => (documentItem = null)} />
{/if}
{#if assignFile}
  <PersonPicker title={t.assignTitle} allowCreate={false} onpick={assign} oncancel={() => (assignFile = null)} />
{/if}

<style>
  .photos {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 1rem;
    gap: 0.75rem;
    overflow-y: auto;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .bar .tabs {
    flex: 1 1 auto;
  }
  .bar .filter {
    flex: 0 1 16rem;
    min-width: 10rem;
  }
  .count {
    display: inline-block;
    min-width: 1.5em;
    padding: 0 0.4em;
    margin-left: 0.15em;
    border-radius: 999px;
    background: var(--hover);
    color: var(--muted);
    font-size: var(--fs-xs);
    font-weight: 600;
    text-align: center;
  }
  button.active .count {
    background: color-mix(in srgb, var(--on-accent) 22%, transparent);
    color: var(--on-accent);
  }
  .count.alert,
  button.active .count.alert {
    background: var(--danger-soft);
    color: var(--danger-text);
  }
  .intro {
    margin: 0;
    max-width: 52rem;
    color: var(--muted);
  }
  .muted {
    margin: 0;
    color: var(--muted);
  }
  .error {
    margin: 0;
    color: var(--danger-text);
  }
  .kinds,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .summary {
    font-size: var(--fs-sm);
  }
  .grid {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(13rem, 1fr));
    gap: 0.75rem;
  }
  .card {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel);
    overflow: hidden;
  }
  .card.broken {
    border-color: var(--danger-soft);
  }
  .thumb {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    aspect-ratio: 4 / 3;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: var(--hover);
    color: var(--muted);
    overflow: hidden;
  }
  .thumb :global(img) {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.5rem 0.6rem 0.6rem;
    min-width: 0;
  }
  .name {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .file,
  .note {
    font-size: var(--fs-xs);
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .warn {
    font-size: var(--fs-xs);
    color: var(--warn-text);
  }
  .uses {
    list-style: none;
    margin: 0.15rem 0 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    font-size: var(--fs-sm);
  }
  .uses li {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .card-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    margin-top: 0.35rem;
  }
</style>
