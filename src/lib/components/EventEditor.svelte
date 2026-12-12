<script lang="ts">
  /**
   * Ein Ereignis (Person oder Familie) im Editor: Beschreibung (bei Beruf,
   * Titel, „Ereignis“ …), Datum, Ort und Quellenzitate.
   */
  import { childValue, EVENTS_WITHOUT_DETAIL, type EventFields, type EventInfo } from "@stemmly/gedcom-core";
  import DateInput from "./DateInput.svelte";
  import CitationEditor from "./CitationEditor.svelte";
  import { i18n } from "../i18n.svelte";

  let {
    ev,
    onchange,
    ondelete,
    adoption,
  }: {
    ev: EventInfo;
    onchange: (fields: EventFields) => void;
    ondelete: () => void;
    /** Nur bei ADOP: Auswahl der Adoptivfamilie und wer adoptiert hat. */
    adoption?: { families: { xref: string; label: string }[]; onchange: (famXref: string, by: string) => void };
  } = $props();

  const adoptFam = $derived(childValue(ev.node, "FAMC") ?? "");
  const adoptBy = $derived.by(() => {
    const famc = ev.node.children.find((c) => c.tag === "FAMC");
    return (famc && childValue(famc, "ADOP")) || "BOTH";
  });

  const detailValue = $derived(
    ev.tag === "EVEN" ? (childValue(ev.node, "TYPE") ?? "") : ev.node.value === "Y" ? "" : (ev.node.value ?? ""),
  );
</script>

<div class="event">
  <div class="ev-head">
    <strong>{ev.label}</strong>
    <button class="x" title={i18n.t.eventEditor.deleteEvent} onclick={ondelete}>×</button>
  </div>
  {#if !EVENTS_WITHOUT_DETAIL.has(ev.tag)}
    <input
      type="text"
      placeholder={ev.tag === "EVEN" ? i18n.t.eventEditor.eventTypePlaceholder : i18n.t.eventEditor.detailPlaceholder}
      value={detailValue}
      onchange={(e) => onchange({ detail: e.currentTarget.value })}
    />
  {/if}
  {#if adoption}
    <div class="row">
      <select value={adoptFam} title={i18n.t.eventEditor.adoptionFamilyTitle} onchange={(e) => adoption.onchange(e.currentTarget.value, adoptBy)}>
        <option value="">{i18n.t.eventEditor.adoptionFamilyNone}</option>
        {#each adoption.families as f (f.xref)}<option value={f.xref}>{f.label}</option>{/each}
      </select>
      <select value={adoptBy} disabled={!adoptFam} title={i18n.t.eventEditor.adoptedByTitle} onchange={(e) => adoption.onchange(adoptFam, e.currentTarget.value)}>
        <option value="BOTH">{i18n.t.eventEditor.adoptedByBoth}</option>
        <option value="HUSB">{i18n.t.eventEditor.adoptedByFather}</option>
        <option value="WIFE">{i18n.t.eventEditor.adoptedByMother}</option>
      </select>
    </div>
  {/if}
  <div class="row date-row">
    <DateInput value={childValue(ev.node, "DATE")} oncommit={(date) => onchange({ date })} />
    <input
      type="text"
      placeholder={i18n.t.common.place}
      value={childValue(ev.node, "PLAC") ?? ""}
      onchange={(e) => onchange({ place: e.currentTarget.value })}
    />
  </div>
  <CitationEditor target={() => ev.node} />
</div>

<style>
  .event {
    border: 1px solid var(--neutral);
    border-radius: 8px;
    padding: 0.5rem;
    margin-bottom: 0.5rem;
  }

  .event input {
    width: 100%;
    margin-bottom: 0.3rem;
  }

  .ev-head {
    display: flex;
    justify-content: space-between;
    margin-bottom: 0.3rem;
  }

  .row {
    display: flex;
    gap: 0.4rem;
    margin-bottom: 0.4rem;
  }

  .date-row {
    align-items: flex-start;
  }

  .row input,
  .row select {
    flex: 1;
    min-width: 0;
  }

  .x {
    border: none;
    background: none;
    color: var(--muted);
    padding: 0 0.2rem;
    font-size: 1rem;
    line-height: 1;
  }

  .x:hover {
    color: #b3261e;
  }
</style>
