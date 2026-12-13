<script lang="ts">
  /**
   * Auswahl eines gespeicherten Personenfilters mit Knopf „Filter…“ zum
   * Anlegen/Bearbeiten. `value` = Filter-Id (null = alle Personen).
   */
  import { filters } from "../filters.svelte";
  import FilterDialog from "./FilterDialog.svelte";
  import { i18n } from "../i18n.svelte";
  import Funnel from "@lucide/svelte/icons/funnel";

  let {
    value = $bindable(null),
    allLabel = i18n.t.filterSelect.allPersons,
    editable = true,
  }: { value?: string | null; allLabel?: string; editable?: boolean } = $props();

  let editing = $state<string | null | undefined>(undefined);
</script>

<span class="filter-select">
  <select
    value={value ?? ""}
    title={i18n.t.filterSelect.title}
    aria-label={i18n.t.filterSelect.title}
    onchange={(e) => (value = e.currentTarget.value || null)}
  >
    <option value="">{allLabel}</option>
    {#each filters.saved as f (f.id)}<option value={f.id}>{i18n.t.filterSelect.option(f.name)}</option>{/each}
  </select>
  {#if editable}
    <button title={i18n.t.filterSelect.editTitle} onclick={() => (editing = value)}><Funnel size={15} />{i18n.t.filterSelect.edit}</button>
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
    gap: 0.5rem;
    align-items: center;
  }
  select {
    max-width: 16rem;
  }
</style>
