<script lang="ts">
  /** Reiter „Aufgaben“ in „Prüfen“: alle Forschungsaufgaben des Baums. */
  import { allTasks, lifespanOf, nameOf, setTaskDone, type TaskInfo } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import ListTodo from "@lucide/svelte/icons/list-todo";
  import SearchX from "@lucide/svelte/icons/search-x";

  let { filter = "", onClearFilter }: { filter?: string; onClearFilter?: () => void } = $props();
  let showDone = $state(false);

  const all = $derived(app.model ? allTasks(app.model) : []);
  const visible = $derived(all.filter((t) => showDone || !t.done));
  const rows = $derived.by(() => {
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    return visible.filter((t) => terms.every((w) => normalize(`${nameOf(t.owner).full} ${t.text}`).includes(w)));
  });
  const open = $derived(all.filter((t) => !t.done).length);
  const done = (t: TaskInfo, v: boolean) => app.commit(() => setTaskDone(t, v));
</script>

<p class="intro">{i18n.t.tasksTab.hint}</p>
<div class="opts">
  <span class="muted">{i18n.t.tasksTab.summary(open, all.length - open)}</span>
  <label class="check"><input type="checkbox" bind:checked={showDone} /> {i18n.t.tasksTab.showDone}</label>
</div>
<div class="table-wrap">
  {#if rows.length === 0}
    {#if visible.length > 0}
      <EmptyState icon={SearchX} title={i18n.t.researchView.noMatches} text={i18n.t.researchView.noMatchesText}>
        {#if onClearFilter}<button onclick={onClearFilter}>{i18n.t.researchView.clearFilter}</button>{/if}
      </EmptyState>
    {:else}
      <EmptyState icon={ListTodo} title={i18n.t.tasksTab.emptyTitle(showDone)} text={i18n.t.tasksTab.emptyText} />
    {/if}
  {:else}
    <table>
      <tbody>
        {#each rows as t (t.node)}
          <tr class:done={t.done}>
            <td class="chk">
              <input
                type="checkbox"
                checked={t.done}
                disabled={!app.canEdit}
                title={i18n.t.tasksTab.doneLabel(t.text)}
                aria-label={i18n.t.tasksTab.doneLabel(t.text)}
                onchange={(e) => done(t, e.currentTarget.checked)}
              />
            </td>
            <td class="who" onclick={() => app.show(t.owner.xref!)}>
              <button
                class="person"
                onclick={(e) => {
                  e.stopPropagation();
                  app.show(t.owner.xref!);
                }}>{nameOf(t.owner).full}</button
              ><span class="years">{lifespanOf(t.owner)}</span>
            </td>
            <td class="text" onclick={() => app.show(t.owner.xref!)}>{t.text}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .intro {
    margin: 0;
    max-width: 52rem;
    color: var(--muted);
  }
  .opts {
    display: flex;
    gap: 1rem;
    align-items: center;
    flex-wrap: wrap;
    font-size: var(--fs-sm);
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .table-wrap {
    container-type: inline-size;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  td {
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
  }
  td.who,
  td.text {
    cursor: pointer;
  }
  tr:hover {
    background: var(--hover);
  }
  tr.done .text,
  tr.done .person {
    color: var(--muted);
    text-decoration: line-through;
  }
  .chk {
    width: 1%;
    padding-right: 0;
  }
  .chk input {
    display: block;
    width: 1rem;
    height: 1rem;
    margin: 0;
  }
  .who {
    white-space: nowrap;
    font-weight: 600;
  }
  /* Personenname als Knopf: sieht aus wie Text, ist aber per Tastatur erreichbar */
  .person {
    border: none;
    background: none;
    padding: 0;
    font-weight: 600;
    text-align: left;
    color: var(--text);
  }
  .person:hover:not(:disabled) {
    background: none;
    color: var(--accent-text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  @container (max-width: 44rem) {
    .who {
      white-space: normal;
    }
  }
  .years {
    font-weight: 400;
    color: var(--muted);
    margin-left: 0.4rem;
    font-size: var(--fs-sm);
  }
</style>
