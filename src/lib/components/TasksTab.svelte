<script lang="ts">
  /** Reiter „Aufgaben“ in „Prüfen“: alle Forschungsaufgaben des Baums. */
  import { allTasks, lifespanOf, nameOf, setTaskDone, type TaskInfo } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { normalize } from "../util";

  let { filter = "" }: { filter?: string } = $props();
  let showDone = $state(false);

  const all = $derived(app.model ? allTasks(app.model) : []);
  const rows = $derived.by(() => {
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    return all
      .filter((t) => showDone || !t.done)
      .filter((t) => terms.every((w) => normalize(`${nameOf(t.owner).full} ${t.text}`).includes(w)));
  });
  const open = $derived(all.filter((t) => !t.done).length);
  const done = (t: TaskInfo, v: boolean) => app.commit(() => setTaskDone(t, v));
</script>

<div class="opts">
  <span class="muted">{open} offen · {all.length - open} erledigt</span>
  <label><input type="checkbox" bind:checked={showDone} /> erledigte anzeigen</label>
</div>
<p class="hint muted">
  Aufgaben legt man im Detailpanel einer Person an. Sie werden als GEDCOM-Notiz „Aufgabe: …“ bzw. „Erledigt: …“
  gespeichert und bleiben so auch in anderen Programmen lesbar.
</p>
<div class="table-wrap">
  {#if rows.length === 0}
    <p class="empty muted">Keine {showDone ? "" : "offenen "}Aufgaben.</p>
  {:else}
    <table>
      <tbody>
        {#each rows as t (t.node)}
          <tr class:done={t.done}>
            <td class="chk">
              <input type="checkbox" checked={t.done} disabled={!app.canEdit} title="erledigt" onchange={(e) => done(t, e.currentTarget.checked)} />
            </td>
            <td class="who" onclick={() => app.show(t.owner.xref!)}>
              {nameOf(t.owner).full}<span class="years">{lifespanOf(t.owner)}</span>
            </td>
            <td onclick={() => app.show(t.owner.xref!)}>{t.text}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .opts {
    display: flex;
    gap: 1rem;
    align-items: center;
    font-size: 0.88rem;
  }
  .hint {
    margin: 0;
    font-size: 0.85rem;
    max-width: 60rem;
  }
  .table-wrap {
    flex: 1;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.92rem;
  }
  td {
    padding: 0.4rem 0.75rem;
    border-bottom: 1px solid var(--neutral);
    vertical-align: top;
    cursor: pointer;
  }
  tr:hover {
    background: var(--accent-soft);
  }
  tr.done td {
    color: var(--muted);
    text-decoration: line-through;
  }
  .chk {
    width: 1%;
  }
  .who {
    white-space: nowrap;
    font-weight: 600;
  }
  .years {
    font-weight: 400;
    color: var(--muted);
    margin-left: 0.4rem;
    font-size: 0.85em;
  }
  .empty {
    padding: 1rem;
    margin: 0;
  }
  .muted {
    color: var(--muted);
  }
</style>
