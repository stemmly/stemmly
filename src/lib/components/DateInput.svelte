<script lang="ts">
  /**
   * Datumsfeld des Editors: zeigt das gespeicherte GEDCOM-Datum deutsch an,
   * versteht deutsche Eingaben ("um 1880", "12.3.1890", "zwischen … und …")
   * und zeigt während der Eingabe, was gespeichert wird. Ungültige Daten
   * (z. B. 31.02.) werden nicht gespeichert. Julianische Daten mit Zusatz
   * „jul.“ (z. B. „3.3.1690 jul.“); die gregorianische Entsprechung steht in
   * der Vorschau.
   */
  import { dateToInput, gregorianEquivalent, parseDateInput, parseGedcomDate } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";

  let {
    value,
    oncommit,
    placeholder = i18n.t.dateInput.placeholder,
    label,
  }: {
    /** Gespeicherter GEDCOM-Wert. */
    value: string | undefined;
    /** Neuer GEDCOM-Wert; "" entfernt das Datum. */
    oncommit: (gedcom: string) => void;
    placeholder?: string;
    /** Beschriftung für Screenreader, wenn kein sichtbares <label> das Feld umschließt. */
    label?: string;
  } = $props();

  const uid = $props.id();

  /** Text während der Bearbeitung; null = gespeicherten Wert anzeigen. */
  let draft = $state<string | null>(null);

  const shown = $derived(draft ?? dateToInput(value));
  const result = $derived(draft === null ? null : parseDateInput(draft));
  const hintShown = $derived(
    !!result && draft !== null && draft.trim() !== "" && !!(result.error || result.phrase || result.display),
  );
  /** Gregorianische Entsprechung für julianische u. a. Daten. */
  const equivalent = $derived(result?.gedcom ? gregorianEquivalent(parseGedcomDate(result.gedcom)) : undefined);

  function commit() {
    if (draft === null) return;
    const r = parseDateInput(draft);
    if (r.error || r.gedcom === undefined) return; // Fehler bleibt sichtbar
    if (r.gedcom !== (value ?? "").trim()) oncommit(r.gedcom);
    draft = null;
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === "Escape" && draft !== null) {
      draft = null;
      e.stopPropagation();
    } else if (e.key === "Enter") {
      commit();
    }
  }
</script>

<div class="date-input">
  <input
    type="text"
    {placeholder}
    title={i18n.t.dateInput.examples}
    value={shown}
    class:invalid={!!result?.error}
    aria-invalid={!!result?.error}
    aria-label={label}
    aria-describedby={hintShown ? `${uid}-hint` : undefined}
    oninput={(e) => (draft = e.currentTarget.value)}
    onchange={commit}
    onblur={commit}
    {onkeydown}
  />
  {#if result && hintShown}
    {#if result.error}
      <div class="hint error" id="{uid}-hint" role="alert">{result.error}</div>
    {:else if result.phrase}
      <div class="hint warning" id="{uid}-hint">{i18n.t.dateInput.savedAsText}</div>
    {:else if result.display}
      <div class="hint" id="{uid}-hint">{i18n.t.dateInput.savedAs(result.display, equivalent)}</div>
    {/if}
  {/if}
</div>

<style>
  .date-input {
    flex: 1;
    min-width: 0;
  }

  input {
    width: 100%;
  }

  input.invalid {
    border-color: var(--danger);
  }

  .hint {
    font-size: var(--fs-xs);
    color: var(--muted);
    margin-top: 0.25rem;
  }

  .hint.error {
    color: var(--danger-text);
  }

  .hint.warning {
    color: var(--warn-text);
  }
</style>
