<script lang="ts">
  /**
   * Zitate eines Knotens (Person, Familie oder Ereignis) bearbeiten:
   * Fundstelle, Vertrauensstufe, Datum des Eintrags, Transkription.
   * „+ Quelle“ wählt eine vorhandene Quelle oder legt eine neue an.
   */
  import {
    qualityLabels,
    addCitation,
    citationsOf,
    createSource,
    listSources,
    removeCitation,
    setCitationFields,
    type CitationFields,
    type GedcomNode,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { normalize } from "../util";
  import DateInput from "./DateInput.svelte";
  import { i18n } from "../i18n.svelte";

  let {
    /** Liefert den Knoten im aktuellen Modell (nach jedem Commit neu). */
    target,
    label = i18n.t.citationEditor.sources,
  }: { target: () => GedcomNode | undefined; label?: string } = $props();

  const node = $derived(app.model ? target() : undefined);
  const citations = $derived(app.model && node ? citationsOf(app.model, node) : []);
  let open = $state(false);
  let picking = $state(false);
  let query = $state("");

  const sources = $derived(picking && app.model ? listSources(app.model) : []);
  const matches = $derived(
    sources.filter((s) => !query.trim() || normalize(`${s.title} ${s.author ?? ""}`).includes(normalize(query.trim()))).slice(0, 30),
  );

  function update(cit: GedcomNode, f: CitationFields) {
    app.commit(() => setCitationFields(cit, f));
  }

  function remove(cit: GedcomNode) {
    app.commit(() => {
      const n = target();
      if (n) removeCitation(n, cit);
    });
  }

  function pick(sourceXref: string) {
    app.commit(() => {
      const n = target();
      if (n) addCitation(n, sourceXref, { quality: "" });
    });
    picking = false;
    query = "";
    open = true;
  }

  function createAndPick() {
    const title = query.trim();
    if (!title) return;
    let xref = "";
    app.commit((m) => {
      xref = createSource(m, { title }).xref!;
      const n = target();
      if (n) addCitation(n, xref);
    });
    picking = false;
    query = "";
    open = true;
  }
</script>

<div class="citations">
  <div class="row-head">
    <button class="toggle" onclick={() => (open = !open)} aria-expanded={open}>
      {open ? "▾" : "▸"} {label} ({citations.length})
    </button>
    <button class="add" onclick={() => ((picking = !picking), (open = true))}>{i18n.t.citationEditor.addSource}</button>
  </div>

  {#if picking}
    <div class="picker">
      <!-- svelte-ignore a11y_autofocus -->
      <input type="search" placeholder={i18n.t.citationEditor.searchPlaceholder} bind:value={query} autofocus />
      <ul>
        {#each matches as s (s.xref)}
          <li>
            <button onclick={() => pick(s.xref)}>
              {s.title}
              {#if s.author}<span class="muted">· {s.author}</span>{/if}
              <span class="muted">({s.citationCount})</span>
            </button>
          </li>
        {/each}
        {#if query.trim()}
          <li><button class="new" onclick={createAndPick}>{i18n.t.citationEditor.newSource(query.trim())}</button></li>
        {/if}
      </ul>
    </div>
  {/if}

  {#if open}
    {#each citations as c (c.node)}
      <div class="cit">
        <div class="cit-head">
          <strong>{c.sourceTitle ?? c.sourceXref ?? i18n.t.citationEditor.source}</strong>
          <button class="x" title={i18n.t.citationEditor.removeCitation} onclick={() => remove(c.node)}>×</button>
        </div>
        <div class="row">
          <input
            type="text"
            placeholder={i18n.t.citationEditor.pagePlaceholder}
            value={c.page ?? ""}
            onchange={(e) => update(c.node, { page: e.currentTarget.value })}
          />
          <select
            value={c.quality ?? ""}
            title={c.quality ? qualityLabels()[c.quality]?.hint : i18n.t.citationEditor.qualityTitle}
            onchange={(e) => update(c.node, { quality: e.currentTarget.value })}
          >
            <option value="">{i18n.t.citationEditor.qualityNone}</option>
            {#each Object.entries(qualityLabels()) as [q, l] (q)}
              <option value={q} title={l.hint}>{l.label}</option>
            {/each}
          </select>
        </div>
        <DateInput
          value={c.date}
          placeholder={i18n.t.citationEditor.datePlaceholder}
          oncommit={(date) => update(c.node, { date })}
        />
        <textarea
          rows="2"
          placeholder={i18n.t.citationEditor.textPlaceholder}
          value={c.text ?? ""}
          onchange={(e) => update(c.node, { text: e.currentTarget.value })}
        ></textarea>
      </div>
    {/each}
  {/if}
</div>

<style>
  .citations {
    margin-top: 0.2rem;
    font-size: 0.88rem;
  }
  .row-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
  }
  .toggle,
  .add {
    border: none;
    background: none;
    padding: 0.1rem 0;
    color: var(--muted);
    font-size: 0.82rem;
    cursor: pointer;
  }
  .add {
    color: var(--accent);
  }
  .picker {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.4rem;
    margin: 0.2rem 0 0.4rem;
    background: var(--panel);
  }
  .picker input {
    width: 100%;
    box-sizing: border-box;
  }
  .picker ul {
    list-style: none;
    margin: 0.3rem 0 0;
    padding: 0;
    max-height: 12rem;
    overflow-y: auto;
  }
  .picker li button {
    width: 100%;
    text-align: left;
    border: none;
    background: none;
    padding: 0.25rem 0.3rem;
    border-radius: 4px;
    cursor: pointer;
    font-size: 0.85rem;
  }
  .picker li button:hover {
    background: var(--accent-soft);
  }
  .picker .new {
    color: var(--accent);
    font-weight: 600;
  }
  .cit {
    border-left: 3px solid var(--accent-soft);
    padding: 0.2rem 0 0.3rem 0.5rem;
    margin: 0.3rem 0;
  }
  .cit-head {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.5rem;
  }
  .row {
    display: flex;
    gap: 0.3rem;
    margin: 0.25rem 0;
  }
  .row input {
    flex: 1;
    min-width: 0;
  }
  select {
    font: inherit;
    font-size: 0.82rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    font-size: 0.85rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.3rem;
  }
  .x {
    border: none;
    background: none;
    color: var(--muted);
    cursor: pointer;
    font-size: 1rem;
    line-height: 1;
  }
  .x:hover {
    color: #b3261e;
  }
  .muted {
    color: var(--muted);
  }
</style>
