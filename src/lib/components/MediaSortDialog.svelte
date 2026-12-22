<script lang="ts">
  /**
   * „Medien sortieren…“ (Plan 21B): Vorschau alt → neu in drei Gruppen, je
   * Zeile abwählbar und änderbar; danach verschieben und speichern. Dazu
   * „Letzte Sortierung rückgängig machen“. Nur Desktop, nur gespeichert.
   */
  import { childValue, checkMediaPath, diskKey, mediaFileName, nameOf, planMediaOrder, type MediaMove, type MediaOrderRow } from "@stemmly/gedcom-core";
  import FolderCheck from "@lucide/svelte/icons/folder-check";
  import FolderCog from "@lucide/svelte/icons/folder-cog";
  import FolderTree from "@lucide/svelte/icons/folder-tree";
  import { onMount } from "svelte";
  import { app } from "../state.svelte";
  import { save } from "../actions.svelte";
  import { i18n } from "../i18n.svelte";
  import { mediaRulesActive, moveMedia, readFolder, undoableMoves, type FolderState } from "../media-order.svelte";
  import { ask, message } from "../platform";
  import { errorText } from "../platform/desktop";
  import { treeSettings } from "../settings.svelte";
  import { ui } from "../ui.svelte";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import MediaThumb from "./MediaThumb.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.mediaSort);

  type Tab = MediaOrderRow["state"];
  const TABS: Tab[] = ["move", "unclear", "ok"];
  const PAGE = 100;

  let folder = $state.raw<FolderState | null>(null);
  let rows = $state.raw<MediaOrderRow[]>([]);
  let error = $state<string | null>(null);
  let tab = $state<Tab>("move");
  let limit = $state(PAGE);
  /** Ziel je Datei, ohne „medien/“. */
  let targets = $state<Record<string, string>>({});
  let chosen = $state<Record<string, boolean>>({});
  let progress = $state<{ done: number; total: number } | null>(null);

  const active = $derived(mediaRulesActive());
  const busy = $derived(progress !== null);

  async function load() {
    error = null;
    try {
      const f = await readFolder();
      if (!app.model) return;
      const plan = active ? planMediaOrder(app.model, treeSettings.data.media, { files: f.files, present: f.present, maxName: f.maxName }) : [];
      targets = Object.fromEntries(plan.map((r) => [r.key, (r.target ?? "").slice("medien/".length)]));
      chosen = Object.fromEntries(plan.filter((r) => r.state === "move").map((r) => [r.key, true]));
      rows = plan;
      folder = f;
      tab = plan.some((r) => r.state === "move") ? "move" : plan.some((r) => r.state === "unclear") ? "unclear" : "ok";
    } catch (e) {
      error = errorText(e);
    }
  }
  onMount(load);

  const groups = $derived({ move: rows.filter((r) => r.state === "move"), unclear: rows.filter((r) => r.state === "unclear"), ok: rows.filter((r) => r.state === "ok") });
  const shown = $derived(groups[tab]);
  const selected = $derived(rows.filter((r) => chosen[r.key]));
  const pathOf = (key: string) => `medien/${(targets[key] ?? "").trim()}`;

  /** Fehler je ausgewählter Zeile. */
  const problems = $derived.by(() => {
    const p = i18n.t.mediaPlace.problems;
    const out = new Map<string, string>();
    const occupied = new Set(folder?.files.map(diskKey) ?? []);
    const taken = new Set<string>();
    for (const r of selected) {
      const path = pathOf(r.key);
      const bad = checkMediaPath(path, r.url);
      const disk = diskKey(path);
      if (bad) out.set(r.key, p[bad]);
      else if (occupied.has(disk)) out.set(r.key, p.taken);
      else if (taken.has(disk)) out.set(r.key, p.twice);
      taken.add(disk);
    }
    return out;
  });

  const undoable = $derived(folder ? undoableMoves(folder) : null);

  function people(r: MediaOrderRow): string {
    const names = r.records.map((x) => {
      const p = app.model?.individual(x);
      if (p) return nameOf(p).full;
      const f = app.model?.family(x);
      if (f) return ["HUSB", "WIFE"].map((tag) => app.model?.individual(childValue(f, tag))).filter((q) => !!q).map((q) => nameOf(q).full).join(" & ");
      const s = app.model?.sources.get(x);
      return s ? (childValue(s, "TITL") ?? x) : x;
    });
    return t.people(names.slice(0, 2).join(", "), names.length - 2);
  }

  function selectAll(on: boolean) {
    const next = { ...chosen };
    for (const r of shown) next[r.key] = on && !!targets[r.key]?.trim();
    chosen = next;
  }

  async function run(moves: MediaMove[], undo: boolean) {
    progress = { done: 0, total: moves.length };
    error = null;
    try {
      const left = await moveMedia(moves, undo, (done) => (progress = { done, total: moves.length }));
      app.notice = undo ? t.undone(moves.length) : t.done(moves.length);
      onclose();
      if (left.length > 0) await message(t.left(left.length, left.slice(0, 10).join("\n")));
    } catch (e) {
      error = t.failed(errorText(e));
    } finally {
      progress = null;
    }
  }

  async function undoLast() {
    if (!undoable) return;
    if (undoable.moves.length === 0) return message(t.undoNothing);
    const when = new Intl.DateTimeFormat(i18n.intl, { dateStyle: "medium", timeStyle: "short" }).format(new Date(undoable.time));
    if (await ask(t.undoAsk(undoable.moves.length, when, undoable.skipped))) await run(undoable.moves, true);
  }

  function tabKey(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length];
    show(next);
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  }
  function show(next: Tab) {
    tab = next;
    limit = PAGE;
  }
</script>

<Dialog title={t.title} onclose={() => !busy && onclose()} size="xl" dismissable={!busy}>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if !folder}
    {#if !error}<p class="muted">{t.checking}</p>{/if}
  {:else if !active}
    <EmptyState icon={FolderCog} title={t.needsRules}>
      <button class="primary" onclick={() => ui.open("mediaRules")} data-action="media-rules">{i18n.t.mediaRules.open}</button>
    </EmptyState>
  {:else if app.dirty}
    <EmptyState icon={FolderTree} title={t.needsSaved}>
      <button
        class="primary"
        data-action="media-sort-save"
        onclick={async () => {
          await save();
          await load();
        }}>{t.save}</button
      >
    </EmptyState>
  {:else if rows.length === 0}
    <EmptyState icon={FolderTree} title={t.empty} />
  {:else}
    <p class="muted">{t.intro}</p>
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="tabs" role="tablist" aria-label={t.tabsLabel} onkeydown={tabKey}>
      {#each TABS as id (id)}
        <button role="tab" data-tab={id} aria-selected={tab === id} tabindex={tab === id ? 0 : -1} class:active={tab === id} onclick={() => show(id)}>
          {t.tabs[id]} <span class="count">{groups[id].length}</span>
        </button>
      {/each}
    </div>
    {#if shown.length === 0}
      <EmptyState icon={FolderCheck} title={t.none[tab]} compact positive={tab !== "ok"} />
    {:else}
      <div class="line">
        <span class="muted small">{t.hints[tab]}</span>
        {#if tab !== "ok"}
          <span class="sel">
            <button class="link" onclick={() => selectAll(true)} disabled={busy}>{t.selectAll}</button>
            <button class="link" onclick={() => selectAll(false)} disabled={busy}>{t.selectNone}</button>
          </span>
        {/if}
      </div>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <ul class="rows" data-rows={tab} tabindex={tab === "ok" ? 0 : undefined} aria-label={t.tabs[tab]}>
        {#each shown.slice(0, limit) as r (r.key)}
          {@const name = mediaFileName(r.url)}
          {@const problem = problems.get(r.key)}
          <li data-row={r.key} class:off={tab !== "ok" && !chosen[r.key]}>
            {#if tab !== "ok"}
              <input type="checkbox" bind:checked={chosen[r.key]} disabled={busy} aria-label={t.selectRow(name)} />
            {/if}
            <MediaThumb url={r.url} size="2.5rem" />
            <div class="paths">
              <span class="old">{r.key.replace(/^medien\//, "")}</span>
              {#if tab !== "ok"}
                <span class="new">
                  <span aria-hidden="true">→</span>
                  <input
                    type="text"
                    bind:value={targets[r.key]}
                    oninput={(e) => (chosen[r.key] = !!e.currentTarget.value.trim())}
                    disabled={busy}
                    aria-label={t.target(name)}
                    aria-invalid={!!problem}
                    spellcheck="false"
                    autocomplete="off"
                  />
                </span>
              {/if}
              <span class="muted small">{people(r)}{#if r.reason}{" · "}<span class="reason">{t.reasons[r.reason]}</span>{/if}</span>
              {#if problem}<span class="error small" role="alert">{problem}</span>{/if}
            </div>
          </li>
        {/each}
        {#if shown.length > limit}
          <li class="more"><button onclick={() => (limit += PAGE * 3)}>{t.more(shown.length - limit)}</button></li>
        {/if}
      </ul>
    {/if}
    {#if selected.length > 0}
      <section class="before" aria-label={t.beforeTitle}>
        <strong>{t.beforeTitle}</strong>
        <ul>
          <li>{t.backup}</li>
          <li>{t.undoHistory}</li>
          <li>{t.foreign}</li>
          {#if folder.trees.length > 0}<li data-other-trees>{t.otherTrees(folder.trees.length, folder.trees.slice(0, 3).join(", "))}</li>{/if}
        </ul>
      </section>
    {/if}
  {/if}

  {#snippet footer()}
    {#if undoable && !app.dirty}
      <button class="ghost" onclick={undoLast} disabled={busy} data-action="media-sort-undo">{t.undo}</button>
    {/if}
    <span class="spacer" role="status">
      {#if progress}{t.working(progress.done, progress.total)}{:else if problems.size > 0}<span class="error">{t.invalid(problems.size)}</span>{/if}
    </span>
    <button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>
    {#if folder && active && !app.dirty && rows.length > 0}
      <button
        class="primary"
        disabled={busy || selected.length === 0 || problems.size > 0}
        onclick={() => run(selected.map((r) => ({ from: r.key, to: pathOf(r.key) })), false)}
        data-action="media-sort-apply">{t.apply(selected.length)}</button
      >
    {/if}
  {/snippet}
</Dialog>

<style>
  p {
    margin: 0;
  }
  .small {
    font-size: var(--fs-sm);
  }
  .error {
    color: var(--danger);
    overflow-wrap: anywhere;
  }
  .tabs {
    display: flex;
    gap: 0.25rem;
    border-bottom: 1px solid var(--border);
  }
  .tabs button {
    border: none;
    background: none;
    border-radius: 0;
    border-bottom: 2px solid transparent;
  }
  .tabs button.active {
    border-bottom-color: var(--accent);
    color: var(--accent-text);
    font-weight: 600;
  }
  .count {
    color: var(--muted);
    font-weight: 400;
  }
  .line {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 1rem;
  }
  .sel {
    display: flex;
    gap: 0.75rem;
    white-space: nowrap;
  }
  .rows {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    max-height: 46vh;
    min-height: 8rem;
    overflow-y: auto;
  }
  .rows li {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    padding: 0.5rem 0.75rem;
    border-top: 1px solid var(--border);
  }
  .rows li:first-child {
    border-top: none;
  }
  .rows li > input {
    margin-top: 0.75rem;
  }
  .paths {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
  }
  .old {
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .new {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .new input {
    flex: 1;
    min-width: 0;
    font-size: var(--fs-sm);
  }
  .off .new {
    opacity: 0.6;
  }
  .reason {
    color: var(--text);
  }
  .more {
    justify-content: center;
  }
  .before {
    font-size: var(--fs-sm);
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.6rem 0.9rem;
  }
  .before ul {
    margin: 0.3rem 0 0;
    padding-left: 1.1rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
</style>
