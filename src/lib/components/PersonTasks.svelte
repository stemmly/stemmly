<script lang="ts">
  /** Forschungsaufgaben einer Person (Notizen „Aufgabe: …“). */
  import { addTask, removeTask, setTaskDone, tasksOf, type TaskInfo } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";

  let { xref }: { xref: string } = $props();

  let text = $state("");
  // `app.model` als Abhängigkeit: Commits ändern den Baum in-place
  const tasks = $derived(app.model?.individual(xref) ? tasksOf(app.model.individual(xref)!) : []);

  function add() {
    if (!text.trim()) return;
    const t = text;
    app.commit((m) => {
      addTask(m.individual(xref)!, t);
    });
    text = "";
  }
  const done = (t: TaskInfo, v: boolean) => app.commit(() => setTaskDone(t, v));
  const remove = (t: TaskInfo) => app.commit(() => removeTask(t));
</script>

{#if tasks.length || app.canEdit}
  <h3>{i18n.t.personTasks.title}</h3>
  <ul class="tasks">
    {#each tasks as t (t.node)}
      <li class:done={t.done}>
        <label>
          <input type="checkbox" checked={t.done} disabled={!app.canEdit} onchange={(e) => done(t, e.currentTarget.checked)} />
          {t.text}
        </label>
        {#if app.canEdit}<button class="x" title={i18n.t.personTasks.deleteTask} onclick={() => remove(t)}>×</button>{/if}
      </li>
    {/each}
  </ul>
  {#if app.canEdit}
    <div class="new">
      <input type="text" placeholder={i18n.t.personTasks.newTaskPlaceholder} bind:value={text} onkeydown={(e) => e.key === "Enter" && add()} />
      <button onclick={add} disabled={!text.trim()}>+</button>
    </div>
  {/if}
{/if}

<style>
  /* wie die Überschriften im Detailpanel */
  h3 {
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
    margin: 1.2rem 0 0.4rem;
    display: inline-block;
  }
  .tasks {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: flex-start;
    gap: 0.3rem;
    font-size: 0.9rem;
    padding: 0.1rem 0;
  }
  li label {
    flex: 1;
    display: flex;
    gap: 0.4rem;
    align-items: flex-start;
  }
  li.done label {
    color: var(--muted);
    text-decoration: line-through;
  }
  .x {
    border: none;
    background: none;
    color: var(--muted);
    cursor: pointer;
  }
  .new {
    display: flex;
    gap: 0.3rem;
    margin-top: 0.3rem;
  }
  .new input {
    flex: 1;
    min-width: 0;
    font-size: 0.85rem;
  }
</style>
