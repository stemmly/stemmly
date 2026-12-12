<script lang="ts">
  /**
   * Auswahl eines gespeicherten Personenfilters mit Knopf „Filter…“ zum
   * Anlegen/Bearbeiten. `value` = Filter-Id (null = alle Personen).
   */
  import { filters } from "../filters.svelte";
  import FilterDialog from "./FilterDialog.svelte";

  let {
    value = $bindable(null),
    allLabel = "Alle Personen",
    editable = true,
  }: { value?: string | null; allLabel?: string; editable?: boolean } = $props();

  let editing = $state<string | null | undefined>(undefined);
</script>

<span class="filter-select">
  <select
    value={value ?? ""}
    title="Gespeicherter Personenfilter"
    onchange={(e) => (value = e.currentTarget.value || null)}
  >
    <option value="">{allLabel}</option>
    {#each filters.saved as f (f.id)}<option value={f.id}>Filter: {f.name}</option>{/each}
  </select>
  {#if editable}
    <button title="Filter anlegen oder bearbeiten" onclick={() => (editing = value)}>Filter…</button>
  {/if}
</span>

{#if editing !== undefined}
  <FilterDialog
    filterId={editing}
    onClose={(applied) => {
      if (applied !== undefined) value = applied;
      editing = undefined;
    }}
  />
{/if}

<style>
  .filter-select {
    display: inline-flex;
    gap: 0.35rem;
    align-items: center;
  }
  select {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    padding: 0.3rem;
  }
</style>
