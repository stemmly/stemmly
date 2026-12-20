<script lang="ts">
  /**
   * Kopfzeile bei geöffnetem Stammbaum: Datei, Suche (Befehlspalette),
   * Rückgängig/Wiederholen, Speichern, Exportieren und seltene Aktionen im Menü.
   */
  import House from "@lucide/svelte/icons/house";
  import Replace from "@lucide/svelte/icons/replace";
  import Search from "@lucide/svelte/icons/search";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import Save from "@lucide/svelte/icons/save";
  import Download from "@lucide/svelte/icons/download";
  import Ellipsis from "@lucide/svelte/icons/ellipsis";
  import Eye from "@lucide/svelte/icons/eye";
  import ImageDown from "@lucide/svelte/icons/image-down";
  import Clock from "@lucide/svelte/icons/clock";
  import ArchiveRestore from "@lucide/svelte/icons/archive-restore";
  import LogOut from "@lucide/svelte/icons/log-out";
  import Settings from "@lucide/svelte/icons/settings";
  import Info from "@lucide/svelte/icons/info";
  import { app } from "../state.svelte";
  import { auth } from "../auth.svelte";
  import { i18n } from "../i18n.svelte";
  import { ui } from "../ui.svelte";
  import { IS_DEMO, IS_DESKTOP } from "../platform";
  import { demo } from "../demo.svelte";
  import { remoteFileNodes } from "../local-file";
  import { closeTree, logout, rescue, rescuePhotos, save } from "../actions.svelte";
  import Menu, { type MenuItem } from "./ui/Menu.svelte";

  const t = $derived(i18n.t.topbar);
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : i18n.locale === "de" ? "Strg" : "Ctrl";

  // Desktop: Anzahl entfernter Foto-URLs (z. B. MyHeritage-CDN) im offenen Baum.
  const remoteMediaCount = $derived(
    IS_DESKTOP && app.model && app.localPath ? remoteFileNodes(app.model.file.records).length : 0,
  );

  const menuItems = $derived.by(() => {
    const items: MenuItem[] = [];
    if (app.model) items.push({ label: i18n.t.replaceDialog.open, icon: Replace, onselect: () => ui.open("replace") });
    if (app.treeId) items.push({ label: i18n.t.app.versions, icon: Clock, onselect: () => ui.open("versions") });
    if (IS_DESKTOP && app.localPath) items.push({ label: i18n.t.backupsDialog.open, icon: ArchiveRestore, onselect: () => ui.open("backups") });
    items.push({ label: i18n.t.nav.settings, icon: Settings, onselect: () => ui.open("settings"), separator: items.length > 0 });
    items.push({ label: i18n.t.nav.about, icon: Info, onselect: () => ui.open("about") });
    if (auth.user) items.push({ label: i18n.t.app.logout, icon: LogOut, onselect: logout, separator: true, hint: auth.user.email });
    return items;
  });
</script>

<header class="topbar">
  {#if IS_DEMO}
    <!-- Online-Demo: zurück zur Homepage statt zur Übersicht der Bäume -->
    <a class="home" href={demo.homeUrl} title={i18n.t.demo.backTitle} data-action="home">
      <House size={17} />
      <span>{i18n.t.demo.back}</span>
    </a>
  {:else}
    <button
      class="ghost home"
      onclick={closeTree}
      title={IS_DESKTOP ? t.homeTitleDesktop : t.homeTitleWeb}
      aria-label={IS_DESKTOP ? i18n.t.app.backDesktopTitle : i18n.t.app.backWebTitle}
      data-action="home"
    >
      <House size={17} />
      <span>{IS_DESKTOP ? t.home : i18n.t.app.backWeb}</span>
    </button>
  {/if}

  <span class="filename" title={app.localPath ?? undefined}>
    <strong>{app.fileName}</strong>
    <span class="count"> · {t.persons(app.model?.individuals.size ?? 0)}</span>
    {#if app.dirty}<span class="dirty" title={t.unsaved} role="img" aria-label={t.unsaved}>●</span>{/if}
  </span>

  <button class="search" onclick={() => (ui.palette = true)} title={t.searchTitle} data-action="search">
    <Search size={16} />
    <span class="search-text">{i18n.t.palette.placeholder}</span>
    <kbd>{mod}+K</kbd>
  </button>

  <span class="spacer"></span>

  {#if remoteMediaCount > 0 && app.canEdit}
    <button onclick={() => rescuePhotos(remoteMediaCount)} disabled={rescue.progress !== null} title={i18n.t.app.rescuePhotosTitle}>
      <ImageDown size={16} />
      {rescue.progress !== null ? i18n.t.app.rescuingPhotos(rescue.progress) : i18n.t.app.rescuePhotos(remoteMediaCount)}
    </button>
  {/if}

  {#if app.canEdit}
    <span class="edit-controls">
      <button class="ghost icon" onclick={() => app.undo()} disabled={!app.canUndo} title={i18n.t.app.undo} aria-label={t.undo}>
        <Undo2 size={17} />
      </button>
      <button class="ghost icon" onclick={() => app.redo()} disabled={!app.canRedo} title={i18n.t.app.redo} aria-label={t.redo}>
        <Redo2 size={17} />
      </button>
    </span>
    <button class:primary={app.dirty} onclick={save} title={i18n.t.app.saveTitle} data-action="save">
      <Save size={16} />
      {i18n.t.common.save}
    </button>
  {:else}
    <span class="readonly" title={i18n.t.app.readOnlyTitle}><Eye size={15} /> {t.readOnly}</span>
  {/if}

  <button onclick={() => ui.open("export")} title={i18n.t.app.exportTitle} data-action="export">
    <Download size={16} />
    {i18n.t.app.export}
  </button>

  <Menu items={menuItems} label={t.more}>
    {#snippet trigger()}<Ellipsis size={18} />{/snippet}
  </Menu>
</header>

<style>
  .topbar {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.45rem 0.75rem;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
    min-height: 3rem;
  }
  .home {
    color: var(--muted);
    padding-inline: 0.5rem;
    white-space: nowrap;
  }
  /* Online-Demo: Link zur Homepage, der wie der Knopf aussieht */
  a.home {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    padding-block: 0.38rem;
    border-radius: var(--r-md);
    line-height: 1.3;
    text-decoration: none;
  }
  a.home:hover {
    background: var(--hover);
  }
  .filename {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 4rem;
    flex-shrink: 1;
    padding-left: 0.5rem;
    border-left: 1px solid var(--border);
  }
  .count {
    color: var(--muted);
  }
  .dirty {
    color: var(--danger);
    margin-left: 0.3rem;
  }
  .search {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    margin-left: 0.75rem;
    width: 19rem;
    flex-shrink: 1;
    min-width: 2.4rem;
    color: var(--muted);
    background: var(--panel-2);
    overflow: hidden;
  }
  .search-text {
    flex: 1;
    text-align: left;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .spacer {
    flex: 1;
  }
  .edit-controls {
    display: inline-flex;
    gap: 0.1rem;
  }
  .readonly {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: var(--fs-sm);
    color: var(--muted);
    white-space: nowrap;
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.15rem 0.6rem;
  }
  button {
    white-space: nowrap;
  }
  @media (max-width: 1100px) {
    .search-text,
    .search kbd,
    .count {
      display: none;
    }
    .search {
      width: auto;
    }
  }
</style>
