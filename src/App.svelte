<script lang="ts">
  import { onMount } from "svelte";
  import { app, VIEW_LABELS, applyHashToState, syncHashFromState, type ViewId } from "./lib/state.svelte";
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

  const views = Object.entries(VIEW_LABELS) as [ViewId, string][];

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
          else if (e.paths.length > 0) message("Bitte eine GEDCOM-Datei (.ged) oder Gramps-Datei (.gramps) ablegen.");
        }
      }),
    );
    unlisten.push(
      desktop.onCloseRequested(
        async () => !app.dirty || (await ask("Es gibt ungespeicherte Änderungen. Trotzdem beenden?")),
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
    if (
      !(await ask(
        `${remoteMediaCount} Foto-Verweis(e) zeigen auf entfernte URLs (z. B. MyHeritage, Links laufen ab).\n\n` +
          "Fotos jetzt in den Ordner medien/ neben der Datei herunterladen und Verweise umstellen?",
      ))
    ) {
      return;
    }
    rescuing = "0 %";
    try {
      const { ok, failed } = await rescueRemoteMedia((done, total) => {
        rescuing = `${Math.round((done / total) * 100)} %`;
      });
      let text = `${ok} Foto(s) gesichert.`;
      if (ok > 0) text += " Bitte speichern, um die geänderten Verweise zu übernehmen.";
      if (failed.length > 0) {
        text +=
          `\n\n${failed.length} Download(s) fehlgeschlagen:\n` +
          failed.slice(0, 8).join("\n") +
          "\n\nBei HTTP 403 ist der Link abgelaufen — hilft nur ein frischer Export.";
      }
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
    if (app.dirty && !(await ask("Ungespeicherte Änderungen verwerfen und die Datei neu laden?"))) return;
    const error = await app.reloadLocal();
    if (error) await message(error);
  }

  async function logout() {
    if (app.dirty && !(await ask("Es gibt ungespeicherte Änderungen. Wirklich abmelden?"))) return;
    app.closeTree();
    await auth.logout();
  }

  async function back() {
    const where = IS_DESKTOP ? "Datei schließen" : "Wirklich zur Übersicht zurück";
    if (app.dirty && !(await ask(`Es gibt ungespeicherte Änderungen. ${where}?`))) return;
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
      const name = f.name.replace(/\.(ged|gramps)$/i, "") || "Unbenannter Baum";
      const { tree } = await api.createTree(name, f.text);
      const { tree: full } = await api.getTree(tree.id);
      app.loadServerTree(full);
      app.noteConversion(f.convertedFrom);
    } catch (err) {
      await message(err instanceof Error ? err.message : "Hochladen fehlgeschlagen.");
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
  {#if !IS_DESKTOP && !auth.ready}
    <div class="loading">Lädt…</div>
  {:else if !IS_DESKTOP && !auth.user}
    <LoginView />
  {:else}
    <header>
      <h1>🌳 Stemmly</h1>
      {#if app.model}
        {#if IS_DESKTOP}
          <button class="back" onclick={back} title="Datei schließen">← Start</button>
        {:else}
          <button class="back" onclick={back} title="Zurück zur Übersicht">← Bäume</button>
        {/if}
        <nav>
          {#each views as [id, label] (id)}
            <button class:active={app.view === id} onclick={() => (app.view = id)}>{label}</button>
          {/each}
        </nav>
        <SearchBox />
        {#if app.canEdit}
          <span class="edit-controls">
            <button onclick={() => app.undo()} disabled={!app.canUndo} title="Rückgängig (Strg+Z)">↶</button>
            <button onclick={() => app.redo()} disabled={!app.canRedo} title="Wiederholen (Strg+Y)">↷</button>
            <button onclick={save} title="Speichern (Strg+S)">
              Speichern{#if app.dirty}<span class="dirty">●</span>{/if}
            </button>
          </span>
        {:else}
          <span class="readonly" title="Nur-Lese-Zugriff (Leserolle)">👁 Nur lesen</span>
        {/if}
        {#if remoteMediaCount > 0 && app.canEdit}
          <button onclick={rescue} disabled={!!rescuing} title="Entfernte Foto-URLs lokal sichern">
            {rescuing ? `Fotos sichern… ${rescuing}` : `⤓ ${remoteMediaCount} Fotos sichern`}
          </button>
        {/if}
        {#if app.treeId}
          <button onclick={() => (showVersions = true)} title="Gespeicherte Stände ansehen und wiederherstellen">
            Versionen…
          </button>
        {/if}
        <button onclick={() => (showReports = true)} title="Ahnenliste, Nachkommenliste, Familienblatt als PDF">
          Berichte…
        </button>
        <button onclick={() => (exporting = true)} title="Kopie zum Weitergeben, mit Schutz lebender Personen">
          Exportieren…
        </button>
        <span class="filename" title={app.localPath ?? undefined}>
          {app.fileName} · {app.model.individuals.size} Personen
        </span>
      {/if}
      {#if auth.user}
        <span class="userbar">
          <span class="user">{auth.user.email}</span>
          <button onclick={logout}>Abmelden</button>
        </span>
      {/if}
    </header>

    {#if app.model && app.importReport && (reportProblems > 0 || app.importReport.convertedFrom)}
      {@const r = app.importReport}
      <div class="banner report" role="status">
        <span title={r.vendorTags.length ? `Herstellerangaben bleiben erhalten: ${r.vendorTags.slice(0, 12).map(([t, n]) => `${t} (${n})`).join(", ")}` : undefined}>
          <strong>Importbericht:</strong>
          {r.individuals} {r.individuals === 1 ? "Person" : "Personen"}, {r.families}
          {r.families === 1 ? "Familie" : "Familien"}, {r.sources} {r.sources === 1 ? "Quelle" : "Quellen"}{r.sourceSystem ? ` aus „${r.sourceSystem}“` : ""}
          {#if r.invalidDates}· {r.invalidDates} ungültige{r.invalidDates === 1 ? "r" : ""} Datumswert{r.invalidDates === 1 ? "" : "e"}{/if}
          {#if r.integrityErrors}· {r.integrityErrors} Verknüpfungsfehler{/if}
          {#if r.integrityWarnings}· {r.integrityWarnings} Hinweis{r.integrityWarnings === 1 ? "" : "e"}{/if}
          {#if r.convertedFrom}· {r.convertedFrom.startsWith("Gramps") ? `Aus ${r.convertedFrom} nach GEDCOM umgewandelt (ohne Medienobjekte)` : `Zeichenkodierung ${r.convertedFrom} wurde nach UTF-8 umgewandelt`}{app.localPath ? " (beim Speichern als neue Datei, das Original bleibt erhalten)" : ""}{/if}
        </span>
        {#if reportProblems > 0}<button
          onclick={() => {
            app.view = "research";
            app.researchTab = "integrity";
            app.importReport = null;
          }}>Ansehen</button
        >{/if}
        <button onclick={() => (app.importReport = null)}>Ausblenden</button>
      </div>
    {/if}

    {#if app.model && app.privacyFiltered !== null}
      <div class="banner privacy" role="status">
        🔒 Datenschutz: {app.privacyFiltered === 1 ? "Eine lebende Person ist" : `${app.privacyFiltered} lebende Personen sind`}
        für dich anonymisiert oder ausgeblendet. Die Eigentümerin bzw. der Eigentümer kann dir die Freigabe erteilen.
      </div>
    {/if}

    {#if app.notice}
      <div class="banner notice" role="status">
        {app.notice}
        <button onclick={() => (app.notice = null)}>OK</button>
      </div>
    {/if}

    {#if app.externalChange}
      <div class="banner">
        Die Datei wurde außerhalb der App geändert.
        <button onclick={reload}>Neu laden</button>
        <button onclick={() => (app.externalChange = false)}>Ignorieren</button>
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
      {IS_DESKTOP ? "GEDCOM-Datei hier ablegen zum Öffnen" : "GEDCOM-Datei hier ablegen (neuer Baum)"}
    </div>
  {/if}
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
  /* Wenn ein Baum offen ist, sitzt .filename bereits rechts; userbar dahinter. */
  .filename + .userbar {
    margin-left: 0.75rem;
  }
</style>
