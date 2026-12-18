<script lang="ts">
  /**
   * Datumsrechner (PLAN-ERWEITERUNGEN 12): Geburtsdatum aus dem Alter an einem
   * Ereignis der Person (Tod, Bestattung, Heirat …) oder an einem frei
   * eingegebenen Datum. Das Alter wird auf Wunsch am Ereignis vermerkt (AGE).
   */
  import { app } from "../state.svelte";
  import {
    ageToGedcom,
    birthFromAge,
    childValue,
    eventAge,
    eventsOf,
    formatDate,
    gregorianEquivalent,
    nameOf,
    parseAge,
    parseDateInput,
    parseGedcomDate,
    setEventAge,
    setEventFields,
    type Age,
    type GedcomNode,
  } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";
  import Calculator from "@lucide/svelte/icons/calculator";
  import Dialog from "./ui/Dialog.svelte";

  let { person, birth, onclose }: { person: GedcomNode; birth: GedcomNode; onclose: () => void } = $props();

  const t = i18n.t.ageCalc;

  interface Source {
    key: string;
    label: string;
    node?: GedcomNode;
    role?: "HUSB" | "WIFE";
  }

  /** Ereignisse der Person und ihrer Familien mit Datum; zuletzt „anderes Datum“. */
  const sources = $derived.by((): Source[] => {
    const model = app.model!;
    const own: Source[] = eventsOf(person)
      .filter((e) => e.node !== birth && e.date?.date)
      .map((e, i) => ({ key: `i${i}`, label: `${e.label}${e.detail ? ` (${e.detail})` : ""}: ${formatDate(e.date!)}`, node: e.node }));
    const fam: Source[] = model.familiesAsSpouse(person).flatMap((f, fi) => {
      const spouse = model.spouseIn(f, person);
      const role: "HUSB" | "WIFE" = childValue(f, "HUSB") === person.xref ? "HUSB" : "WIFE";
      return eventsOf(f)
        .filter((e) => e.date?.date)
        .map((e, i) => ({
          key: `f${fi}-${i}`,
          label: `${spouse ? t.withPartner(e.label, nameOf(spouse).full) : e.label}: ${formatDate(e.date!)}`,
          node: e.node,
          role,
        }));
    });
    return [...own, ...fam, { key: "other", label: t.otherDate }];
  });

  /** Vorauswahl: ein Ereignis mit Altersangabe, sonst Tod, Bestattung, das erste. */
  function initialKey(): string {
    const list = sources;
    const withAge = list.find((s) => s.node && eventAge(s.node, s.role));
    const byTag = (tag: string) => list.find((s) => s.node?.tag === tag);
    return (withAge ?? byTag("DEAT") ?? byTag("BURI") ?? list[0]).key;
  }

  // svelte-ignore state_referenced_locally -- bewusst nur die Vorauswahl
  let sourceKey = $state(initialKey());
  const source = $derived(sources.find((s) => s.key === sourceKey) ?? sources[sources.length - 1]);
  let otherDate = $state("");

  // Alter aus der Quelle vorbelegen
  let years = $state<number | null>(null);
  let months = $state<number | null>(null);
  let days = $state<number | null>(null);
  let saveAge = $state(true);
  function prefill(s: Source) {
    const a = s.node ? parseAge(eventAge(s.node, s.role)) : undefined;
    years = a ? a.years : null;
    months = a?.months ?? null;
    days = a?.days ?? null;
  }
  // svelte-ignore state_referenced_locally -- Vorbelegung beim Öffnen
  prefill(source);

  const eventDate = $derived(source.node ? childValue(source.node, "DATE") : parseDateInput(otherDate).gedcom);
  const age = $derived.by((): Age | null => {
    if (years === null && months === null && days === null) return null;
    const a: Age = { years: years ?? 0 };
    if (months !== null) a.months = months;
    if (days !== null) a.days = days;
    return a;
  });
  const result = $derived(age ? birthFromAge(eventDate, age) : null);
  const resultText = $derived.by(() => {
    if (!result || !("gedcom" in result)) return "";
    const d = parseGedcomDate(result.gedcom);
    const g = gregorianEquivalent(d);
    return formatDate(d) + (g ? ` = ${g}` : "");
  });
  const error = $derived(!age ? (source.node || otherDate.trim() ? t.errors.noAge : "") : result && "error" in result ? t.errors[result.error] : "");
  const oldDate = $derived(childValue(birth, "DATE"));

  function apply() {
    if (!result || !("gedcom" in result) || !age) return;
    const gedcom = result.gedcom;
    const s = source;
    app.commit(() => {
      setEventFields(birth, { date: gedcom });
      if (saveAge && s.node) setEventAge(s.node, ageToGedcom(age), s.role);
    });
    onclose();
  }
</script>

<Dialog title={t.title} {onclose} size="sm">
  <p class="muted">{t.intro}</p>

  <label class="field">
    <span>{t.source}</span>
    <select bind:value={sourceKey} onchange={(e) => prefill(sources.find((s) => s.key === e.currentTarget.value) ?? source)}>
      {#each sources as s (s.key)}<option value={s.key}>{s.label}</option>{/each}
    </select>
  </label>
  {#if !source.node}
    <label class="field">
      <span>{t.otherDateLabel}</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input type="text" bind:value={otherDate} placeholder={i18n.t.dateInput.placeholder} autofocus />
    </label>
  {/if}

  <fieldset>
    <legend>{t.age}</legend>
    <div class="age">
      <label><input type="number" min="0" max="130" step="1" bind:value={years} /> <span>{t.years}</span></label>
      <label><input type="number" min="0" max="11" step="1" bind:value={months} /> <span>{t.months}</span></label>
      <label><input type="number" min="0" max="31" step="1" bind:value={days} /> <span>{t.days}</span></label>
    </div>
    <p class="hint">{t.optional}</p>
  </fieldset>

  <div class="result" aria-live="polite" data-age-result>
    {#if resultText}
      <p><Calculator size={16} /> <span>{t.result}: <strong>{resultText}</strong></span></p>
      {#if oldDate}<p class="hint">{t.replaces(formatDate(parseGedcomDate(oldDate)))}</p>{/if}
    {:else if error}
      <p class="error">{error}</p>
    {/if}
  </div>

  {#if source.node}
    <label class="choice">
      <input type="checkbox" bind:checked={saveAge} />
      <span>{t.saveAge} <span class="hint">{t.saveAgeHint}</span></span>
    </label>
  {/if}

  {#snippet footer()}
    <button onclick={onclose}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={apply} disabled={!resultText}>{t.apply}</button>
  {/snippet}
</Dialog>

<style>
  p {
    margin: 0;
  }
  .muted {
    color: var(--muted);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .field span,
  legend {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  fieldset {
    border: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.35rem;
  }
  legend {
    padding: 0 0 0.25rem;
  }
  .age {
    display: flex;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .age label {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }
  .age input {
    width: 4.5rem;
  }
  .hint {
    display: block;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .result {
    min-height: 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .result p {
    display: flex;
    gap: 0.4rem;
    align-items: flex-start;
  }
  .result :global(svg) {
    flex-shrink: 0;
    margin-top: 0.2rem;
  }
  .error {
    color: var(--danger-text);
  }
  .choice {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
  }
  .choice input {
    margin-top: 0.2rem;
  }
</style>
