<script lang="ts">
  /** Umschalter der Baum-Darstellungen: Stammbaum, Ahnentafel, Fächer. */
  import { app, type ViewId } from "../state.svelte";
  import { i18n } from "../i18n.svelte";

  const KINDS: ViewId[] = ["tree", "pedigree", "fan"];
</script>

<span class="chart-switch" role="group" aria-label={i18n.t.nav.chartKind}>
  {#each KINDS as id (id)}
    <button class:active={app.view === id} aria-pressed={app.view === id} data-view={id} onclick={() => (app.view = id)}>
      {i18n.t.views[id]}
    </button>
  {/each}
</span>

<style>
  .chart-switch {
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    overflow: hidden;
    background: var(--panel);
  }
  .chart-switch button {
    border: none;
    border-radius: 0;
    padding: 0.25rem 0.7rem;
    background: none;
  }
  .chart-switch button + button {
    border-left: 1px solid var(--border);
  }
  .chart-switch button:hover:not(.active) {
    background: var(--hover);
  }
  .chart-switch button.active {
    background: var(--accent);
    color: var(--on-accent);
  }
</style>
