<script lang="ts">
  /**
   * Datumsfeld des Editors: zeigt das gespeicherte GEDCOM-Datum deutsch an,
   * versteht deutsche Eingaben ("um 1880", "12.3.1890", "zwischen … und …")
   * und zeigt während der Eingabe, was gespeichert wird. Ungültige Daten
   * (z. B. 31.02.) werden nicht gespeichert. Julianische Daten mit Zusatz
   * „jul.“ (z. B. „3.3.1690 jul.“); die gregorianische Entsprechung steht in
   * der Vorschau.
   */
  import { dateToInput, gregorianEquivalentDe, parseDateInput, parseGedcomDate } from "@stemmly/gedcom-core";

  let {
    value,
    oncommit,
    placeholder = "Datum, z. B. um 1880",
  }: {
    /** Gespeicherter GEDCOM-Wert. */
    value: string | undefined;
    /** Neuer GEDCOM-Wert; "" entfernt das Datum. */
    oncommit: (gedcom: string) => void;
    placeholder?: string;
  } = $props();

  /** Text während der Bearbeitung; null = gespeicherten Wert anzeigen. */
  let draft = $state<string | null>(null);

  const shown = $derived(draft ?? dateToInput(value));
  const result = $derived(draft === null ? null : parseDateInput(draft));
  /** Gregorianische Entsprechung für julianische u. a. Daten. */
  const equivalent = $derived(result?.gedcom ? gregorianEquivalentDe(parseGedcomDate(result.gedcom)) : undefined);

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
    title="z. B. 12.3.1890, um 1880, vor 1900, zwischen 1900 und 1910; julianisch: 3.3.1690 jul."
    value={shown}
    class:invalid={!!result?.error}
    aria-invalid={!!result?.error}
    oninput={(e) => (draft = e.currentTarget.value)}
    onchange={commit}
    onblur={commit}
    {onkeydown}
  />
  {#if result && draft !== null && draft.trim() !== ""}
    {#if result.error}
      <div class="hint error" role="alert">{result.error}</div>
    {:else if result.phrase}
      <div class="hint warning">Kein Datum erkannt – wird als Text gespeichert</div>
    {:else if result.display}
      <div class="hint">wird gespeichert als: {result.display}{equivalent ? ` = ${equivalent} (greg.)` : ""}</div>
    {/if}
  {/if}
</div>

<style>
  .date-input {
    flex: 1;
    min-width: 0;
    margin-bottom: 0.3rem;
  }

  input {
    width: 100%;
    box-sizing: border-box;
  }

  input.invalid {
    border-color: #b3261e;
  }

  .hint {
    font-size: 0.78rem;
    color: var(--muted);
    margin-top: 0.15rem;
  }

  .hint.error {
    color: #9b1c15;
  }

  .hint.warning {
    color: #7a5600;
  }
</style>
