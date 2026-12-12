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
    PARENTS_HEADING_DE,
    type ReportDoc,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { IS_DESKTOP, message, saveBinaryFile } from "../platform";
  import { reportToPdf } from "../report-pdf";
  import PersonPicker from "./PersonPicker.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import { filters } from "../filters.svelte";

  let { onClose }: { onClose: () => void } = $props();

  type Kind = "ancestors" | "descendants" | "family" | "list";
  const KIND_LABELS: Record<Kind, string> = {
    ancestors: "Ahnenliste (Kekulé)",
    descendants: "Nachkommenliste (d'Aboville)",
    family: "Familienblatt",
    list: "Personenliste (Filter)",
  };
  // svelte-ignore state_referenced_locally -- Vorbelegung mit dem aktiven Filter
  let listFilter = $state<string | null>(filters.activeId);

  let kind = $state<Kind>("ancestors");
  // svelte-ignore state_referenced_locally -- Startwert: geöffnete bzw. zentrale Person
  let personXref = $state<string | null>(app.detailXref ?? app.focusXref);
  let familyXref = $state<string | null>(null);
  let ancestorGens = $state(8);
  let descendantGens = $state(5);
  let withSources = $state(true);
  let withNotes = $state(false);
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
      return { xref: f.xref!, label: `mit ${sp ? nameOf(sp).full : "unbekannt"}` };
    });
    const several = m.parentFamiliesOf(person).length > 1;
    for (const pf of m.parentFamiliesOf(person)) {
      const parents = m.parentsIn(pf.fam);
      const heading = several || pf.pedi !== "birth" ? PARENTS_HEADING_DE[pf.pedi] : "Eltern";
      own.push({ xref: pf.fam.xref!, label: `${heading}: ${parents.map((p) => nameOf(p).full).join(" und ") || pf.fam.xref}` });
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
    const o = { sources: withSources, notes: withNotes };
    if (kind === "family") return familyXref ? familyGroupReport(m, familyXref, o) : null;
    if (kind === "list") {
      const f = filters.byId(listFilter);
      const xrefs = f ? filters.apply(f) : new Set(m.individuals.keys());
      return personListReport(m, xrefs, { ...o, title: f ? `Personenliste: ${f.name}` : "Personenliste" });
    }
    if (!personXref) return null;
    return kind === "ancestors"
      ? ancestorReport(m, personXref, { ...o, generations: ancestorGens })
      : descendantReport(m, personXref, { ...o, generations: descendantGens });
  });

  const fileBase = $derived(
    (doc?.title ?? "Bericht")
      .replace(/[^\p{L}\p{N}]+/gu, "_")
      .replace(/^_|_$/g, ""),
  );

  async function savePdf() {
    if (!doc) return;
    busy = true;
    try {
      const bytes = await reportToPdf(doc, `${doc.title} · erstellt ${new Date().toLocaleDateString("de-DE")}`);
      await saveBinaryFile(`${fileBase}.pdf`, bytes, "application/pdf", "PDF");
    } catch (e) {
      await message(`PDF konnte nicht erstellt werden: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && onClose()}
  onkeydown={(e) => e.key === "Escape" && !picking && onClose()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Berichte">
    <div class="head">
      <h2>Berichte</h2>
      <button class="close" onclick={onClose} title="Schließen">×</button>
    </div>

    <div class="options">
      <div class="kinds" role="radiogroup" aria-label="Bericht">
        {#each Object.entries(KIND_LABELS) as [k, label] (k)}
          <label><input type="radio" name="kind" value={k} bind:group={kind} /> {label}</label>
        {/each}
      </div>
      {#if kind === "list"}
        <div class="row"><span class="muted">Personen:</span> <FilterSelect bind:value={listFilter} /></div>
      {:else}
      <div class="row">
        <span class="muted">Person:</span>
        <strong>{person ? nameOf(person).full : "—"}</strong>
        {#if person}<span class="muted">{lifespanOf(person)}</span>{/if}
        <button onclick={() => (picking = true)}>ändern…</button>
      </div>
      {/if}
      {#if kind === "family"}
        <label class="row">
          Familie
          <select bind:value={familyXref} disabled={familyOptions.length === 0}>
            {#each familyOptions as f (f.xref)}<option value={f.xref}>{f.label}</option>{/each}
          </select>
          {#if familyOptions.length === 0}<span class="muted">keine Familie erfasst</span>{/if}
        </label>
      {:else if kind === "ancestors"}
        <label class="row">Generationen <input type="number" min="1" max="30" bind:value={ancestorGens} /></label>
      {:else if kind === "descendants"}
        <label class="row">Generationen <input type="number" min="1" max="30" bind:value={descendantGens} /></label>
      {/if}
      <div class="row checks">
        <label><input type="checkbox" bind:checked={withSources} /> Quellen als Fußnoten</label>
        <label><input type="checkbox" bind:checked={withNotes} /> Notizen</label>
        <label title="Wie beim Datenschutz-Export: Namen ohne Daten, Orte, Notizen"><input type="checkbox" bind:checked={anonymize} /> Lebende anonymisieren</label>
      </div>
    </div>

    <div class="preview report-print">
      {#if !doc}
        <p class="muted">Bitte eine Person{kind === "family" ? " mit Familie" : ""} wählen.</p>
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
          <h2>Quellen</h2>
          <ol class="footnotes">{#each doc.footnotes as f, i (i)}<li>{f}</li>{/each}</ol>
        {/if}
      {/if}
    </div>

    <div class="buttons">
      <span class="muted small">{doc ? `${doc.blocks.filter((b) => b.type === "entry").length} Einträge` : ""}</span>
      {#if !IS_DESKTOP}<button onclick={() => window.print()} disabled={!doc}>Drucken</button>{/if}
      <button class="primary" onclick={savePdf} disabled={!doc || busy}>{busy ? "Erstelle PDF…" : "PDF speichern"}</button>
    </div>
  </div>
</div>

{#if picking}
  <PersonPicker
    title="Person für den Bericht"
    allowCreate={false}
    onpick={(x) => {
      personXref = x;
      picking = false;
    }}
    oncancel={() => (picking = false)}
  />
{/if}

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
  }
  .dialog {
    width: 60rem;
    max-width: calc(100vw - 2rem);
    height: calc(100vh - 4rem);
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1.25rem 1.5rem;
    box-sizing: border-box;
  }
  .head {
    display: flex;
    align-items: center;
  }
  .head h2 {
    margin: 0;
    flex: 1;
    font-size: 1.1rem;
  }
  .close {
    border: none;
    background: none;
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
    color: var(--muted);
  }
  .options {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    padding: 0.6rem 0;
    border-bottom: 1px solid var(--border);
    font-size: 0.9rem;
  }
  .kinds,
  .checks {
    display: flex;
    gap: 1.2rem;
    flex-wrap: wrap;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .row input[type="number"] {
    width: 4rem;
    padding: 0.2rem 0.3rem;
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  select {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
  }
  .preview {
    flex: 1;
    overflow-y: auto;
    padding: 1rem 0.5rem;
    font-size: 0.92rem;
  }
  .preview h1 {
    font-size: 1.3rem;
    margin: 0 0 0.2rem;
  }
  .preview h2 {
    font-size: 1rem;
    margin: 1.1rem 0 0.4rem;
    border-bottom: 1px solid var(--border);
  }
  .subtitle {
    color: var(--muted);
    margin: 0 0 0.5rem;
    font-size: 0.85rem;
  }
  .entry {
    margin-bottom: 0.45rem;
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
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: 0.82rem;
  }
  table {
    border-collapse: collapse;
    font-size: 0.85rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.2rem 1rem 0.2rem 0;
    border-bottom: 1px solid var(--neutral);
  }
  .footnotes {
    font-size: 0.82rem;
    color: var(--muted);
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 0.5rem;
    padding-top: 0.6rem;
    border-top: 1px solid var(--border);
  }
  .buttons .small {
    margin-right: auto;
  }
  .primary {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
  }
  /* Drucken: nur die Vorschau */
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
    }
  }
</style>
