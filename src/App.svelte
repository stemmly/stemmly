<script lang="ts">
  import { onMount } from "svelte";
  import { app, VIEW_LABELS, applyHashToState, syncHashFromState, type ViewId } from "./lib/state.svelte";
  import { i18n } from "./lib/i18n.svelte";
  import LanguageSwitch from "./lib/components/LanguageSwitch.svelte";
  import { auth } from "./lib/auth.svelte";
  import { api } from "./lib/api";
  import { readDroppedFile } from "./lib/fileio";
  import ConflictDialog from "./lib/components/ConflictDialog.svelte";
  import TreesView from "./lib/components/TreesView.svelte";
  import LoginView from "./lib/components/LoginView.svelte";
  import TreeView from "./lib/components/TreeView.svelte";
  import PersonList from "./lib/components/PersonList.svelte";
  import PedigreeView from "./lib/components/PedigreeView.svelte";
  import FanView from "./lib/components/FanView.svelte";
  import PersonDetail from "./lib/components/PersonDetail.svelte";
  import PersonEdit from "./lib/components/PersonEdit.svelte";
  import SearchBox from "./lib/components/SearchBox.svelte";
  import DesktopStart from "./lib/components/DesktopStart.svelte";
  import ResearchView from "./lib/components/ResearchView.svelte";
  import VersionsDialog from "./lib/components/VersionsDialog.svelte";
  import SourcesView from "./lib/components/SourcesView.svelte";
  import StatsView from "./lib/components/StatsView.svelte";
  import ReportDialog from "./lib/components/ReportDialog.svelte";
  import RelationView from "./lib/components/RelationView.svelte";
  import ExportDialog from "./lib/components/ExportDialog.svelte";
  import GeoView from "./lib/components/GeoView.svelte";
  import { ask, message, IS_DESKTOP } from "./lib/platform";
  import { desktop } from "./lib/platform/desktop";
  import { openLocalPath, remoteFileNodes, rescueRemoteMedia } from "./lib/local-file";

  const views = Object.keys(VIEW_LABELS) as ViewId[];

  let dragging = $state(false);
  let exporting = $state(false);
  let showVersions = $state(false);
  let showReports = $state(false);

  onMount(() => {
    const onHash = () => applyHashToState();
    window.addEventListener("hashchange", onHash);
    const cleanups: (() => void)[] = [() => window.removeEventListener("hashchange", onHash)];
    if (IS_DESKTOP) cleanups.push(initDesktop());
    else auth.init();
    return () => cleanups.forEach((c) => c());
  });

  /** Desktop: Startdatei, Drag&Drop, Schließen-Schutz, externe Änderungen. */
  function initDesktop(): () => void {
    const unlisten: Promise<() => void>[] = [];
    const open = async (path: string) => {
      const error = await openLocalPath(path);
      if (error) await message(error);
    };
    desktop.startupFile().then((p) => {
      if (p) void open(p);
    });
    unlisten.push(desktop.onOpenFile(open));
    unlisten.push(
      desktop.onDragDrop((e) => {
        if (e.type === "leave") dragging = false;
        else if (e.type === "enter") dragging = true;
        else if (e.type === "drop") {
          dragging = false;
          const ged = e.paths.find((p) => /\.(ged|gramps)$/i.test(p));
          if (ged) open(ged);
          else if (e.paths.length > 0) message(i18n.t.app.dropOnlyGedcom);
        }
      }),
    );
    unlisten.push(
      desktop.onCloseRequested(
        async () => !app.dirty || (await ask(i18n.t.app.quitUnsaved)),
      ),
    );
    const onFocus = () => void app.checkExternalChange();
    window.addEventListener("focus", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      unlisten.forEach((u) => u.then((f) => f()));
    };
  }

  $effect(() => {
    if (app.model) syncHashFromState();
  });

  // Desktop: Fenstertitel mit Dateiname und Änderungsmarker.
  $effect(() => {
    if (!IS_DESKTOP) return;
    const title = app.model ? `${app.dirty ? "● " : ""}${app.fileName} – Stemmly` : "Stemmly";
    void desktop.setTitle(title);
  });

  // Desktop: Anzahl entfernter Foto-URLs (z. B. MyHeritage-CDN) im offenen Baum.
  const remoteMediaCount = $derived(
    IS_DESKTOP && app.model && app.localPath ? remoteFileNodes(app.model.file.records).length : 0,
  );
  let rescuing = $state<string | null>(null);

  async function rescue() {
    if (!(await ask(i18n.t.app.rescueAsk(remoteMediaCount)))) return;
    rescuing = "0 %";
    try {
      const { ok, failed } = await rescueRemoteMedia((done, total) => {
        rescuing = `${Math.round((done / total) * 100)} %`;
      });
      let text = i18n.t.app.rescueDone(ok);
      if (ok > 0) text += i18n.t.app.rescueSaveHint;
      if (failed.length > 0) text += i18n.t.app.rescueFailed(failed.length, failed.slice(0, 8).join("\n"));
      await message(text);
    } finally {
      rescuing = null;
    }
  }

  async function save() {
    const error = await app.save();
    if (error) await message(error);
  }

  async function reload() {
    if (app.dirty && !(await ask(i18n.t.app.reloadUnsaved))) return;
    const error = await app.reloadLocal();
    if (error) await message(error);
  }

  async function logout() {
    if (app.dirty && !(await ask(i18n.t.app.logoutUnsaved))) return;
    app.closeTree();
    await auth.logout();
  }

  async function back() {
    const question = IS_DESKTOP ? i18n.t.app.closeUnsavedDesktop : i18n.t.app.closeUnsavedWeb;
    if (app.dirty && !(await ask(question))) return;
    app.closeTree();
  }

  function onKeydown(e: KeyboardEvent) {
    if (!app.model || !app.canEdit || !(e.ctrlKey || e.metaKey)) return;
    if (e.key.toLowerCase() === "s") {
      e.preventDefault();
      save();
      return;
    }
    // Undo/Redo nicht aus Textfeldern abfangen (dort gilt das Eingabe-Undo)
    const t = e.target as HTMLElement;
    if (t.tagName === "INPUT" || t.tagName === "TEXTAREA") return;
    if (e.key.toLowerCase() === "z" && !e.shiftKey) {
      e.preventDefault();
      app.undo();
    } else if (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey)) {
      e.preventDefault();
      app.redo();
    }
  }

  // Drag&Drop lädt eine GEDCOM-Datei als neuen Baum auf den Server hoch
  // (nur in der Übersicht, um offene Bearbeitungen nicht zu überschreiben).
  async function onDrop(e: DragEvent) {
    e.preventDefault();
    dragging = false;
    if (!auth.user || app.model || !e.dataTransfer) return;
    const f = await readDroppedFile(e.dataTransfer);
    if (!f) return;
    try {
      const name = f.name.replace(/\.(ged|gramps)$/i, "") || i18n.t.app.untitledTree;
      const { tree } = await api.createTree(name, f.text);
      const { tree: full } = await api.getTree(tree.id);
      app.loadServerTree(full);
      app.noteConversion(f.convertedFrom);
    } catch (err) {
      await message(err instanceof Error ? err.message : i18n.t.app.uploadFailed);
    }
  }

  const canDrop = $derived(IS_DESKTOP || (!!auth.user && !app.model));

  const reportProblems = $derived(
    app.importReport
      ? app.importReport.invalidDates + app.importReport.integrityErrors + app.importReport.integrityWarnings
      : 0,
  );
</script>

<svelte:window
  ondragover={(e) => {
    if (IS_DESKTOP || !canDrop) return;
    e.preventDefault();
    dragging = true;
  }}
  ondragleave={() => (dragging = false)}
  ondrop={onDrop}
  onkeydown={onKeydown}
/>

<div class="app">
  {#key i18n.locale}
  {#if !IS_DESKTOP && !auth.ready}
    <div class="loading">{i18n.t.common.loading}</div>
  {:else if !IS_DESKTOP && !auth.user}
    <LoginView />
  {:else}
    <header>
      <h1>🌳 Stemmly</h1>
      {#if app.model}
        {#if IS_DESKTOP}
          <button class="back" onclick={back} title={i18n.t.app.backDesktopTitle}>{i18n.t.app.backDesktop}</button>
        {:else}
          <button class="back" onclick={back} title={i18n.t.app.backWebTitle}>{i18n.t.app.backWeb}</button>
        {/if}
        <nav>
          {#each views as id (id)}
            <button class:active={app.view === id} onclick={() => (app.view = id)}>{i18n.t.views[id]}</button>
          {/each}
        </nav>
        <SearchBox />
        {#if app.canEdit}
          <span class="edit-controls">
            <button onclick={() => app.undo()} disabled={!app.canUndo} title={i18n.t.app.undo}>↶</button>
            <button onclick={() => app.redo()} disabled={!app.canRedo} title={i18n.t.app.redo}>↷</button>
            <button onclick={save} title={i18n.t.app.saveTitle}>
              {i18n.t.common.save}{#if app.dirty}<span class="dirty">●</span>{/if}
            </button>
          </span>
        {:else}
          <span class="readonly" title={i18n.t.app.readOnlyTitle}>{i18n.t.app.readOnly}</span>
        {/if}
        {#if remoteMediaCount > 0 && app.canEdit}
          <button onclick={rescue} disabled={!!rescuing} title={i18n.t.app.rescuePhotosTitle}>
            {rescuing ? i18n.t.app.rescuingPhotos(rescuing) : i18n.t.app.rescuePhotos(remoteMediaCount)}
          </button>
        {/if}
        {#if app.treeId}
          <button onclick={() => (showVersions = true)} title={i18n.t.app.versionsTitle}>
            {i18n.t.app.versions}
          </button>
        {/if}
        <button onclick={() => (showReports = true)} title={i18n.t.app.reportsTitle}>
          {i18n.t.app.reports}
        </button>
        <button onclick={() => (exporting = true)} title={i18n.t.app.exportTitle}>
          {i18n.t.app.export}
        </button>
        <span class="filename" title={app.localPath ?? undefined}>
          {i18n.t.app.fileInfo(app.fileName, app.model.individuals.size)}
        </span>
      {/if}
      {#if auth.user}
        <span class="userbar">
          <span class="user">{auth.user.email}</span>
          <button onclick={logout}>{i18n.t.app.logout}</button>
        </span>
      {/if}
      <span class="lang-slot"><LanguageSwitch /></span>
    </header>

    {#if app.model && app.importReport && (reportProblems > 0 || app.importReport.convertedFrom)}
      {@const r = app.importReport}
      <div class="banner report" role="status">
        <span title={r.vendorTags.length ? i18n.t.app.vendorTagsKept(r.vendorTags.slice(0, 12).map(([t, n]) => `${t} (${n})`).join(", ")) : undefined}>
          <strong>{i18n.t.app.importReport}</strong>
          {i18n.t.common.persons(r.individuals)}, {i18n.t.common.families(r.families)}, {i18n.t.common.sources(r.sources)}{r.sourceSystem ? i18n.t.app.importFrom(r.sourceSystem) : ""}
          {#if r.invalidDates}{i18n.t.app.invalidDates(r.invalidDates)}{/if}
          {#if r.integrityErrors}{i18n.t.app.linkErrors(r.integrityErrors)}{/if}
          {#if r.integrityWarnings}{i18n.t.app.hints(r.integrityWarnings)}{/if}
          {#if r.convertedFrom}{r.convertedFrom.startsWith("Gramps") ? i18n.t.app.convertedGramps(r.convertedFrom) : i18n.t.app.convertedEncoding(r.convertedFrom)}{app.localPath ? i18n.t.app.convertedSavedAsNew : ""}{/if}
        </span>
        {#if reportProblems > 0}<button
          onclick={() => {
            app.view = "research";
            app.researchTab = "integrity";
            app.importReport = null;
          }}>{i18n.t.common.show}</button
        >{/if}
        <button onclick={() => (app.importReport = null)}>{i18n.t.common.hide}</button>
      </div>
    {/if}

    {#if app.model && app.privacyFiltered !== null}
      <div class="banner privacy" role="status">
        {i18n.t.app.privacyBanner(app.privacyFiltered)}
      </div>
    {/if}

    {#if app.notice}
      <div class="banner notice" role="status">
        {app.notice}
        <button onclick={() => (app.notice = null)}>{i18n.t.common.ok}</button>
      </div>
    {/if}

    {#if app.externalChange}
      <div class="banner">
        {i18n.t.app.externalChange}
        <button onclick={reload}>{i18n.t.app.reload}</button>
        <button onclick={() => (app.externalChange = false)}>{i18n.t.common.ignore}</button>
      </div>
    {/if}

    <div class="content">
      {#if !app.model}
        <main>
          {#if IS_DESKTOP}<DesktopStart />{:else}<TreesView />{/if}
        </main>
      {:else}
        <main>
          {#if app.view === "tree"}
            <TreeView />
          {:else if app.view === "list"}
            <PersonList />
          {:else if app.view === "pedigree"}
            <PedigreeView />
          {:else if app.view === "fan"}
            <FanView />
          {:else if app.view === "relation"}
            <RelationView />
          {:else if app.view === "map"}
            <GeoView />
          {:else if app.view === "sources"}
            <SourcesView />
          {:else if app.view === "stats"}
            <StatsView />
          {:else}
            <ResearchView />
          {/if}
        </main>
        {#if app.detailXref}
          {#if app.editing}
            <PersonEdit />
          {:else}
            <PersonDetail />
          {/if}
        {/if}
      {/if}
    </div>
  {/if}

  {#if showVersions && app.treeId}
    <VersionsDialog onClose={() => (showVersions = false)} />
  {/if}
  {#if showReports && app.model}
    <ReportDialog onClose={() => (showReports = false)} />
  {/if}
  {#if exporting && app.model}
    <ExportDialog onclose={() => (exporting = false)} />
  {/if}

  {#if dragging && canDrop}
    <div class="dropzone">
      {IS_DESKTOP ? i18n.t.app.dropDesktop : i18n.t.app.dropWeb}
    </div>
  {/if}
  {/key}
</div>

{#if app.conflict}
  <ConflictDialog pending={app.conflict} />
{/if}

<style>
  .loading {
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--muted, #666);
  }
  .back {
    white-space: nowrap;
  }
  .banner.privacy {
    background: #eef4fb;
    border-bottom-color: #b9cde6;
  }
  .banner {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.4rem 1rem;
    background: #fff4d6;
    border-bottom: 1px solid #e6c96b;
    font-size: 0.9rem;
  }
  .userbar {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    white-space: nowrap;
  }
  .user {
    font-size: 0.85rem;
    color: var(--muted, #666);
  }
  .readonly {
    font-size: 0.8rem;
    color: var(--muted, #666);
    white-space: nowrap;
  }
  /* Sprachumschalter ganz rechts; sitzt schon etwas rechts (Dateiname, Nutzer), dahinter. */
  .lang-slot {
    margin-left: auto;
  }
  :global(.filename) ~ .lang-slot,
  .userbar ~ .lang-slot {
    margin-left: 0.5rem;
  }
  /* Wenn ein Baum offen ist, sitzt .filename bereits rechts; userbar dahinter. */
  .filename + .userbar {
    margin-left: 0.75rem;
  }
</style>
