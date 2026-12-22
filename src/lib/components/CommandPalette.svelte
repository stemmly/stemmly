<script lang="ts">
  /**
   * Befehlspalette (Strg+K): findet Personen und Befehle in einem Feld.
   * Bedienung mit Pfeiltasten und Eingabetaste.
   */
  import { onMount, tick, type Component } from "svelte";
  import Search from "@lucide/svelte/icons/search";
  import User from "@lucide/svelte/icons/user";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Save from "@lucide/svelte/icons/save";
  import Undo2 from "@lucide/svelte/icons/undo-2";
  import Redo2 from "@lucide/svelte/icons/redo-2";
  import Download from "@lucide/svelte/icons/download";
  import FileText from "@lucide/svelte/icons/file-text";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import CalendarDays from "@lucide/svelte/icons/calendar-days";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import Clock from "@lucide/svelte/icons/clock";
  import ArchiveRestore from "@lucide/svelte/icons/archive-restore";
  import Settings from "@lucide/svelte/icons/settings";
  import Info from "@lucide/svelte/icons/info";
  import Moon from "@lucide/svelte/icons/moon";
  import Sun from "@lucide/svelte/icons/sun";
  import Languages from "@lucide/svelte/icons/languages";
  import House from "@lucide/svelte/icons/house";
  import FolderCog from "@lucide/svelte/icons/folder-cog";
  import FolderTree from "@lucide/svelte/icons/folder-tree";
  import Replace from "@lucide/svelte/icons/replace";
  import LocateFixed from "@lucide/svelte/icons/locate-fixed";
  import Send from "@lucide/svelte/icons/send";
  import FolderOutput from "@lucide/svelte/icons/folder-output";
  import PenLine from "@lucide/svelte/icons/pen-line";
  import { app, type ViewId } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { prefs } from "../prefs.svelte";
  import { ui } from "../ui.svelte";
  import { IS_DEMO, IS_DESKTOP } from "../platform";
  import { normalize } from "../util";
  import { buildPersonIndex, searchPersons, type PersonHit } from "../person-search";
  import { closeTree, save, toggleLanguage, toggleTheme } from "../actions.svelte";
  import { isTopDialog, popDialog, pushDialog } from "./ui/dialog-stack";

  type Icon = Component<{ size?: number | string }>;
  interface Command {
    id: string;
    label: string;
    icon: Icon;
    run: () => void;
    hint?: string;
  }
  type Row = { kind: "person"; hit: PersonHit } | { kind: "command"; command: Command };

  const t = $derived(i18n.t.palette);
  const mod = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : i18n.locale === "de" ? "Strg" : "Ctrl";

  let query = $state("");
  let highlighted = $state(0);
  let input: HTMLInputElement;
  let listEl = $state<HTMLDivElement>();

  const VIEWS: ViewId[] = ["tree", "list", "pedigree", "fan", "map", "stories", "photos", "family", "research", "sources", "relation", "timeline", "stats"];

  const commands = $derived.by(() => {
    const list: Command[] = [];
    const tree = !!app.model;
    if (tree) {
      for (const id of VIEWS) {
        list.push({ id: `view-${id}`, label: t.goTo(i18n.t.views[id]), icon: ArrowRight, run: () => (app.view = id) });
      }
      const home = app.homeXref();
      if (home) {
        list.push({
          id: "home-person",
          label: t.showHome,
          icon: LocateFixed,
          run: () => {
            app.focusXref = home;
            app.view = "tree";
          },
        });
      }
      if (app.canEdit) {
        list.push({ id: "save", label: t.save, icon: Save, run: () => void save(), hint: `${mod}+S` });
        if (app.canUndo) list.push({ id: "undo", label: t.undo, icon: Undo2, run: () => app.undo(), hint: `${mod}+Z` });
        if (app.canRedo) list.push({ id: "redo", label: t.redo, icon: Redo2, run: () => app.redo(), hint: `${mod}+Y` });
      }
      const storyFor = app.detailXref ?? app.focusXref;
      if (app.canEdit && storyFor) {
        // erst nach dem Schließen der Palette öffnen, damit der Fokus im Dialog bleibt
        list.push({ id: "story-new", label: i18n.t.storyDialog.writeCommand, icon: PenLine, run: () => void tick().then(() => ui.openStory(storyFor, null)) });
      }
      list.push({ id: "exchange-send", label: t.exchangeSend, icon: Send, run: () => ui.open("exchangeSend") });
      list.push({ id: "excerpt", label: i18n.t.excerptDialog.open, icon: FolderOutput, run: () => ui.openExcerpt() });
      list.push({ id: "replace", label: i18n.t.replaceDialog.open, icon: Replace, run: () => ui.open("replace"), hint: `${mod}+H` });
      list.push({ id: "reports", label: t.reports, icon: FileText, run: () => ui.open("reports") });
      list.push({ id: "chronicle", label: i18n.t.chronicleDialog.open, icon: BookOpen, run: () => ui.open("chronicle") });
      list.push({ id: "calendar", label: i18n.t.calendarDialog.open, icon: CalendarDays, run: () => ui.open("calendar") });
      if (prefs.value.aiEnabled && (app.detailXref ?? app.focusXref)) {
        list.push({ id: "ai", label: i18n.t.aiDialog.open, icon: Sparkles, run: () => ui.open("ai") });
      }
      list.push({ id: "export", label: t.export, icon: Download, run: () => ui.open("export") });
      if (app.treeId) list.push({ id: "versions", label: t.versions, icon: Clock, run: () => ui.open("versions") });
      if (IS_DESKTOP && app.localPath && app.canEdit) {
        list.push({ id: "media-sort", label: i18n.t.mediaSort.open, icon: FolderTree, run: () => ui.open("mediaSort") });
        list.push({ id: "media-rules", label: i18n.t.mediaRules.open, icon: FolderCog, run: () => ui.open("mediaRules") });
      }
      if (IS_DESKTOP && app.localPath) list.push({ id: "backups", label: i18n.t.backupsDialog.open, icon: ArchiveRestore, run: () => ui.open("backups") });
    }
    list.push({ id: "settings", label: t.settings, icon: Settings, run: () => ui.open("settings") });
    list.push({ id: "theme", label: prefs.dark ? t.themeLight : t.themeDark, icon: prefs.dark ? Sun : Moon, run: toggleTheme });
    list.push({ id: "language", label: t.switchLanguage, icon: Languages, run: toggleLanguage });
    list.push({ id: "about", label: t.about, icon: Info, run: () => ui.open("about") });
    if (tree && !IS_DEMO) list.push({ id: "close", label: IS_DESKTOP ? t.closeFile : t.closeTree, icon: House, run: () => void closeTree() });
    return list;
  });

  const index = $derived(buildPersonIndex(app.model));
  const persons = $derived(searchPersons(index, query, 8));
  const matchingCommands = $derived.by(() => {
    const terms = normalize(query.trim()).split(/\s+/).filter(Boolean);
    return commands.filter((c) => {
      const norm = normalize(c.label);
      return terms.every((term) => norm.includes(term));
    });
  });
  const rows: Row[] = $derived([
    ...persons.map((hit): Row => ({ kind: "person", hit })),
    ...matchingCommands.map((command): Row => ({ kind: "command", command })),
  ]);

  function close() {
    ui.palette = false;
  }

  function run(row: Row) {
    close();
    if (row.kind === "person") app.show(row.hit.xref);
    else row.command.run();
  }

  async function move(delta: number) {
    if (rows.length === 0) return;
    highlighted = (highlighted + delta + rows.length) % rows.length;
    await tick();
    listEl?.querySelector(".hl")?.scrollIntoView({ block: "nearest" });
  }

  onMount(() => {
    const id = pushDialog();
    const before = document.activeElement as HTMLElement | null;
    input.focus();
    const onKey = (e: KeyboardEvent) => {
      if (!isTopDialog(id)) return;
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        void move(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        void move(-1);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const row = rows[highlighted];
        if (row) run(row);
      } else if (e.key === "Tab") {
        e.preventDefault(); // Fokus bleibt im Suchfeld
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      popDialog(id);
      // Fokus nur zurückgeben, wenn kein Dialog geöffnet wurde
      if (!ui.dialog) before?.focus?.();
    };
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="backdrop" role="presentation" onmousedown={(e) => e.target === e.currentTarget && close()}>
  <div class="palette" role="dialog" aria-modal="true" aria-label={t.title}>
    <div class="field">
      <Search size={18} />
      <input
        bind:this={input}
        type="text"
        role="combobox"
        aria-expanded="true"
        aria-controls="palette-list"
        aria-activedescendant={rows.length ? `palette-row-${highlighted}` : undefined}
        aria-label={t.placeholder}
        placeholder={t.placeholder}
        autocomplete="off"
        spellcheck="false"
        bind:value={query}
        oninput={() => (highlighted = 0)}
      />
    </div>

    <div class="list" id="palette-list" role="listbox" bind:this={listEl}>
      {#each rows as row, i (row.kind === "person" ? row.hit.xref : row.command.id)}
        {#if i === 0 && row.kind === "person"}<div class="group">{t.persons}</div>{/if}
        {#if row.kind === "command" && (i === 0 || rows[i - 1].kind === "person")}<div class="group">{t.commands}</div>{/if}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <div
          id="palette-row-{i}"
          class="row"
          class:hl={i === highlighted}
          role="option"
          tabindex="-1"
          aria-selected={i === highlighted}
          onmousemove={() => (highlighted = i)}
          onclick={() => run(row)}
        >
          {#if row.kind === "person"}
            <span class="ico"><User size={16} /></span>
            <span class="text">
              {row.hit.name}
              {#if row.hit.via}<span class="via">{t.alsoKnownAs(row.hit.via)}</span>{/if}
            </span>
            {#if row.hit.years}<span class="years">{row.hit.years}</span>{/if}
          {:else}
            <span class="ico"><row.command.icon size={16} /></span>
            <span class="text">{row.command.label}</span>
            {#if row.command.hint}<kbd>{row.command.hint}</kbd>{/if}
          {/if}
        </div>
      {:else}
        <p class="none">{t.noResults}</p>
      {/each}
    </div>

    <footer>
      <span><kbd>↑</kbd> <kbd>↓</kbd> {t.hintNavigate}</span>
      <span><kbd>↵</kbd> {t.hintOpen}</span>
      <span><kbd>Esc</kbd> {t.hintClose}</span>
    </footer>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: var(--overlay);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding: 12vh 1.5rem 1.5rem;
    z-index: 300;
  }
  .palette {
    width: 100%;
    max-width: 36rem;
    max-height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-2);
    overflow: hidden;
  }
  .field {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.2rem 1rem;
    border-bottom: 1px solid var(--border);
    color: var(--muted);
  }
  .field input {
    flex: 1;
    border: none;
    background: none;
    padding: 0.8rem 0;
    font-size: var(--fs-lg);
  }
  .field input:focus {
    box-shadow: none;
    border: none;
  }
  .list {
    overflow-y: auto;
    padding: 0.35rem;
    min-height: 4rem;
  }
  .group {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    padding: 0.5rem 0.65rem 0.25rem;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    padding: 0.45rem 0.65rem;
    border-radius: var(--r-md);
    cursor: pointer;
  }
  .row.hl {
    background: var(--accent-soft);
  }
  .ico {
    display: inline-flex;
    color: var(--muted);
  }
  .text {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .via,
  .years {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .via {
    margin-left: 0.4rem;
  }
  .none {
    margin: 0;
    padding: 1.2rem;
    text-align: center;
    color: var(--muted);
  }
  footer {
    display: flex;
    gap: 1.2rem;
    padding: 0.5rem 1rem;
    border-top: 1px solid var(--border);
    background: var(--panel-2);
    color: var(--muted);
    font-size: var(--fs-xs);
  }
</style>
