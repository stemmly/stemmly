<script lang="ts">
  /**
   * Zitate eines Knotens (Person, Familie oder Ereignis) bearbeiten:
   * Fundstelle, Vertrauensstufe, Datum des Eintrags, Transkription.
   * „Quelle“ (Plus) wählt eine vorhandene Quelle oder legt eine neue an.
   */
  import {
    citationRating,
    qualityLabels,
    addCitation,
    citationsOf,
    citationUses,
    mediaOf,
    createSource,
    linkMedia,
    removeChild as removeNode,
    listSources,
    removeCitation,
    setCitationFields,
    type CitationFields,
    type GedcomNode,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { normalize } from "../util";
  import DateInput from "./DateInput.svelte";
  import EvidenceList from "./EvidenceList.svelte";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Plus from "@lucide/svelte/icons/plus";
  import X from "@lucide/svelte/icons/x";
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

  /**
   * Belege anhängen. Zwischen Klick und Dateiauswahl kann der Baum neu
   * aufgebaut worden sein (Rückgängig), deshalb das Zitat über seine Stelle suchen.
   */
  function addEvidence(index: number, sourceXref: string | undefined, files: { url: string; title?: string }[]) {
    app.commit((m) => {
      const n = target();
      const cit = n && citationsOf(m, n)[index];
      if (!cit || cit.sourceXref !== sourceXref) return;
      for (const f of files) linkMedia(m, cit.node, f.url, { title: f.title });
    });
  }

  /** Dateien, die schon an anderen Zitaten derselben Quelle oder an ihr selbst hängen. */
  function filesOfSource(sourceXref: string | undefined): string[] {
    const m = app.model;
    const src = sourceXref ? m?.sources.get(sourceXref) : undefined;
    if (!m || !src) return [];
    const cited = (citationUses(m).get(sourceXref!) ?? []).flatMap((u) => mediaOf(u.node, m));
    return [...cited, ...mediaOf(src, m)].map((f) => f.url);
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
    {#if citations.length > 0}
      <button class="toggle ghost" onclick={() => (open = !open)} aria-expanded={open}>
        {#if open}<ChevronDown size={14} />{:else}<ChevronRight size={14} />{/if}
        {label} ({citations.length})
      </button>
    {:else}
      <span class="toggle none">{label} (0)</span>
    {/if}
    <button class="add ghost" onclick={() => ((picking = !picking), (open = true))} aria-expanded={picking}>
      <Plus size={14} />
      {i18n.t.citationEditor.addSource}
    </button>
  </div>

  {#if picking}
    <div class="picker">
      <!-- svelte-ignore a11y_autofocus -->
      <input
        type="search"
        placeholder={i18n.t.citationEditor.searchPlaceholder}
        aria-label={i18n.t.citationEditor.searchPlaceholder}
        bind:value={query}
        autofocus
      />
      {#if matches.length > 0 || query.trim()}
        <ul>
          {#each matches as s (s.xref)}
            <li>
              <button class="ghost" onclick={() => pick(s.xref)}>
                {s.title}
                <span class="muted">{#if s.author}· {s.author}{/if} ({s.citationCount})</span>
              </button>
            </li>
          {/each}
          {#if query.trim()}
            <li>
              <button class="ghost new" onclick={createAndPick}>
                <Plus size={14} />
                {i18n.t.citationEditor.newSource(query.trim())}
              </button>
            </li>
          {/if}
        </ul>
      {:else}
        <p class="empty">{i18n.t.citationEditor.noSources}</p>
      {/if}
    </div>
  {/if}

  {#if open}
    {#each citations as c, i (c.node)}
      {@const title = c.sourceTitle ?? c.sourceXref ?? i18n.t.citationEditor.source}
      <div class="cit">
        <div class="cit-head">
          <strong>{title}</strong>
          <button
            class="ghost icon danger quiet"
            title={i18n.t.citationEditor.removeCitation}
            aria-label={i18n.t.citationEditor.removeCitationNamed(title)}
            onclick={() => remove(c.node)}
          >
            <X size={15} />
          </button>
        </div>
        <input
          type="text"
          placeholder={i18n.t.citationEditor.pagePlaceholder}
          aria-label={i18n.t.citationEditor.pagePlaceholder}
          value={c.page ?? ""}
          onchange={(e) => update(c.node, { page: e.currentTarget.value })}
        />
        <div class="row">
          <DateInput
            value={c.date}
            placeholder={i18n.t.citationEditor.datePlaceholder}
            label={i18n.t.citationEditor.datePlaceholder}
            oncommit={(date) => update(c.node, { date })}
          />
          <select
            value={c.quality ?? ""}
            title={c.quality ? qualityLabels()[c.quality]?.hint : i18n.t.citationEditor.qualityTitle}
            aria-label={i18n.t.citationEditor.qualityTitle}
            onchange={(e) => update(c.node, { quality: e.currentTarget.value })}
          >
            <option value="">{i18n.t.citationEditor.qualityNone}</option>
            {#each Object.entries(qualityLabels()) as [q, l] (q)}
              <option value={q} title={l.hint}>{l.label}</option>
            {/each}
          </select>
        </div>
        {#if c.foreignTree}<p class="muted small" data-foreign-tree>{citationRating(c)?.label}: {citationRating(c)?.hint}.</p>{/if}
        <textarea
          rows="2"
          placeholder={i18n.t.citationEditor.textPlaceholder}
          aria-label={i18n.t.citationEditor.textPlaceholder}
          value={c.text ?? ""}
          onchange={(e) => update(c.node, { text: e.currentTarget.value })}
        ></textarea>
        <EvidenceList
          media={c.media}
          at={() => c.node}
          prefer={() => filesOfSource(c.sourceXref)}
          describe={{ source: title, page: c.page, rating: citationRating(c)?.label, date: c.date, text: c.text, note: c.note, cited: true }}
          onadd={(files) => addEvidence(i, c.sourceXref, files)}
          onremove={(m) => app.commit(() => removeNode(c.node, m.node))}
        />
      </div>
    {/each}
  {/if}
</div>

<style>
  .citations {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    font-size: var(--fs-sm);
  }

  .row-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    /* die randlosen Knöpfe schließen bündig mit den Feldern darüber ab */
    margin: 0 -0.5rem;
  }

  .toggle,
  .add {
    font-size: var(--fs-sm);
    color: var(--muted);
    padding: 0.25rem 0.5rem;
  }

  .toggle.none {
    display: inline-block;
    line-height: 1.3;
    border: 1px solid transparent;
  }

  .add:hover:not(:disabled) {
    color: var(--accent-text);
  }

  .picker {
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.5rem;
    background: var(--panel);
  }

  /* Abstand zum Kartenrand, wenn unter der Knopfzeile noch etwas folgt */
  .picker:last-child,
  .cit:last-child {
    margin-bottom: 0.5rem;
  }

  .picker input {
    width: 100%;
  }

  .picker ul {
    list-style: none;
    margin: 0.5rem 0 0;
    padding: 0;
    max-height: 12rem;
    overflow-y: auto;
  }

  .picker li button {
    width: 100%;
    text-align: left;
    padding: 0.25rem 0.5rem;
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }

  .picker li button.new {
    color: var(--accent-text);
    font-weight: 600;
  }

  .empty {
    margin: 0.5rem 0 0;
    color: var(--muted);
  }

  .cit {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    border-left: 3px solid var(--accent-soft);
    padding: 0 0 0.25rem 0.75rem;
  }

  .cit-head {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.5rem;
    margin: -0.25rem -0.5rem -0.25rem 0;
  }

  .cit-head strong {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .cit > input {
    width: 100%;
  }

  /* Datumsfeld zeigt darunter Vorschau/Fehler — Auswahl oben ausrichten */
  .row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .row select {
    flex-shrink: 0;
    max-width: 50%;
  }

  textarea {
    width: 100%;
    resize: vertical;
  }

  .quiet {
    color: var(--muted);
  }

  .quiet:hover:not(:disabled) {
    color: var(--danger-text);
  }
</style>
