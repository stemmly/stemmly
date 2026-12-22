<script lang="ts">
  /**
   * Berichte (Plan 2.4): Ahnenliste nach Kekulé, Nachkommenliste nach
   * d'Aboville, Familienblatt — mit Vorschau, Druck und PDF. Lebende Personen
   * lassen sich vorher anonymisieren (wie beim Datenschutz-Export).
   */
  import {
    GedcomModel,
    ancestorReport,
    descendantReport,
    familyGroupReport,
    personListReport,
    lifespanOf,
    nameOf,
    parseGedcom,
    privatize,
    parentsHeadings,
    type ReportDoc,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { IS_DESKTOP, message, saveBinaryFile } from "../platform";
  import { reportToPdf } from "../report-pdf";
  import PersonPicker from "./PersonPicker.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import { filters } from "../filters.svelte";
  import { i18n } from "../i18n.svelte";
  import Download from "@lucide/svelte/icons/download";
  import Printer from "@lucide/svelte/icons/printer";
  import ScrollText from "@lucide/svelte/icons/scroll-text";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import CalendarDays from "@lucide/svelte/icons/calendar-days";
  import { ui } from "../ui.svelte";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";

  let { onClose }: { onClose: () => void } = $props();

  type Kind = "ancestors" | "descendants" | "family" | "list";
  const t = i18n.t.reportDialog;
  const tc = i18n.t.dialogsCommon;
  const KIND_LABELS: Record<Kind, string> = t.kinds;
  // svelte-ignore state_referenced_locally -- Vorbelegung mit dem aktiven Filter
  let listFilter = $state<string | null>(filters.activeId);

  let kind = $state<Kind>("ancestors");
  // svelte-ignore state_referenced_locally -- Startwert: geöffnete Person, sonst die Hauptperson
  let personXref = $state<string | null>(app.detailXref ?? app.homeXref() ?? app.focusXref);
  const homeXref = $derived(app.model ? app.homeXref() : null);
  let familyXref = $state<string | null>(null);
  let ancestorGens = $state(8);
  let descendantGens = $state(5);
  let withSources = $state(true);
  let withNotes = $state(false);
  let withStories = $state(true);
  let withEvidence = $state(false);
  let anonymize = $state(true);
  let picking = $state(false);
  let busy = $state(false);

  const person = $derived(personXref ? app.model?.individual(personXref) : undefined);
  /** Familien zur Auswahl: eigene Partnerfamilien und die Elternfamilie. */
  const familyOptions = $derived.by(() => {
    const m = app.model;
    if (!m || !person) return [];
    const own = m.familiesAsSpouse(person).map((f) => {
      const sp = m.spouseIn(f, person);
      return { xref: f.xref!, label: t.withSpouse(sp ? nameOf(sp).full : undefined) };
    });
    const several = m.parentFamiliesOf(person).length > 1;
    for (const pf of m.parentFamiliesOf(person)) {
      const parents = m.parentsIn(pf.fam);
      const heading = several || pf.pedi !== "birth" ? parentsHeadings()[pf.pedi] : i18n.t.common.parents;
      own.push({ xref: pf.fam.xref!, label: t.parentsOption(heading, parents.map((p) => nameOf(p).full), pf.fam.xref) });
    }
    return own;
  });
  $effect(() => {
    if (!familyOptions.some((f) => f.xref === familyXref)) familyXref = familyOptions[0]?.xref ?? null;
  });

  /** Modell für den Bericht, ggf. mit anonymisierten Lebenden. */
  const reportModel = $derived.by(() => {
    const m = app.model;
    if (!m) return null;
    if (!anonymize) return m;
    return new GedcomModel(parseGedcom(privatize(m, { living: "anonymize" }).text));
  });

  const doc: ReportDoc | null = $derived.by(() => {
    const m = reportModel;
    if (!m) return null;
    const o = { sources: withSources, notes: withNotes, stories: withStories };
    if (kind === "family") return familyXref ? familyGroupReport(m, familyXref, o) : null;
    if (kind === "list") {
      const f = filters.byId(listFilter);
      const xrefs = f ? filters.apply(f) : new Set(m.individuals.keys());
      return personListReport(m, xrefs, { ...o, title: t.listTitle(f?.name) });
    }
    if (!personXref) return null;
    return kind === "ancestors"
      ? ancestorReport(m, personXref, { ...o, evidence: withEvidence, generations: ancestorGens })
      : descendantReport(m, personXref, { ...o, generations: descendantGens });
  });

  const fileBase = $derived(
    (doc?.title ?? t.fileFallback)
      .replace(/[^\p{L}\p{N}]+/gu, "_")
      .replace(/^_|_$/g, ""),
  );

  async function savePdf() {
    if (!doc) return;
    busy = true;
    try {
      const bytes = await reportToPdf(doc, t.pdfFooter(doc.title, new Date().toLocaleDateString(i18n.intl)));
      await saveBinaryFile(`${fileBase}.pdf`, bytes, "application/pdf", "PDF");
    } catch (e) {
      await message(tc.pdfFailed(e instanceof Error ? e.message : String(e)));
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={t.title} onclose={onClose} size="xl">
  <div class="top">
  <div class="kinds" role="radiogroup" aria-label={t.kindLabel}>
    {#each Object.entries(KIND_LABELS) as [k, label] (k)}
      <label class="kind" class:active={kind === k}>
        <input type="radio" name="report-kind" value={k} bind:group={kind} />
        {label}
      </label>
    {/each}
  </div>
  <span class="extra">
    <button class="chronicle" title={i18n.t.calendarDialog.title} data-action="calendar" onclick={() => ui.open("calendar")}>
      <CalendarDays size={16} />{i18n.t.calendarDialog.openShort}
    </button>
    <button class="chronicle" title={i18n.t.chronicleDialog.openTitle} data-action="chronicle" onclick={() => ui.open("chronicle")}>
      <BookOpen size={16} />{i18n.t.chronicleDialog.open}
    </button>
  </span>
  </div>

  <div class="options">
    <div class="row">
      {#if kind === "list"}
        <span class="field"><span class="muted">{t.people}</span> <FilterSelect bind:value={listFilter} /></span>
      {:else}
        <span class="field">
          <span class="muted">{t.person}</span>
          <strong>{person ? nameOf(person).full : "—"}</strong>
          {#if person}<span class="muted">{lifespanOf(person)}</span>{/if}
          <button onclick={() => (picking = true)}>{i18n.t.common.change}</button>
          {#if homeXref && personXref !== homeXref}
            <button data-action="use-home" title={tc.useHomeTitle(nameOf(app.model!.individual(homeXref)!).full)} onclick={() => (personXref = homeXref)}>{tc.useHome}</button>
          {/if}
        </span>
      {/if}
      {#if kind === "family"}
        <label class="field">
          <span class="muted">{t.family}</span>
          <select bind:value={familyXref} disabled={familyOptions.length === 0}>
            {#each familyOptions as f (f.xref)}<option value={f.xref}>{f.label}</option>{/each}
          </select>
          {#if familyOptions.length === 0}<span class="muted">{t.noFamily}</span>{/if}
        </label>
      {:else if kind === "ancestors"}
        <label class="field">
          <span class="muted">{i18n.t.common.generations}</span>
          <input type="number" min="1" max="30" bind:value={ancestorGens} />
        </label>
      {:else if kind === "descendants"}
        <label class="field">
          <span class="muted">{i18n.t.common.generations}</span>
          <input type="number" min="1" max="30" bind:value={descendantGens} />
        </label>
      {/if}
    </div>
    <div class="row checks">
      <label><input type="checkbox" bind:checked={withSources} /> {t.sourcesAsFootnotes}</label>
      <label><input type="checkbox" bind:checked={withNotes} /> {i18n.t.common.notes}</label>
      <label><input type="checkbox" bind:checked={withStories} /> {i18n.t.common.stories}</label>
      {#if kind === "ancestors"}
        <label title={t.evidenceTitle}><input type="checkbox" bind:checked={withEvidence} data-option="evidence" /> {t.evidence}</label>
      {/if}
      <label title={t.anonymizeTitle}><input type="checkbox" bind:checked={anonymize} /> {t.anonymize}</label>
    </div>
  </div>

  <div class="preview report-print">
    {#if !doc}
      <EmptyState icon={ScrollText} title={t.emptyTitle} text={t.choosePerson(kind === "family")}>
        <button onclick={() => (picking = true)}>{t.pickPerson}</button>
      </EmptyState>
    {:else}
      <h1>{doc.title}</h1>
      {#if doc.subtitle}<p class="subtitle">{doc.subtitle}</p>{/if}
      {#each doc.blocks as b, i (i)}
        {#if b.type === "heading"}
          <h2>{b.text}</h2>
        {:else if b.type === "paragraph"}
          <p class:muted={b.muted}>{b.text}</p>
        {:else if b.type === "entry"}
          <div class="entry" class:muted={b.muted} style:margin-left="{(b.indent ?? 0) * 1.4}rem">
            <div><span class="label">{b.label ?? ""}</span> <strong>{b.title}</strong></div>
            {#if b.text}<div class="text">{b.text}</div>{/if}
            {#each b.notes ?? [] as n, j (j)}<div class="text note">{n}</div>{/each}
            {#each b.stories ?? [] as s, j (j)}
              <div class="text story"><strong>{s.title}</strong>{#if s.text}<br />{s.text}{/if}</div>
            {/each}
          </div>
        {:else if b.type === "table"}
          <table>
            <thead><tr>{#each b.head as h, j (j)}<th>{h}</th>{/each}</tr></thead>
            <tbody>
              {#each b.rows as r, j (j)}<tr>{#each r as c, k (k)}<td>{c}</td>{/each}</tr>{/each}
            </tbody>
          </table>
        {/if}
      {/each}
      {#if doc.footnotes.length}
        <h2>{tc.sources}</h2>
        <ol class="footnotes">{#each doc.footnotes as f, i (i)}<li>{f}</li>{/each}</ol>
      {/if}
    {/if}
  </div>

  {#snippet footer()}
    <span class="muted count">{doc ? t.entries(doc.blocks.filter((b) => b.type === "entry").length) : ""}</span>
    <span class="spacer"></span>
    {#if !IS_DESKTOP}
      <button onclick={() => window.print()} disabled={!doc}><Printer size={16} /> {t.print}</button>
    {/if}
    <button class="primary" onclick={savePdf} disabled={!doc || busy}>
      <Download size={16} />
      {busy ? tc.creatingPdf : tc.savePdf}
    </button>
  {/snippet}
</Dialog>

{#if picking}
  <PersonPicker
    title={t.pickerTitle}
    allowCreate={false}
    onpick={(x) => {
      personXref = x;
      picking = false;
    }}
    oncancel={() => (picking = false)}
  />
{/if}

<style>
  .extra {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .top {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    justify-content: space-between;
    align-items: center;
  }

  /* Berichtsart: Segmente mit echten Radiofeldern (Pfeiltasten wechseln) */
  .kinds {
    align-self: flex-start;
    display: inline-flex;
    flex-wrap: wrap;
    gap: 0.125rem;
    padding: 0.125rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel-2);
  }
  .kind {
    position: relative;
    padding: 0.3rem 0.75rem;
    border-radius: var(--r-sm);
    color: var(--muted);
    white-space: nowrap;
  }
  .kind:hover {
    background: var(--hover);
    color: var(--text);
  }
  .kind.active {
    background: var(--accent);
    color: var(--on-accent);
    font-weight: 600;
  }
  .kind input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }
  .kind:has(input:focus-visible) {
    box-shadow: var(--focus);
  }
  .options {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.5rem 1.5rem;
    flex-wrap: wrap;
    min-height: 2rem;
  }
  .field {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
  }
  .field input[type="number"] {
    width: 4.5rem;
  }
  .field select {
    max-width: 24rem;
  }
  .checks label {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  /* Vorschau: füllt die restliche Höhe und rollt für sich */
  .preview {
    flex: 1 1 100vh;
    min-height: 10rem;
    overflow-y: auto;
    padding: 1.25rem 1.5rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel-2);
  }
  .preview h1 {
    font-size: var(--fs-xl);
    margin: 0 0 0.25rem;
  }
  .preview h2 {
    font-size: var(--fs-lg);
    margin: 1.25rem 0 0.5rem;
    padding-bottom: 0.25rem;
    border-bottom: 1px solid var(--border);
  }
  .preview p {
    margin: 0 0 0.5rem;
  }
  .subtitle {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .entry {
    margin-bottom: 0.5rem;
    break-inside: avoid;
  }
  .label {
    display: inline-block;
    min-width: 2.5rem;
    color: var(--muted);
  }
  .text {
    margin-left: 2.8rem;
  }
  .note {
    font-style: italic;
    color: var(--muted);
  }
  table {
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  th,
  td {
    text-align: left;
    padding: 0.25rem 1rem 0.25rem 0;
    border-bottom: 1px solid var(--border);
  }
  .story {
    white-space: pre-line;
    margin-top: 0.35rem;
  }
  .footnotes {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .count {
    font-size: var(--fs-sm);
  }
  /* Drucken: nur die Vorschau, auch im Dunkelmodus dunkel auf hell */
  @media print {
    :global(body *) {
      visibility: hidden;
    }
    .report-print,
    .report-print :global(*) {
      visibility: visible;
    }
    .report-print {
      position: absolute;
      inset: 0;
      overflow: visible;
      border: none;
      border-radius: 0;
      color-scheme: light;
      --text: CanvasText;
      --muted: GrayText;
      --border: GrayText;
      color: CanvasText;
      background: Canvas;
    }
  }
</style>
