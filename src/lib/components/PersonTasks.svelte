<script lang="ts">
  /** Forschungsaufgaben einer Person (Notizen „Aufgabe: …“). */
  import { addTask, removeTask, setTaskDone, tasksOf, type TaskInfo } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import Plus from "@lucide/svelte/icons/plus";
  import X from "@lucide/svelte/icons/x";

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
  {#if tasks.length}
    <ul class="tasks">
      {#each tasks as t (t.node)}
        <li class:done={t.done}>
          <label>
            <input type="checkbox" checked={t.done} disabled={!app.canEdit} onchange={(e) => done(t, e.currentTarget.checked)} />
            <span>{t.text}</span>
          </label>
          {#if app.canEdit}
            <button
              class="ghost icon danger quiet"
              title={i18n.t.personTasks.deleteTask}
              aria-label={i18n.t.personTasks.deleteTaskNamed(t.text)}
              onclick={() => remove(t)}
            >
              <X size={14} />
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if app.canEdit}
    <div class="new">
      <input
        type="text"
        placeholder={i18n.t.personTasks.newTaskPlaceholder}
        aria-label={i18n.t.personTasks.newTask}
        bind:value={text}
        onkeydown={(e) => e.key === "Enter" && add()}
      />
      <button class="icon" title={i18n.t.personTasks.addTask} aria-label={i18n.t.personTasks.addTask} onclick={add} disabled={!text.trim()}>
        <Plus size={16} />
      </button>
    </div>
  {/if}
{/if}

<style>
  /* wie die Abschnittsüberschriften im Detailpanel */
  h3 {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    margin: 1.25rem 0 0.5rem;
  }

  .tasks {
    list-style: none;
    margin: 0 0 0.5rem;
    padding: 0;
  }

  li {
    display: flex;
    align-items: flex-start;
    gap: 0.25rem;
  }

  li label {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 0.5rem;
    align-items: baseline;
    padding: 0.25rem 0;
    overflow-wrap: anywhere;
  }

  li.done label {
    color: var(--muted);
    text-decoration: line-through;
  }

  li button {
    min-width: 1.75rem;
    min-height: 1.75rem;
  }

  .quiet {
    color: var(--muted);
  }

  .quiet:hover:not(:disabled) {
    color: var(--danger-text);
  }

  .new {
    display: flex;
    gap: 0.5rem;
  }

  .new input {
    flex: 1;
    min-width: 0;
  }
</style>
