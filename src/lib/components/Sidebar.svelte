<script lang="ts">
  /**
   * Seitenleiste: Hauptbereiche (Stammbaum, Personen, Karte, Geschichten, Fotos, Familie) und darunter die
   * Werkzeuge. Lässt sich auf Symbole verkleinern; in schmalen Fenstern
   * geschieht das von selbst.
   */
  import type { Component } from "svelte";
  import Network from "@lucide/svelte/icons/network";
  import Users from "@lucide/svelte/icons/users";
  import MapIcon from "@lucide/svelte/icons/map";
  import HeartHandshake from "@lucide/svelte/icons/heart-handshake";
  import BookHeart from "@lucide/svelte/icons/book-heart";
  import Images from "@lucide/svelte/icons/images";
  import ClipboardCheck from "@lucide/svelte/icons/clipboard-check";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import Waypoints from "@lucide/svelte/icons/waypoints";
  import History from "@lucide/svelte/icons/history";
  import ChartColumn from "@lucide/svelte/icons/chart-column";
  import FileText from "@lucide/svelte/icons/file-text";
  import Settings from "@lucide/svelte/icons/settings";
  import Info from "@lucide/svelte/icons/info";
  import PanelLeftClose from "@lucide/svelte/icons/panel-left-close";
  import PanelLeftOpen from "@lucide/svelte/icons/panel-left-open";
  import { app, type ViewId } from "../state.svelte";
  import { analysis, issueKey } from "../analysis.svelte";
  import { i18n } from "../i18n.svelte";
  import { prefs } from "../prefs.svelte";
  import { ui } from "../ui.svelte";
  import Logo from "./ui/Logo.svelte";

  type Icon = Component<{ size?: number | string; strokeWidth?: number | string }>;

  const MAIN: { id: ViewId; icon: Icon }[] = [
    { id: "tree", icon: Network },
    { id: "list", icon: Users },
    { id: "map", icon: MapIcon },
    { id: "stories", icon: BookHeart },
    { id: "photos", icon: Images },
    { id: "family", icon: HeartHandshake },
  ];
  const TOOLS: { id: ViewId; icon: Icon }[] = [
    { id: "research", icon: ClipboardCheck },
    { id: "sources", icon: BookOpen },
    { id: "relation", icon: Waypoints },
    { id: "timeline", icon: History },
    { id: "stats", icon: ChartColumn },
  ];

  /** Ahnentafel und Fächer gehören zum Bereich „Stammbaum“. */
  const isActive = (id: ViewId) => app.view === id || (id === "tree" && (app.view === "pedigree" || app.view === "fan"));

  /** Offene Befunde: nicht als geprüft markierte Unstimmigkeiten und Strukturfehler. */
  const openIssues = $derived(
    analysis.issues.filter((i) => !analysis.checked.has(issueKey(i))).length + analysis.integrity.length,
  );

  // schmales Fenster: nur Symbole
  let narrow = $state(false);
  $effect(() => {
    const mq = window.matchMedia("(max-width: 1050px)");
    narrow = mq.matches;
    const on = (e: MediaQueryListEvent) => (narrow = e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  });
  const collapsed = $derived(narrow || prefs.value.sidebarCollapsed);

  function go(id: ViewId) {
    // „Stammbaum“ merkt sich die zuletzt gewählte Darstellung nicht eigens: Baum ist der Einstieg
    app.view = id;
  }
</script>

<div class="sidebar" class:collapsed>
  <div class="brand">
    <Logo size={26} />
    {#if !collapsed}<span class="word">Stemmly</span>{/if}
  </div>

  <nav class="main-nav" aria-label={i18n.t.nav.main}>
    {#each MAIN as item (item.id)}
      <button
        class="item"
        class:active={isActive(item.id)}
        aria-current={isActive(item.id) ? "page" : undefined}
        data-view={item.id}
        title={collapsed ? i18n.t.views[item.id] : undefined}
        onclick={() => go(item.id)}
      >
        <item.icon size={18} />
        <span class="label" class:sr-only={collapsed}>{i18n.t.views[item.id]}</span>
      </button>
    {/each}

    <div class="section" aria-hidden="true">{collapsed ? "" : i18n.t.nav.tools}</div>

    {#each TOOLS as item (item.id)}
      <button
        class="item"
        class:active={isActive(item.id)}
        aria-current={isActive(item.id) ? "page" : undefined}
        data-view={item.id}
        title={collapsed ? i18n.t.views[item.id] : undefined}
        onclick={() => go(item.id)}
      >
        <item.icon size={18} />
        <span class="label" class:sr-only={collapsed}>{i18n.t.views[item.id]}</span>
        {#if item.id === "research" && openIssues > 0}
          <span class="badge" title={i18n.t.nav.openIssues(openIssues)}>
            <span aria-hidden="true">{openIssues}</span>
            <span class="sr-only">, {i18n.t.nav.openIssues(openIssues)}</span>
          </span>
        {/if}
      </button>
    {/each}
    <button class="item" data-action="reports" title={collapsed ? i18n.t.nav.reports : i18n.t.app.reportsTitle} onclick={() => ui.open("reports")}>
      <FileText size={18} />
      <span class="label" class:sr-only={collapsed}>{i18n.t.nav.reports}</span>
    </button>
  </nav>

  <div class="bottom">
    <button class="item" data-action="settings" title={collapsed ? i18n.t.nav.settings : undefined} onclick={() => ui.open("settings")}>
      <Settings size={18} />
      <span class="label" class:sr-only={collapsed}>{i18n.t.nav.settings}</span>
    </button>
    <button class="item" data-action="about" title={collapsed ? i18n.t.nav.about : undefined} onclick={() => ui.open("about")}>
      <Info size={18} />
      <span class="label" class:sr-only={collapsed}>{i18n.t.nav.about}</span>
    </button>
    {#if !narrow}
      <button
        class="item toggle"
        title={collapsed ? i18n.t.nav.expand : undefined}
        aria-label={collapsed ? i18n.t.nav.expand : i18n.t.nav.collapse}
        onclick={() => prefs.set("sidebarCollapsed", !prefs.value.sidebarCollapsed)}
      >
        {#if collapsed}<PanelLeftOpen size={18} />{:else}<PanelLeftClose size={18} />{/if}
        <span class="label" class:sr-only={collapsed} aria-hidden="true">{i18n.t.nav.collapse}</span>
      </button>
    {/if}
  </div>
</div>

<style>
  .sidebar {
    width: 13.5rem;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border-right: 1px solid var(--border);
    padding: 0.75rem 0.6rem;
    gap: 0.5rem;
    overflow-y: auto;
  }
  .sidebar.collapsed {
    width: 3.6rem;
    padding-inline: 0.5rem;
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.2rem 0.45rem 0.6rem;
  }
  .collapsed .brand {
    justify-content: center;
    padding-inline: 0;
  }
  .word {
    font-weight: 700;
    font-size: 1.1rem;
    letter-spacing: -0.01em;
  }
  nav,
  .bottom {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
  nav {
    flex: 1;
  }
  .section {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    padding: 1rem 0.6rem 0.3rem;
    min-height: 1.2rem;
  }
  .collapsed .section {
    padding: 0.5rem 0 0;
    margin: 0.4rem 0.4rem 0.3rem;
    min-height: 0;
    border-top: 1px solid var(--border);
  }
  .item {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    width: 100%;
    border: none;
    background: none;
    text-align: left;
    padding: 0.48rem 0.6rem;
    border-radius: var(--r-md);
    color: var(--text);
    position: relative;
  }
  .collapsed .item {
    justify-content: center;
    padding-inline: 0;
  }
  .item :global(svg) {
    color: var(--muted);
  }
  .item:hover:not(:disabled) {
    background: var(--hover);
  }
  .item.active {
    background: var(--accent-soft);
    color: var(--accent-text);
    font-weight: 600;
  }
  .item.active:hover:not(:disabled) {
    background: var(--accent-soft);
  }
  .item.active :global(svg) {
    color: var(--accent-text);
  }
  .label {
    flex: 1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .badge {
    font-size: var(--fs-xs);
    font-weight: 600;
    background: var(--warn-soft);
    color: var(--warn-text);
    border: 1px solid var(--warn-border);
    border-radius: 999px;
    padding: 0 0.4rem;
    line-height: 1.35;
  }
  .collapsed .badge {
    position: absolute;
    top: 0.1rem;
    right: 0.1rem;
    font-size: 0.65rem;
    padding: 0 0.25rem;
  }
  .bottom {
    border-top: 1px solid var(--border);
    padding-top: 0.5rem;
  }
  .toggle {
    color: var(--muted);
  }
</style>
