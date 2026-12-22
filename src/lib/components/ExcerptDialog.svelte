<script lang="ts">
  /**
   * Ausschnitt weitergeben (PLAN-ERWEITERUNGEN 17): Ahnen und/oder Nachkommen
   * einer Person (oder ein gespeicherter Filter) als ZIP mit GEDCOM 5.5.1 und
   * Fotos, als reine .ged-Datei oder als GEDZIP.
   */
  import { untrack } from "svelte";
  import { app } from "../state.svelte";
  import { ui } from "../ui.svelte";
  import {
    buildExcerptZip,
    buildGedzip,
    excerptMediaPaths,
    GedcomModel,
    lifespanOf,
    livingPersons,
    nameOf,
    parseGedcom,
    neutralizeMedia,
    neutralReader,
    privatize,
    removeTaskNotes,
    selectExcerpt,
    subsetGedcom,
    type PrivacyOptions,
  } from "@stemmly/gedcom-core";
  import { filters } from "../filters.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import { message, saveBinaryFile, saveTextFile } from "../platform";
  import { readMedia } from "../exchange.svelte";
  import { i18n } from "../i18n.svelte";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Download from "@lucide/svelte/icons/download";
  import Info from "@lucide/svelte/icons/info";
  import Dialog from "./ui/Dialog.svelte";

  const t = i18n.t.excerptDialog;
  const te = i18n.t.exportDialog;
  const tc = i18n.t.dialogsCommon;

  let { onclose }: { onclose: () => void } = $props();

  // --- Auswahl ---
  let mode = $state<"person" | "filter">("person");
  let root = $state<string | null>(ui.excerptRoot ?? app.detailXref ?? app.focusXref ?? app.homeXref());
  let filterId = $state<string | null>(null);
  let withAncestors = $state(true);
  let ancestorGens = $state(0); // 0 = alle
  let withDescendants = $state(false);
  let descendantGens = $state(0);
  let spouses = $state(true);
  let siblings = $state(false);
  let picking = $state(false);
  const GEN_CHOICES = [1, 2, 3, 4, 5, 6, 8, 10];

  // --- Ausgabe ---
  let living = $state<PrivacyOptions["living"]>("anonymize");
  let format = $state<"zip" | "ged" | "gedzip">("zip");
  let removeNotes = $state(false);
  let removeSources = $state(false);
  let removeTasks = $state(true);
  let more = $state(false);
  let busy = $state(false);

  const nowYear = new Date().getFullYear();
  const livingSet = $derived(app.model ? livingPersons(app.model, { nowYear }) : new Set<string>());
  const rootPerson = $derived(root && app.model ? app.model.individual(root) : undefined);
  const filter = $derived(mode === "filter" ? filters.byId(filterId) : null);

  /** Personen des Ausschnitts (null = noch nichts gewählt). */
  const keep = $derived.by((): Set<string> | null => {
    if (!app.model) return null;
    if (mode === "filter") return filter ? filters.apply(filter) : null;
    if (!root || !rootPerson) return null;
    return selectExcerpt(app.model, {
      root,
      ancestors: withAncestors ? ancestorGens || Infinity : 0,
      descendants: withDescendants ? descendantGens || Infinity : 0,
      spouses,
      siblings,
    });
  });

  /**
   * Der fertige GEDCOM-Text, wie er gespeichert wird. Lebende werden aus dem
   * ganzen Baum bestimmt (dort sind alle Verwandten für die Abschätzung).
   */
  const prepared = $derived.by(() => {
    if (!app.model || !keep || keep.size === 0) return null;
    const subset = subsetGedcom(app.model, keep);
    const r = privatize(new GedcomModel(parseGedcom(subset.text)), {
      living,
      removeNotes,
      removeMedia: format === "ged",
      removeSources,
      nowYear,
      livingSet,
    });
    const share = neutralizeMedia(removeTasks && !removeNotes ? removeTaskNotes(r.text) : r.text, app.model, living === "keep" ? new Set() : livingSet);
    const text = share.gedcom;
    const livingCount = [...keep].filter((x) => livingSet.has(x)).length;
    return { text, read: neutralReader(share, readMedia), persons: subset.persons, families: subset.families, living: livingCount, media: format === "ged" ? [] : excerptMediaPaths(text) };
  });

  // --- Fotos prüfen (im Hintergrund, abbrechbar) ---
  let photoCheck = $state<{ key: string; done: boolean; bytes: number; missing: string[] }>({ key: "", done: true, bytes: 0, missing: [] });
  $effect(() => {
    const media = prepared?.media ?? [];
    const read = prepared?.read ?? readMedia;
    const key = media.join("\n");
    if (untrack(() => photoCheck.key) === key) return;
    photoCheck = { key, done: media.length === 0, bytes: 0, missing: [] };
    if (media.length === 0) return;
    const timer = setTimeout(async () => {
      let bytes = 0;
      const missing: string[] = [];
      for (const path of media) {
        if (photoCheck.key !== key) return;
        const data = await read(path).catch(() => null);
        if (data) bytes += data.length;
        else missing.push(path);
      }
      if (photoCheck.key === key) photoCheck = { key, done: true, bytes, missing };
    }, 300);
    return () => clearTimeout(timer);
  });

  function size(bytes: number): string {
    const fmt = (v: number) => v.toLocaleString(i18n.intl, { maximumFractionDigits: 1 });
    if (bytes < 1024 * 1024) return `${fmt(Math.max(1, Math.round(bytes / 1024)))} KB`;
    return `${fmt(bytes / (1024 * 1024))} MB`;
  }

  const moreOpen = $derived(more || removeNotes || removeSources || !removeTasks);
  const onlyRoot = $derived(mode === "person" && !!keep && keep.size === 1);
  const canSave = $derived(!!prepared && !busy);

  function displayName(): string {
    if (mode === "filter") return filter?.name ?? "";
    return rootPerson ? nameOf(rootPerson).full : "";
  }

  function openSend() {
    ui.open("exchangeSend");
  }

  async function save() {
    if (!prepared) return;
    busy = true;
    try {
      const base = t.fileName(displayName()).replace(/[\\/:*?"<>|]+/g, "-").trim();
      let saved = false;
      let photos = 0;
      let skipped = 0;
      if (format === "zip") {
        const z = await buildExcerptZip(prepared.text, base, prepared.read);
        saved = await saveBinaryFile(`${base}.zip`, z.bytes, "application/zip", t.filterZip);
        photos = z.media;
        skipped = z.skipped.length;
      } else if (format === "gedzip") {
        const z = await buildGedzip(prepared.text, prepared.read);
        saved = await saveBinaryFile(`${base}.gdz`, z.bytes, "application/vnd.familysearch.gedcom+zip", i18n.t.desktopDialogs.filterGedzip);
        photos = z.media;
        skipped = z.skipped.length;
      } else {
        saved = await saveTextFile(`${base}.ged`, prepared.text, "text/plain");
      }
      if (saved) {
        app.notice = t.done(prepared.persons, photos) + (skipped > 0 ? t.doneSkipped(skipped) : "");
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
      <legend>{t.selection}</legend>
      <div class="modes">
        <label class="choice"><input type="radio" bind:group={mode} value="person" /> {t.byPerson}</label>
        <label class="choice"><input type="radio" bind:group={mode} value="filter" /> {t.byFilter}</label>
      </div>

      {#if mode === "person"}
        <div class="root">
          <span class="label">{t.person}</span>
          <span class="who" data-excerpt-root>
            {#if rootPerson}<strong>{nameOf(rootPerson).full}</strong> <span class="muted">{lifespanOf(rootPerson)}</span>{:else}–{/if}
          </span>
          <button onclick={() => (picking = true)}>{t.otherPerson}</button>
        </div>
        <div class="scope">
          <label class="choice"><input type="checkbox" bind:checked={withAncestors} /> {t.ancestors}</label>
          <select bind:value={ancestorGens} disabled={!withAncestors} aria-label={`${t.ancestors}: ${t.generations}`}>
            <option value={0}>{t.allGenerations}</option>
            {#each GEN_CHOICES as g (g)}<option value={g}>{t.generationsOption(g)}</option>{/each}
          </select>
          <label class="choice"><input type="checkbox" bind:checked={withDescendants} /> {t.descendants}</label>
          <select bind:value={descendantGens} disabled={!withDescendants} aria-label={`${t.descendants}: ${t.generations}`}>
            <option value={0}>{t.allGenerations}</option>
            {#each GEN_CHOICES as g (g)}<option value={g}>{t.generationsOption(g)}</option>{/each}
          </select>
        </div>
        <label class="choice">
          <input type="checkbox" bind:checked={spouses} />
          <span>{t.spouses} <span class="hint">{t.spousesHint}</span></span>
        </label>
        <label class="choice">
          <input type="checkbox" bind:checked={siblings} />
          <span>{t.siblings} <span class="hint">{t.siblingsHint}</span></span>
        </label>
      {:else}
        <FilterSelect bind:value={filterId} allLabel={t.chooseFilter} />
        {#if filters.saved.length === 0}<p class="hint">{t.noFilters}</p>{/if}
      {/if}
    </fieldset>
  </section>

  <section class="preview" aria-live="polite" data-excerpt-preview>
    <h3>{t.preview}</h3>
    {#if prepared}
      <p>
        <strong>{t.previewCounts(prepared.persons, prepared.families)}</strong>{#if prepared.living > 0}, {t.previewLiving(prepared.living)}{/if}
      </p>
      {#if onlyRoot}<p class="hint">{t.previewEmpty}</p>{/if}
      {#if format === "ged"}
        <p class="hint">{t.photosExcluded}</p>
      {:else if prepared.media.length === 0}
        <p class="hint">{t.photosNone}</p>
      {:else if !photoCheck.done}
        <p>{t.photosChecking(prepared.media.length)}</p>
      {:else}
        <p>{t.photosReady(prepared.media.length - photoCheck.missing.length, size(photoCheck.bytes))}</p>
        {#if photoCheck.missing.length}
          <p class="warn">{t.photosMissing(photoCheck.missing.length)}</p>
          <ul class="missing">
            {#each photoCheck.missing.slice(0, 5) as p (p)}<li>{p}</li>{/each}
            {#if photoCheck.missing.length > 5}<li>…</li>{/if}
          </ul>
        {/if}
      {/if}
    {:else}
      <p class="hint">–</p>
    {/if}
  </section>

  <section>
    <fieldset>
      <legend>{tc.livingPeople}</legend>
      <label class="choice">
        <input type="radio" bind:group={living} value="anonymize" />
        <span>{te.livingAnonymize} <span class="hint">{te.livingAnonymizeHint}</span></span>
      </label>
      <label class="choice"><input type="radio" bind:group={living} value="remove" /> <span>{te.livingRemove}</span></label>
      <label class="choice"><input type="radio" bind:group={living} value="keep" /> <span>{te.livingKeep}</span></label>
      {#if living === "keep"}<p class="warn">{t.familyOnly}</p>{/if}
    </fieldset>
  </section>

  <section>
    <fieldset>
      <legend>{t.format}</legend>
      <label class="choice">
        <input type="radio" bind:group={format} value="zip" />
        <span>{t.formatZip} <span class="hint">{t.formatZipHint}</span></span>
      </label>
      <label class="choice">
        <input type="radio" bind:group={format} value="ged" />
        <span>{t.formatGed} <span class="hint">{t.formatGedHint}</span></span>
      </label>
      <label class="choice">
        <input type="radio" bind:group={format} value="gedzip" />
        <span>{t.formatGedzip} <span class="hint">{t.formatGedzipHint}</span></span>
      </label>
      <p class="tip"><Info size={16} /> <span>{t.stemmlyHint} <button class="link" onclick={openSend}>{t.stemmlyLink}</button></span></p>
    </fieldset>
  </section>

  <details open={moreOpen} ontoggle={(e) => (more = e.currentTarget.open)}>
    <summary><ChevronRight size={16} /> {te.more}</summary>
    <div class="more">
      <fieldset>
        <legend>{te.alsoRemove}</legend>
        <div class="checks">
          <label class="choice"><input type="checkbox" bind:checked={removeNotes} /> {i18n.t.common.notes}</label>
          <label class="choice"><input type="checkbox" bind:checked={removeSources} /> {tc.sources}</label>
          <label class="choice"><input type="checkbox" bind:checked={removeTasks} disabled={removeNotes} /> {t.removeTasks}</label>
        </div>
      </fieldset>
    </div>
  </details>

  {#snippet footer()}
    <button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={save} disabled={!canSave}><Download size={16} /> {t.save}</button>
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
  section,
  details {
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
  .modes {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
  }
  .root {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
  }
  .root .label {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .root .who {
    flex: 1;
    min-width: 10rem;
  }
  .scope {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 0.5rem 1rem;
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
  .muted {
    color: var(--muted);
  }
  .preview {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .warn {
    color: var(--warn-text);
    background: var(--warn-soft);
    border-radius: var(--r-md);
    padding: 0.4rem 0.6rem;
    font-size: var(--fs-sm);
  }
  .missing {
    margin: 0;
    padding-left: 1.5rem;
    font-size: var(--fs-sm);
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .tip {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .tip :global(svg) {
    flex-shrink: 0;
    margin-top: 0.15rem;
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
