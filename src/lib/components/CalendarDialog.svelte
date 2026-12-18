<script lang="ts">
  /**
   * Geburtstags- und Gedenkkalender (PLAN-ERWEITERUNGEN 13): Auswahl der
   * Personen und Jahrestage, Vorschau, Ausgabe als PDF (ein Monat je Seite)
   * oder als Kalenderdatei (.ics). Lebende nur auf ausdrücklichen Wunsch.
   */
  import { app } from "../state.svelte";
  import {
    calendarEntryText,
    calendarToIcs,
    familyCalendar,
    lifespanOf,
    livingPersons,
    nameOf,
    relativesWithSpouses,
  } from "@stemmly/gedcom-core";
  import { filters } from "../filters.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import { message, saveBinaryFile, saveTextFile } from "../platform";
  import { calendarToPdf } from "../calendar-pdf";
  import { i18n } from "../i18n.svelte";
  import CalendarDays from "@lucide/svelte/icons/calendar-days";
  import Download from "@lucide/svelte/icons/download";
  import Dialog from "./ui/Dialog.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = i18n.t.calendarDialog;

  let scope = $state<"all" | "relatives" | "filter">("all");
  let root = $state<string | null>(app.detailXref ?? app.focusXref ?? app.homeXref());
  let filterId = $state<string | null>(null);
  let picking = $state(false);
  let living = $state(false);
  let births = $state(true);
  let marriages = $state(true);
  let deaths = $state(true);
  const fileBase = (app.fileName || "").replace(/\.(ged|gdz|zip)$/i, "");
  let title = $state(t.defaultTitle(fileBase));
  let busy = $state(false);

  const rootPerson = $derived(root && app.model ? app.model.individual(root) : undefined);
  const livingSet = $derived(app.model ? livingPersons(app.model) : new Set<string>());
  const persons = $derived.by((): Set<string> | null | undefined => {
    if (!app.model) return undefined;
    if (scope === "all") return null;
    if (scope === "relatives") return root && rootPerson ? relativesWithSpouses(app.model, root) : undefined;
    const f = filters.byId(filterId);
    return f ? filters.apply(f) : undefined;
  });
  const entries = $derived(
    app.model && persons !== undefined ? familyCalendar(app.model, { persons, livingSet, living, births, marriages, deaths }) : [],
  );
  const livingCount = $derived(entries.filter((e) => e.living).length);

  /** Die nächsten Termine ab heute (für die Vorschau). */
  const upcoming = $derived.by(() => {
    const now = new Date();
    const key = (m: number, d: number) => m * 100 + d;
    const today = key(now.getMonth() + 1, now.getDate());
    const sorted = [...entries.filter((e) => key(e.month, e.day) >= today), ...entries.filter((e) => key(e.month, e.day) < today)];
    return sorted.slice(0, 5);
  });
  const dayFmt = new Intl.DateTimeFormat(i18n.intl, { day: "numeric", month: "long" });
  const canSave = $derived(entries.length > 0 && !busy && persons !== undefined);
  const base = $derived((title.trim() || t.defaultTitle(fileBase)).replace(/[\\/:*?"<>|]+/g, "-"));

  async function savePdf() {
    busy = true;
    try {
      const bytes = await calendarToPdf(entries, { title: title.trim(), familyOnly: livingCount > 0 });
      if (await saveBinaryFile(`${base}.pdf`, bytes, "application/pdf", "PDF")) {
        app.notice = t.donePdf;
        onclose();
      }
    } catch (e) {
      await message(t.failed(e instanceof Error ? e.message : String(e)));
    } finally {
      busy = false;
    }
  }

  async function saveIcs() {
    busy = true;
    try {
      const ics = calendarToIcs(entries, { name: title.trim() || t.defaultTitle(fileBase), now: new Date() });
      if (await saveTextFile(`${base}.ics`, ics, "text/calendar")) {
        app.notice = t.doneIcs(entries.length);
        onclose();
      }
    } catch (e) {
      await message(t.failed(e instanceof Error ? e.message : String(e)));
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={t.title} {onclose} size="md">
  <p class="muted">{t.intro}</p>

  <section>
    <fieldset>
      <legend>{t.people}</legend>
      <label class="choice"><input type="radio" bind:group={scope} value="all" /> {t.all}</label>
      <div class="choice-row">
        <label class="choice"><input type="radio" bind:group={scope} value="relatives" /> {t.relatives}</label>
        <span class="who" data-calendar-root>
          {#if rootPerson}<strong>{nameOf(rootPerson).full}</strong> <span class="muted">{lifespanOf(rootPerson)}</span>{:else}–{/if}
        </span>
        <button
          onclick={() => {
            scope = "relatives";
            picking = true;
          }}>{t.otherPerson}</button
        >
      </div>
      {#if scope === "relatives"}<p class="hint indent">{t.relativesHint}</p>{/if}
      <label class="choice"><input type="radio" bind:group={scope} value="filter" /> {t.byFilter}</label>
      {#if scope === "filter"}<div class="indent"><FilterSelect bind:value={filterId} allLabel={t.chooseFilter} /></div>{/if}
    </fieldset>
  </section>

  <section>
    <fieldset>
      <legend>{t.content}</legend>
      <label class="choice"><input type="checkbox" bind:checked={living} /> {t.living}</label>
      {#if living}<p class="warn">{t.familyOnly}</p>{/if}
      <span class="sub">{t.memorial}</span>
      <div class="checks">
        <label class="choice"><input type="checkbox" bind:checked={births} /> {t.births}</label>
        <label class="choice"><input type="checkbox" bind:checked={marriages} /> {t.marriages}</label>
        <label class="choice"><input type="checkbox" bind:checked={deaths} /> {t.deaths}</label>
      </div>
    </fieldset>
  </section>

  <section>
    <label class="field">
      <span class="sub">{t.calendarTitle}</span>
      <input type="text" bind:value={title} />
    </label>
  </section>

  <section class="preview" aria-live="polite" data-calendar-preview>
    <h3>{t.preview}</h3>
    {#if entries.length === 0}
      <p class="hint">{t.none}</p>
    {:else}
      <p><strong>{t.count(entries.length, livingCount)}</strong></p>
      <p class="hint">{t.next}</p>
      <ul>
        {#each upcoming as e, i (i)}
          <li><span class="when">{dayFmt.format(new Date(2000, e.month - 1, e.day))}</span> {calendarEntryText(e)}</li>
        {/each}
      </ul>
    {/if}
  </section>

  {#snippet footer()}
    <button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>
    <button onclick={saveIcs} disabled={!canSave}><CalendarDays size={16} /> {t.saveIcs}</button>
    <button class="primary" onclick={savePdf} disabled={!canSave}><Download size={16} /> {t.savePdf}</button>
  {/snippet}
</Dialog>

{#if picking}
  <PersonPicker
    title={t.pickPerson}
    allowCreate={false}
    onpick={(x) => {
      root = x;
      picking = false;
    }}
    oncancel={() => (picking = false)}
  />
{/if}

<style>
  p {
    margin: 0;
  }
  fieldset {
    border: none;
    margin: 0;
    padding: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  section {
    border-top: 1px solid var(--border);
    padding-top: 0.75rem;
  }
  legend,
  h3 {
    width: 100%;
    margin: 0;
    padding: 0 0 0.5rem;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    font-weight: 600;
  }
  .choice {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
  }
  .choice input {
    margin-top: 0.2rem;
  }
  .choice-row {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
  }
  .who {
    flex: 1;
    min-width: 8rem;
  }
  .indent {
    margin-left: 1.6rem;
  }
  .checks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
  }
  .sub {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .hint {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .muted {
    color: var(--muted);
  }
  .warn {
    color: var(--warn-text);
    background: var(--warn-soft);
    border-radius: var(--r-md);
    padding: 0.4rem 0.6rem;
    font-size: var(--fs-sm);
  }
  .preview {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .preview ul {
    margin: 0;
    padding-left: 1.2rem;
    font-size: var(--fs-sm);
  }
  .when {
    color: var(--muted);
    display: inline-block;
    min-width: 6.5rem;
  }
</style>
