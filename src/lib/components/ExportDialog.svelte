<script lang="ts">
  /** GEDCOM-Export zum Weitergeben: lebende Personen schützen, Inhalte reduzieren. */
  import { app } from "../state.svelte";
  import { exportWebsite, GedcomModel, lifespanOf, livingPersons, nameOf, parseGedcom, privatize, subsetGedcom, type PrivacyOptions } from "@stemmly/gedcom-core";
  import { filters } from "../filters.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import { message, saveTextFile } from "../platform";
  import { i18n } from "../i18n.svelte";

  const t = i18n.t.exportDialog;
  const tc = i18n.t.dialogsCommon;

  let { onclose }: { onclose: () => void } = $props();

  let living = $state<PrivacyOptions["living"]>("anonymize");
  let removeNotes = $state(false);
  let removeMedia = $state(false);
  let removeSources = $state(false);
  let showList = $state(false);
  let busy = $state(false);
  /** Nur Personen eines Filters exportieren (Teilbaum); null = alle. */
  // svelte-ignore state_referenced_locally -- Vorbelegung mit dem aktiven Filter
  let filterId = $state<string | null>(filters.activeId);
  const subset = $derived(filterId ? filters.apply(filters.byId(filterId) ?? { match: "all", rules: [] }) : null);

  const nowYear = new Date().getFullYear();
  const livingSet = $derived(app.model ? livingPersons(app.model, { nowYear }) : new Set<string>());
  const livingList = $derived(
    [...livingSet]
      .map((x) => app.model!.individual(x)!)
      .sort((a, b) => nameOf(a).full.localeCompare(nameOf(b).full, "de")),
  );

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
      const base = (app.fileName || tc.defaultFileBase).replace(/\.ged$/i, "");
      const suffix = subset ? t.suffixSubset : living === "keep" && !removeNotes && !removeMedia && !removeSources ? t.suffixCopy : t.suffixShare;
      await saveTextFile(`${base}${suffix}.ged`, r.text, "text/plain");
      onclose();
    } catch (e) {
      await message(t.failed(e instanceof Error ? e.message : String(e)));
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && onclose()}
  onkeydown={(e) => e.key === "Escape" && onclose()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-label={t.title}>
    <h3>{t.title}</h3>
    <p class="muted">
      {t.intro}
    </p>

    <fieldset>
      <legend>{t.people}</legend>
      <FilterSelect bind:value={filterId} allLabel={t.allPeople} />
      {#if subset}
        <p class="muted small">
          {t.subsetInfo(subset.size, app.model?.individuals.size ?? 0)}
        </p>
      {/if}
    </fieldset>

    <fieldset>
      <legend>
        {tc.livingPeople}
        <button class="link" onclick={() => (showList = !showList)}>
          {t.detected(livingSet.size)} {showList ? "▲" : "▼"}
        </button>
      </legend>
      {#if showList}
        <ul class="living">
          {#each livingList as p (p.xref)}
            <li>{nameOf(p).full} <span class="muted">{lifespanOf(p)}</span></li>
          {/each}
        </ul>
      {/if}
      <p class="muted small">
        {t.livingRule(nowYear - 100)}
      </p>
      <label><input type="radio" bind:group={living} value="anonymize" /> {t.livingAnonymize}</label>
      <label><input type="radio" bind:group={living} value="remove" /> {t.livingRemove}</label>
      <label><input type="radio" bind:group={living} value="keep" /> {t.livingKeep}</label>
    </fieldset>

    <fieldset>
      <legend>{t.alsoRemove}</legend>
      <label><input type="checkbox" bind:checked={removeNotes} /> {i18n.t.common.notes}</label>
      <label><input type="checkbox" bind:checked={removeMedia} /> {t.photoLinks}</label>
      <label><input type="checkbox" bind:checked={removeSources} /> {tc.sources}</label>
    </fieldset>

    <div class="buttons">
      <button
        onclick={exportWebsiteFile}
        disabled={busy}
        title={t.websiteHint}
      >
        {t.website}
      </button>
      <span class="spacer"></span>
      <button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>
      <button class="primary" onclick={exportFile} disabled={busy}>{t.export}</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 200;
  }
  .dialog {
    background: var(--panel);
    border-radius: 10px;
    padding: 1.2rem 1.4rem;
    width: 34rem;
    max-height: 90vh;
    overflow-y: auto;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  h3 {
    margin: 0;
  }
  p {
    margin: 0;
  }
  fieldset {
    border: 1px solid var(--border);
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: 0.6rem 0.8rem;
  }
  legend {
    font-weight: 600;
    padding: 0 0.3rem;
  }
  label {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    font-size: 0.92rem;
  }
  .living {
    max-height: 10rem;
    overflow-y: auto;
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.85rem;
  }
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: 0.82rem;
  }
  .link {
    border: none;
    background: none;
    padding: 0 0.3rem;
    color: var(--accent);
    font-weight: 400;
    font-size: 0.85rem;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .spacer {
    flex: 1;
  }
</style>
