<script lang="ts">
  /**
   * Ein Ereignis (Person oder Familie) im Editor: Beschreibung (bei Beruf,
   * Titel, „Ereignis“ …), Datum, Ort und Quellenzitate.
   */
  import { childValue, EVENTS_WITHOUT_DETAIL, type EventFields, type EventInfo } from "@stemmly/gedcom-core";
  import DateInput from "./DateInput.svelte";
  import CitationEditor from "./CitationEditor.svelte";
  import Trash from "@lucide/svelte/icons/trash";
  import Calculator from "@lucide/svelte/icons/calculator";
  import { i18n } from "../i18n.svelte";

  let {
    ev,
    onchange,
    ondelete,
    adoption,
    onagecalc,
  }: {
    ev: EventInfo;
    onchange: (fields: EventFields) => void;
    ondelete: () => void;
    /** Nur bei ADOP: Auswahl der Adoptivfamilie und wer adoptiert hat. */
    adoption?: { families: { xref: string; label: string }[]; onchange: (famXref: string, by: string) => void };
    /** Nur bei der Geburt: Datumsrechner „Aus Alter berechnen…“ öffnen. */
    onagecalc?: () => void;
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
    <button
      class="ghost icon danger quiet"
      title={i18n.t.eventEditor.deleteEvent}
      aria-label={i18n.t.eventEditor.deleteNamed(ev.label)}
      onclick={ondelete}
    >
      <Trash size={15} />
    </button>
  </div>
  {#if !EVENTS_WITHOUT_DETAIL.has(ev.tag)}
    {@const detailLabel = ev.tag === "EVEN" ? i18n.t.eventEditor.eventTypePlaceholder : i18n.t.eventEditor.detailPlaceholder}
    <input
      type="text"
      placeholder={detailLabel}
      aria-label={detailLabel}
      value={detailValue}
      onchange={(e) => onchange({ detail: e.currentTarget.value })}
    />
  {/if}
  {#if adoption}
    <div class="row adoption">
      <select
        value={adoptFam}
        title={i18n.t.eventEditor.adoptionFamilyTitle}
        aria-label={i18n.t.eventEditor.adoptionFamilyTitle}
        onchange={(e) => adoption.onchange(e.currentTarget.value, adoptBy)}
      >
        <option value="">{i18n.t.eventEditor.adoptionFamilyNone}</option>
        {#each adoption.families as f (f.xref)}<option value={f.xref}>{f.label}</option>{/each}
      </select>
      <select
        value={adoptBy}
        disabled={!adoptFam}
        title={i18n.t.eventEditor.adoptedByTitle}
        aria-label={i18n.t.eventEditor.adoptedByTitle}
        onchange={(e) => adoption.onchange(adoptFam, e.currentTarget.value)}
      >
        <option value="BOTH">{i18n.t.eventEditor.adoptedByBoth}</option>
        <option value="HUSB">{i18n.t.eventEditor.adoptedByFather}</option>
        <option value="WIFE">{i18n.t.eventEditor.adoptedByMother}</option>
      </select>
    </div>
  {/if}
  <div class="row date-row">
    <DateInput value={childValue(ev.node, "DATE")} placeholder={i18n.t.common.date} label={i18n.t.common.date} oncommit={(date) => onchange({ date })} />
    <input
      type="text"
      placeholder={i18n.t.common.place}
      aria-label={i18n.t.common.place}
      value={childValue(ev.node, "PLAC") ?? ""}
      onchange={(e) => onchange({ place: e.currentTarget.value })}
    />
  </div>
  {#if onagecalc}
    <div><button class="link age-calc" onclick={onagecalc}><Calculator size={14} /> {i18n.t.eventEditor.ageCalc}</button></div>
  {/if}
  <CitationEditor target={() => ev.node} />
</div>

<style>
  .event {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel-2);
    padding: 0.5rem 0.75rem 0.25rem;
  }

  .event input {
    width: 100%;
  }

  .ev-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    /* der Löschen-Knopf ragt nicht über den Kartenrand hinaus */
    margin: -0.25rem -0.5rem -0.25rem 0;
  }

  .row {
    display: flex;
    gap: 0.5rem;
  }

  /* Adoptivfamilie über die volle Breite (lange Namen), darunter „von wem“ */
  .adoption {
    flex-wrap: wrap;
  }

  .adoption select:first-child {
    flex-basis: 100%;
  }

  .date-row {
    /* Datumsfeld zeigt darunter Vorschau/Fehler — Ortsfeld oben ausrichten */
    align-items: flex-start;
  }

  .row input,
  .row select {
    flex: 1;
    min-width: 0;
  }

  .quiet {
    color: var(--muted);
  }

  .age-calc {
    font-size: var(--fs-sm);
    gap: 0.3rem;
  }

  .quiet:hover:not(:disabled) {
    color: var(--danger-text);
  }
</style>
