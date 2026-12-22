<script lang="ts">
  /** GEDCOM-Export zum Weitergeben: lebende Personen schützen, Inhalte reduzieren. */
  import { app } from "../state.svelte";
  import {
    buildGedzip,
    exportGedcom7,
    exportWebsite,
    GedcomModel,
    lifespanOf,
    livingPersons,
    nameOf,
    parseGedcom,
    neutralizeMedia,
    neutralReader,
    privatize,
    subsetGedcom,
    type Gedcom7ExportLoss,
    type PrivacyOptions,
  } from "@stemmly/gedcom-core";
  import { filters } from "../filters.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import { message, saveBinaryFile, saveTextFile } from "../platform";
  import { readMedia } from "../exchange.svelte";
  import { i18n } from "../i18n.svelte";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Download from "@lucide/svelte/icons/download";
  import Globe from "@lucide/svelte/icons/globe";
  import Dialog from "./ui/Dialog.svelte";

  const t = i18n.t.exportDialog;
  const tc = i18n.t.dialogsCommon;

  let { onclose }: { onclose: () => void } = $props();

  let living = $state<PrivacyOptions["living"]>("anonymize");
  /** Dateiformat der Kopie: GEDCOM 5.5.1, GEDCOM 7 oder GEDZIP (GEDCOM 7 mit Fotos). */
  let format = $state<"gedcom551" | "gedcom7" | "gedzip">("gedcom551");
  let removeNotes = $state(false);
  let removeMedia = $state(false);
  let removeSources = $state(false);
  let showList = $state(false);
  /** „Weitere Optionen“: von selbst offen, sobald dort etwas angehakt ist. */
  let more = $state(false);
  let busy = $state(false);
  /** Nur Personen eines Filters exportieren (Teilbaum); null = alle. */
  // svelte-ignore state_referenced_locally -- Vorbelegung mit dem aktiven Filter
  let filterId = $state<string | null>(filters.activeId);
  const subset = $derived(filterId ? filters.apply(filters.byId(filterId) ?? { match: "all", rules: [] }) : null);

  const nowYear = new Date().getFullYear();
  const moreOpen = $derived(more || removeNotes || removeMedia || removeSources);
  const livingSet = $derived(app.model ? livingPersons(app.model, { nowYear }) : new Set<string>());
  const livingList = $derived(
    [...livingSet]
      .map((x) => app.model!.individual(x)!)
      .sort((a, b) => nameOf(a).full.localeCompare(nameOf(b).full, "de")),
  );

  /** Was beim Export nach GEDCOM 7 entfiel, lesbar. */
  function lostLabels(lost: Partial<Record<Gedcom7ExportLoss, number>>): string[] {
    return (Object.entries(lost) as [Gedcom7ExportLoss, number][]).filter(([, c]) => c > 0).map(([k, c]) => t.lost[k](c));
  }

  /** Statische Website: nur Verstorbene; Notizen/Quellen nach den Häkchen oben. */
  async function exportWebsiteFile() {
    if (!app.model) return;
    busy = true;
    try {
      const source = subset ? new GedcomModel(parseGedcom(subsetGedcom(app.model, subset).text)) : app.model;
      const base = (app.fileName || tc.defaultFileBase).replace(/\.ged$/i, "");
      const r = exportWebsite(source, { title: t.websiteTitle(base), notes: !removeNotes, sources: !removeSources, livingSet });
      await saveTextFile(`${base}.html`, r.html, "text/html");
      onclose();
    } catch (e) {
      await message(t.failed(e instanceof Error ? e.message : String(e)));
    } finally {
      busy = false;
    }
  }

  async function exportFile() {
    if (!app.model) return;
    busy = true;
    try {
      // Teilbaum: erst auf die Filter-Personen beschränken, Lebende aber aus dem
      // ganzen Baum bestimmen (dort sind alle Verwandten für die Abschätzung)
      const source = subset ? new GedcomModel(parseGedcom(subsetGedcom(app.model, subset).text)) : app.model;
      const r = privatize(source, { living, removeNotes, removeMedia, removeSources, nowYear, livingSet });
      // Dateinamen mit Namen Lebender (Plan 21) gehen nur unter neutralem Namen mit
      const share = neutralizeMedia(r.text, app.model, living === "keep" ? new Set() : livingSet);
      const base = (app.fileName || tc.defaultFileBase).replace(/\.ged$/i, "");
      const suffix = subset ? t.suffixSubset : living === "keep" && !removeNotes && !removeMedia && !removeSources ? t.suffixCopy : t.suffixShare;
      if (format === "gedcom7") {
        const x = exportGedcom7(share.gedcom);
        if (await saveTextFile(`${base}${suffix}${t.suffixGedcom7}.ged`, x.gedcom, "text/plain")) app.notice = t.gedcom7Done(lostLabels(x.lost));
      } else if (format === "gedzip") {
        const z = await buildGedzip(share.gedcom, neutralReader(share, readMedia));
        const saved = await saveBinaryFile(`${base}${suffix}.gdz`, z.bytes, "application/vnd.familysearch.gedcom+zip", i18n.t.desktopDialogs.filterGedzip);
        if (saved) app.notice = t.gedzipDone(z.media, z.skipped.length, lostLabels(z.export.lost));
      } else {
        await saveTextFile(`${base}${suffix}.ged`, share.gedcom, "text/plain");
      }
      onclose();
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
      <legend>
        <span class="legend-row">
          {tc.livingPeople}
          <button class="link detected" aria-expanded={showList} onclick={() => (showList = !showList)}>
            {t.detected(livingSet.size)}
            {#if showList}<ChevronDown size={14} />{:else}<ChevronRight size={14} />{/if}
          </button>
        </span>
      </legend>
      {#if showList}
        <ul class="living">
          {#each livingList as p (p.xref)}
            <li>{nameOf(p).full} <span class="muted">{lifespanOf(p)}</span></li>
          {/each}
        </ul>
      {/if}
      <label class="choice">
        <input type="radio" bind:group={living} value="anonymize" />
        <span>
          {t.livingAnonymize}
          <span class="hint">{t.livingAnonymizeHint}</span>
        </span>
      </label>
      <label class="choice"><input type="radio" bind:group={living} value="remove" /> <span>{t.livingRemove}</span></label>
      <label class="choice"><input type="radio" bind:group={living} value="keep" /> <span>{t.livingKeep}</span></label>
      <p class="hint">{t.livingRule(nowYear - 100)}</p>
    </fieldset>
  </section>

  <section>
    <fieldset>
      <legend>{t.people}</legend>
      <FilterSelect bind:value={filterId} allLabel={t.allPeople} />
      {#if subset}
        <p class="hint">{t.subsetInfo(subset.size, app.model?.individuals.size ?? 0)}</p>
      {/if}
    </fieldset>
  </section>

  <section>
    <fieldset>
      <legend>{t.format}</legend>
      <label class="choice">
        <input type="radio" bind:group={format} value="gedcom551" />
        <span>{t.formatGedcom551} <span class="hint">{t.formatGedcom551Hint}</span></span>
      </label>
      <label class="choice">
        <input type="radio" bind:group={format} value="gedcom7" />
        <span>{t.formatGedcom7} <span class="hint">{t.formatGedcom7Hint}</span></span>
      </label>
      <label class="choice">
        <input type="radio" bind:group={format} value="gedzip" />
        <span>{t.formatGedzip} <span class="hint">{t.formatGedzipHint}</span></span>
      </label>
    </fieldset>
  </section>

  <details open={moreOpen} ontoggle={(e) => (more = e.currentTarget.open)}>
    <summary><ChevronRight size={16} /> {t.more}</summary>
    <div class="more">
      <fieldset>
        <legend>{t.alsoRemove}</legend>
        <div class="checks">
          <label class="choice"><input type="checkbox" bind:checked={removeNotes} /> {i18n.t.common.notes}</label>
          <label class="choice"><input type="checkbox" bind:checked={removeMedia} /> {t.photoLinks}</label>
          <label class="choice"><input type="checkbox" bind:checked={removeSources} /> {tc.sources}</label>
        </div>
      </fieldset>
      <fieldset>
        <legend>{t.websiteHeading}</legend>
        <p class="hint">{t.websiteHint}</p>
        <div><button onclick={exportWebsiteFile} disabled={busy}><Globe size={16} /> {t.website}</button></div>
      </fieldset>
    </div>
  </details>

  {#snippet footer()}
    <button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={exportFile} disabled={busy}><Download size={16} /> {t.export}</button>
  {/snippet}
</Dialog>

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
  /* Trennlinie am umgebenden Abschnitt: am fieldset würde die Legende sie verdecken */
  section,
  details {
    border-top: 1px solid var(--border);
    padding-top: 0.75rem;
  }
  legend {
    width: 100%;
    padding: 0 0 0.5rem;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    font-weight: 600;
  }
  .legend-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }
  .detected {
    font-size: var(--fs-sm);
    text-transform: none;
    letter-spacing: 0;
    font-weight: 400;
    text-decoration: none;
    gap: 0.15rem;
  }
  .choice {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
  }
  .choice input {
    margin-top: 0.2rem;
  }
  .hint {
    display: block;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .living {
    max-height: 10rem;
    overflow-y: auto;
    margin: 0;
    padding: 0.5rem 0.75rem 0.5rem 1.75rem;
    font-size: var(--fs-sm);
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .checks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
  }
  summary {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    cursor: pointer;
    list-style: none;
    font-weight: 600;
    border-radius: var(--r-sm);
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary :global(svg) {
    transition: transform 0.12s;
  }
  details[open] summary :global(svg) {
    transform: rotate(90deg);
  }
  .more {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    padding-top: 0.75rem;
  }
</style>
