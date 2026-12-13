<script lang="ts">
  /** Eingabefelder einer Person im Assistenten „Neuer Stammbaum“. */
  import type { StarterPerson } from "@stemmly/gedcom-core";
  import { sexLabels } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";
  import DateInput from "./DateInput.svelte";

  let {
    person = $bindable(),
    legend,
    surnameLabel = i18n.t.wizard.surname,
    self = false,
    disabled = false,
  }: {
    person: StarterPerson;
    legend?: string;
    surnameLabel?: string;
    /** Ausgangsperson: mit Geschlecht und Geburtsort, ohne Sterbedatum. */
    self?: boolean;
    disabled?: boolean;
  } = $props();

  const t = $derived(i18n.t.wizard);
  const uid = $props.id();
</script>

<fieldset {disabled}>
  {#if legend}<legend>{legend}</legend>{/if}
  <div class="grid">
    <label for="{uid}-given">{t.given}</label>
    <input id="{uid}-given" type="text" bind:value={person.given} autocomplete="off" />

    <label for="{uid}-surname">{surnameLabel}</label>
    <input id="{uid}-surname" type="text" bind:value={person.surname} autocomplete="off" />

    {#if self}
      <label for="{uid}-sex">{t.sex}</label>
      <select id="{uid}-sex" bind:value={person.sex}>
        <option value={undefined}>{t.sexNone}</option>
        <option value="F">{sexLabels().F}</option>
        <option value="M">{sexLabels().M}</option>
      </select>
    {/if}

    <span class="label" id="{uid}-birth">{t.birthDate}</span>
    <div aria-labelledby="{uid}-birth" role="group">
      <DateInput value={person.birthDate} oncommit={(g) => (person.birthDate = g)} placeholder={t.birthDateHint} />
    </div>

    {#if self}
      <label for="{uid}-place">{t.birthPlace}</label>
      <input id="{uid}-place" type="text" bind:value={person.birthPlace} autocomplete="off" />
    {:else}
      <span class="label" id="{uid}-death">{t.deathDate}</span>
      <div class="death" aria-labelledby="{uid}-death" role="group">
        <DateInput value={person.deathDate} oncommit={(g) => (person.deathDate = g)} placeholder="" />
        <label class="check">
          <input type="checkbox" bind:checked={person.deceased} disabled={!!person.deathDate} />
          {t.deceased}
        </label>
      </div>
    {/if}
  </div>
</fieldset>

<style>
  fieldset {
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: 0.75rem 0.9rem 0.9rem;
    margin: 0;
    min-width: 0;
  }
  fieldset:disabled {
    opacity: 0.55;
  }
  legend {
    font-weight: 600;
    padding: 0 0.35rem;
  }
  .grid {
    display: grid;
    grid-template-columns: 7.5rem minmax(0, 1fr);
    gap: 0.45rem 0.75rem;
    align-items: center;
  }
  .grid > label,
  .label {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .grid input[type="text"],
  .grid select {
    width: 100%;
  }
  .grid :global(.date-input input) {
    width: 100%;
  }
  .death {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
  }
  .death :global(.date-input) {
    flex: 1;
    min-width: 0;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    white-space: nowrap;
    font-size: var(--fs-sm);
    padding-top: 0.4rem;
  }
</style>
