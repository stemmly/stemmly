<script lang="ts">
  import { onMount } from "svelte";
  import LockKeyhole from "@lucide/svelte/icons/lock-keyhole";
  import Settings from "@lucide/svelte/icons/settings";
  import Info from "@lucide/svelte/icons/info";
  import FlaskConical from "@lucide/svelte/icons/flask-conical";
  import X from "@lucide/svelte/icons/x";
  import { app, applyHashToState, syncHashFromState } from "./lib/state.svelte";
  import { i18n } from "./lib/i18n.svelte";
  import { ui } from "./lib/ui.svelte";
  import { logout, reloadFile, save } from "./lib/actions.svelte";
  import LanguageSwitch from "./lib/components/LanguageSwitch.svelte";
  import Sidebar from "./lib/components/Sidebar.svelte";
  import Topbar from "./lib/components/Topbar.svelte";
  import CommandPalette from "./lib/components/CommandPalette.svelte";
  import UpdateNotice from "./lib/components/UpdateNotice.svelte";
  import { updater } from "./lib/updater.svelte";
  import SettingsDialog from "./lib/components/SettingsDialog.svelte";
  import AboutDialog from "./lib/components/AboutDialog.svelte";
  import NewTreeWizard from "./lib/components/NewTreeWizard.svelte";
  import Logo from "./lib/components/ui/Logo.svelte";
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
  import DesktopStart from "./lib/components/DesktopStart.svelte";
  import ResearchView from "./lib/components/ResearchView.svelte";
  import VersionsDialog from "./lib/components/VersionsDialog.svelte";
  import BackupsDialog from "./lib/components/BackupsDialog.svelte";
  import { analysis } from "./lib/analysis.svelte";
  import SourcesView from "./lib/components/SourcesView.svelte";
  import StatsView from "./lib/components/StatsView.svelte";
  import ReportDialog from "./lib/components/ReportDialog.svelte";
  import ChronicleDialog from "./lib/components/ChronicleDialog.svelte";
  import AiDialog from "./lib/components/AiDialog.svelte";
  import { mcp } from "./lib/mcp.svelte";
  import { prefs } from "./lib/prefs.svelte";
  import RelationView from "./lib/components/RelationView.svelte";
  import ExportDialog from "./lib/components/ExportDialog.svelte";
  import ExcerptDialog from "./lib/components/ExcerptDialog.svelte";
  import ReplaceDialog from "./lib/components/ReplaceDialog.svelte";
  import MediaRulesDialog from "./lib/components/MediaRulesDialog.svelte";
  import MediaSortDialog from "./lib/components/MediaSortDialog.svelte";
  import MediaPlaceDialog from "./lib/components/MediaPlaceDialog.svelte";
  import { placement } from "./lib/media-order.svelte";
  import CalendarDialog from "./lib/components/CalendarDialog.svelte";
  import GeoView from "./lib/components/GeoView.svelte";
  import ExchangeView from "./lib/components/ExchangeView.svelte";
  import StoriesView from "./lib/components/StoriesView.svelte";
  import PhotosView from "./lib/components/PhotosView.svelte";
  import TimelineView from "./lib/components/TimelineView.svelte";
  import StoryDialog from "./lib/components/StoryDialog.svelte";
  import MoveWizard from "./lib/components/MoveWizard.svelte";
  import ExchangeSendDialog from "./lib/components/ExchangeSendDialog.svelte";
  import { exchange } from "./lib/exchange.svelte";
  import { ask, message, IS_DEMO, IS_DESKTOP } from "./lib/platform";
  import { demo } from "./lib/demo.svelte";
  import { desktop } from "./lib/platform/desktop";
  import { openLocalPath } from "./lib/local-file";

  let dragging = $state(false);
  /** Online-Demo: Hinweis-Banner für diese Sitzung ausgeblendet. */
  let demoNoticeHidden = $state(false);

  onMount(() => {
    const onHash = () => applyHashToState();
    window.addEventListener("hashchange", onHash);
    const cleanups: (() => void)[] = [() => window.removeEventListener("hashchange", onHash)];
    if (IS_DESKTOP) cleanups.push(initDesktop());
    else if (IS_DEMO) void demo.load();
    else auth.init();
    return () => cleanups.forEach((c) => c());
  });

  /** Desktop: Startdatei, Drag&Drop, Schließen-Schutz, externe Änderungen. */
  function initDesktop(): () => void {
    const unlisten: Promise<() => void>[] = [];
    const open = async (path: string) => {
      // Änderungspaket des Familien-Austauschs: mit dem offenen Stammbaum vergleichen
      const error = /\.stemmly$/i.test(path) ? await exchange.openPath(path) : ((await openLocalPath(path)) ?? (await exchange.openPending()));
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
          const ged = e.paths.find((p) => /\.(ged|gdz|gramps|stemmly)$/i.test(p));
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
    void updater.init();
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

  // Desktop: Zugang für KI-Programme (MCP), solange eingeschaltet
  $effect(() => {
    if (!IS_DESKTOP) return;
    if (prefs.value.aiEnabled && prefs.value.mcpEnabled) void mcp.start();
    else void mcp.stop();
  });

  // Desktop: Fenstertitel mit Dateiname und Änderungsmarker.
  $effect(() => {
    if (!IS_DESKTOP) return;
    const title = app.model ? `${app.dirty ? "● " : ""}${app.fileName} – Stemmly` : "Stemmly";
    void desktop.setTitle(title);
  });

  function onKeydown(e: KeyboardEvent) {
    if (!(e.ctrlKey || e.metaKey)) return;
    // Befehlspalette: überall, sobald man angemeldet ist bzw. in der Desktop-App
    if (e.key.toLowerCase() === "k" && (IS_DESKTOP || IS_DEMO || auth.user)) {
      e.preventDefault();
      ui.palette = !ui.palette;
      return;
    }
    // Suchen und Ersetzen (Plan 14); Suchen geht auch mit Leserecht
    if (e.key.toLowerCase() === "h" && app.model && !e.shiftKey) {
      e.preventDefault();
      ui.open("replace");
      return;
    }
    if (!app.model || !app.canEdit) return;
    if (e.key.toLowerCase() === "s") {
      e.preventDefault();
      void save();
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

  /** Personen in nicht verbundenen Gruppen (ohne die als bewusst getrennt markierten). */
  const unconnectedPersons = $derived(app.importReport ? analysis.openGroups.reduce((sum, g) => sum + g.persons.length, 0) : 0);
  const reportProblems = $derived(
    app.importReport
      ? app.importReport.invalidDates + app.importReport.integrityErrors + app.importReport.integrityWarnings + unconnectedPersons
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
  {#if IS_DEMO && !app.model}
    <!-- Online-Demo: keine Anmeldung, keine Übersicht – nur die Beispiel-Familie -->
    <div class="loading" role="status">
      {#if demo.failed}
        <p>{i18n.t.demo.loadFailed}</p>
        <button class="primary" onclick={() => void demo.load()}>{i18n.t.demo.retry}</button>
      {:else}
        {i18n.t.demo.loading}
      {/if}
    </div>
  {:else if !IS_DESKTOP && !IS_DEMO && !auth.ready}
    <div class="loading">{i18n.t.common.loading}</div>
  {:else if !IS_DESKTOP && !IS_DEMO && !auth.user}
    <LoginView />
  {:else if !app.model}
    <header class="startbar">
      {#if !IS_DESKTOP}
        <span class="brand"><Logo size={26} /> Stemmly</span>
      {/if}
      <span class="spacer"></span>
      {#if auth.user}
        <span class="user">{auth.user.email}</span>
        <button onclick={logout}>{i18n.t.app.logout}</button>
      {/if}
      <LanguageSwitch />
      <button class="ghost icon" onclick={() => ui.open("settings")} title={i18n.t.nav.settings} aria-label={i18n.t.nav.settings} data-action="settings">
        <Settings size={18} />
      </button>
      <button class="ghost icon" onclick={() => ui.open("about")} title={i18n.t.nav.about} aria-label={i18n.t.nav.about} data-action="about">
        <Info size={18} />
      </button>
    </header>
    <div class="content">
      <main>
        {#if IS_DESKTOP}<DesktopStart />{:else}<TreesView />{/if}
      </main>
    </div>
  {:else}
    <div class="shell">
      <Sidebar />
      <div class="workspace">
        <Topbar />

        {#if IS_DEMO && !demoNoticeHidden}
          <div class="banner demo" role="note" data-demo-banner>
            <FlaskConical size={16} />
            <span>{i18n.t.demo.banner}</span>
            <span class="spacer"></span>
            <a class="cta" href={demo.downloadUrl} data-action="demo-download">{i18n.t.demo.download}</a>
            <button class="ghost icon" title={i18n.t.demo.hide} aria-label={i18n.t.demo.hide} onclick={() => (demoNoticeHidden = true)}>
              <X size={16} />
            </button>
          </div>
        {/if}

        {#if app.importReport && (reportProblems > 0 || app.importReport.convertedFrom)}
          {@const r = app.importReport}
          <div class="banner report" role="status">
            <span title={r.vendorTags.length ? i18n.t.app.vendorTagsKept(r.vendorTags.slice(0, 12).map(([t, n]) => `${t} (${n})`).join(", ")) : undefined}>
              <strong>{i18n.t.app.importReport}</strong>
              {i18n.t.common.persons(r.individuals)}, {i18n.t.common.families(r.families)}, {i18n.t.common.sources(r.sources)}{r.sourceSystem ? i18n.t.app.importFrom(r.sourceSystem) : ""}
              {#if r.invalidDates}{i18n.t.app.invalidDates(r.invalidDates)}{/if}
              {#if r.integrityErrors}{i18n.t.app.linkErrors(r.integrityErrors)}{/if}
              {#if r.integrityWarnings}{i18n.t.app.hints(r.integrityWarnings)}{/if}
              {#if unconnectedPersons}{i18n.t.app.unconnected(unconnectedPersons)}{/if}
              {#if r.convertedFrom}{r.convertedFrom.startsWith("Gramps")
                  ? i18n.t.app.convertedGramps(r.convertedFrom)
                  : r.convertedFrom.startsWith("GEDCOM 7")
                    ? i18n.t.app.convertedGedcom7(r.convertedFrom)
                    : r.convertedFrom === "UTF-8"
                      ? i18n.t.app.repairedCharacters
                      : i18n.t.app.convertedEncoding(r.convertedFrom)}{app.localPath ? i18n.t.app.convertedSavedAsNew : ""}{/if}
            </span>
            <span class="spacer"></span>
            {#if reportProblems > 0}<button
              onclick={() => {
                app.view = "research";
                app.researchTab = "integrity";
                app.importReport = null;
              }}>{i18n.t.common.show}</button
            >{/if}
            <button class="ghost" onclick={() => (app.importReport = null)}>{i18n.t.common.hide}</button>
          </div>
        {/if}

        {#if app.privacyFiltered !== null}
          <div class="banner privacy" role="status">
            <LockKeyhole size={16} />
            {i18n.t.app.privacyBanner(app.privacyFiltered)}
          </div>
        {/if}

        {#if app.notice}
          <div class="banner notice" role="status">
            {app.notice}
            <span class="spacer"></span>
            <button onclick={() => (app.notice = null)}>{i18n.t.common.ok}</button>
          </div>
        {/if}

        {#if app.externalChange}
          <div class="banner" role="alert">
            {i18n.t.app.externalChange}
            <span class="spacer"></span>
            <button onclick={reloadFile}>{i18n.t.app.reload}</button>
            <button class="ghost" onclick={() => (app.externalChange = false)}>{i18n.t.common.ignore}</button>
          </div>
        {/if}

        <div class="content">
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
            {:else if app.view === "family"}
              <ExchangeView />
            {:else if app.view === "stories"}
              <StoriesView />
            {:else if app.view === "timeline"}
              <TimelineView />
            {:else if app.view === "photos"}
              <PhotosView />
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
        </div>
      </div>
    </div>
  {/if}

  {#if ui.dialog === "versions" && app.treeId}
    <VersionsDialog onClose={() => ui.close()} />
  {:else if ui.dialog === "backups" && app.localPath}
    <BackupsDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "reports" && app.model}
    <ReportDialog onClose={() => ui.close()} />
  {:else if ui.dialog === "ai" && app.model}
    <AiDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "chronicle" && app.model}
    <ChronicleDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "export" && app.model}
    <ExportDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "settings"}
    <SettingsDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "about"}
    <AboutDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "newTree"}
    <NewTreeWizard onclose={() => ui.close()} />
  {:else if ui.dialog === "exchangeSend" && app.model}
    <ExchangeSendDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "replace" && app.model}
    <ReplaceDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "mediaRules" && app.localPath && app.model}
    <MediaRulesDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "mediaSort" && app.localPath && app.model}
    <MediaSortDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "excerpt" && app.model}
    <ExcerptDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "calendar" && app.model}
    <CalendarDialog onclose={() => ui.close()} />
  {:else if ui.dialog === "move"}
    <MoveWizard onclose={() => ui.close()} />
  {/if}

  {#if ui.story && app.model}
    {#key `${ui.story.owner}#${ui.story.index}`}
      <StoryDialog story={ui.story} onclose={() => (ui.story = null)} />
    {/key}
  {/if}

  {#if placement.pending}
    <MediaPlaceDialog request={placement.pending} />
  {/if}

  {#if ui.palette}
    <CommandPalette />
  {/if}

  {#if IS_DESKTOP}
    <UpdateNotice />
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
    color: var(--muted);
  }
  .shell {
    flex: 1;
    display: flex;
    min-height: 0;
  }
  .workspace {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .startbar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0.75rem;
  }
  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.6rem;
    font-weight: 700;
    font-size: 1.1rem;
  }
  .spacer {
    flex: 1;
  }
  .user {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .banner {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.4rem 0.75rem 0.4rem 1rem;
    background: var(--warn-soft);
    border-bottom: 1px solid var(--warn-border);
    font-size: var(--fs-sm);
  }
  .banner.privacy,
  .banner.demo {
    background: var(--info-soft);
    border-bottom-color: var(--info-border);
  }
  .banner.demo .cta {
    font-weight: 600;
    white-space: nowrap;
  }
  .banner button {
    padding: 0.2rem 0.6rem;
    font-size: var(--fs-sm);
  }
</style>
