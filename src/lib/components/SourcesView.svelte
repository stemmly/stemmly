<script lang="ts">
  /**
   * Ansicht „Quellen“ (Plan 2.1): alle Quellen mit Suche, Bearbeiten,
   * Archiv-Verknüpfung, Fundstellen („zitiert bei …“), Löschen und
   * Zusammenführen doppelter Quellen. Für Leser nur lesend.
   */
  import {
    citationLabel,
    citationUses,
    createRepository,
    createSource,
    deleteSource,
    findDuplicateSources,
    linkRepository,
    listRepositories,
    listSources,
    mergeSources,
    setRepositoryFields,
    setSourceFields,
    sourceInfo,
    unlinkRepository,
    type SourceFields,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { ask } from "../platform";
  import { normalize } from "../util";

  let filter = $state("");
  let selected = $state<string | null>(null);
  let showDuplicates = $state(false);
  let newRepoName = $state("");

  const model = $derived(app.model);
  const sources = $derived(model ? listSources(model) : []);
  const uses = $derived(model ? citationUses(model) : new Map());
  const repositories = $derived(model ? listRepositories(model) : []);
  const duplicates = $derived(model ? findDuplicateSources(model) : []);
  const rows = $derived(
    sources.filter((s) => {
      const q = normalize(filter.trim());
      return !q || normalize(`${s.title} ${s.author ?? ""} ${s.abbreviation ?? ""}`).includes(q);
    }),
  );
  const current = $derived(
    model && selected && model.sources.has(selected) ? sourceInfo(model, model.sources.get(selected)!, uses) : null,
  );
  const currentUses = $derived(current ? (uses.get(current.xref) ?? []) : []);
  const ro = $derived(!app.canEdit);

  function setField(f: SourceFields) {
    const x = selected;
    if (!x) return;
    app.commit((m) => {
      const s = m.sources.get(x);
      if (s) setSourceFields(s, f);
    });
  }

  function addSource() {
    let xref = "";
    app.commit((m) => {
      xref = createSource(m, { title: "Neue Quelle" }).xref!;
    });
    selected = xref;
    filter = "";
  }

  async function removeSource() {
    if (!current) return;
    const n = currentUses.length;
    const text = n
      ? `„${current.title}“ wird ${n}-mal zitiert. Quelle und alle ${n} Zitate löschen?`
      : `Quelle „${current.title}“ löschen?`;
    if (!(await ask(text))) return;
    const x = current.xref;
    app.commit((m) => {
      deleteSource(m, x, true);
    });
    selected = null;
  }

  function linkRepo(repoXref: string) {
    const x = selected;
    if (!x || !repoXref) return;
    app.commit((m) => {
      const s = m.sources.get(x);
      if (s) linkRepository(s, repoXref);
    });
  }

  function newRepo() {
    const x = selected;
    const name = newRepoName.trim();
    if (!x || !name) return;
    app.commit((m) => {
      const repo = createRepository(m, { name });
      const s = m.sources.get(x);
      if (s) linkRepository(s, repo.xref!);
    });
    newRepoName = "";
  }

  function setCallNumber(repoXref: string, callNumber: string) {
    const x = selected;
    if (!x) return;
    app.commit((m) => {
      const s = m.sources.get(x);
      if (s) linkRepository(s, repoXref, callNumber);
    });
  }

  function unlinkRepo(repoXref: string) {
    const x = selected;
    if (!x) return;
    app.commit((m) => {
      const s = m.sources.get(x);
      if (s) unlinkRepository(s, repoXref);
    });
  }

  function renameRepo(repoXref: string, name: string) {
    app.commit((m) => {
      const r = m.repositories.get(repoXref);
      if (r) setRepositoryFields(r, { name });
    });
  }

  function merge(group: { xref: string }[]) {
    const [keep, ...drop] = group.map((s) => s.xref);
    app.commit((m) => {
      for (const d of drop) mergeSources(m, keep, d);
    });
    selected = keep;
  }
</script>

<div class="sources">
  <section class="list">
    <div class="bar">
      <input type="search" placeholder="Quellen filtern…" bind:value={filter} />
      {#if !ro}<button onclick={addSource}>+ Neue Quelle</button>{/if}
    </div>
    <p class="muted small">{sources.length} Quellen · {repositories.length} Archive</p>
    {#if duplicates.length > 0}
      <button class="dup-toggle" onclick={() => (showDuplicates = !showDuplicates)}>
        ⚠ {duplicates.length} mögliche doppelte Quelle{duplicates.length === 1 ? "" : "n"}
      </button>
      {#if showDuplicates}
        <ul class="dups">
          {#each duplicates as g (g[0].xref)}
            <li>
              <div><strong>{g[0].title}</strong>{#if g[0].author}<span class="muted"> · {g[0].author}</span>{/if}</div>
              <div class="muted small">{g.map((s) => `${s.xref} (${s.citationCount} Zitate)`).join(", ")}</div>
              {#if !ro}
                <button onclick={() => merge(g)} title="Zitate auf {g[0].xref} umhängen, Rest löschen">Zusammenführen</button>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
    <ul class="items">
      {#each rows as s (s.xref)}
        <li>
          <button class:active={selected === s.xref} onclick={() => (selected = s.xref)}>
            <span class="title">{s.title}</span>
            <span class="meta muted">{s.author ?? ""}</span>
            <span class="count" title="Anzahl Zitate">{s.citationCount}</span>
          </button>
        </li>
      {/each}
    </ul>
  </section>

  <section class="detail">
    {#if !current}
      <p class="muted empty">Quelle links auswählen{ro ? "" : " oder neu anlegen"}.</p>
    {:else}
      <div class="head">
        <h2>{current.title}</h2>
        <span class="muted">{current.xref}</span>
        {#if !ro}<button class="danger" onclick={removeSource}>Löschen</button>{/if}
      </div>
      <label>Titel<input type="text" value={current.title} disabled={ro} onchange={(e) => setField({ title: e.currentTarget.value })} /></label>
      <div class="two">
        <label>Autor / Herausgeber<input type="text" value={current.author ?? ""} disabled={ro} onchange={(e) => setField({ author: e.currentTarget.value })} /></label>
        <label>Kurztitel<input type="text" value={current.abbreviation ?? ""} disabled={ro} onchange={(e) => setField({ abbreviation: e.currentTarget.value })} /></label>
      </div>
      <label>Veröffentlichung<input type="text" value={current.publication ?? ""} disabled={ro} onchange={(e) => setField({ publication: e.currentTarget.value })} /></label>
      <label>Text / Beschreibung<textarea rows="3" value={current.text ?? ""} disabled={ro} onchange={(e) => setField({ text: e.currentTarget.value })}></textarea></label>

      <h3>Archive</h3>
      {#each current.repositories as r (r.xref)}
        <div class="repo">
          <input
            type="text"
            value={r.name ?? r.xref}
            disabled={ro}
            title="Name des Archivs (gilt für alle Quellen dieses Archivs)"
            onchange={(e) => renameRepo(r.xref, e.currentTarget.value)}
          />
          <input
            type="text"
            class="caln"
            placeholder="Signatur"
            value={r.callNumber ?? ""}
            disabled={ro}
            onchange={(e) => setCallNumber(r.xref, e.currentTarget.value)}
          />
          {#if !ro}<button class="x" title="Verknüpfung lösen" onclick={() => unlinkRepo(r.xref)}>×</button>{/if}
        </div>
      {/each}
      {#if !ro}
        <div class="repo add">
          <select onchange={(e) => (linkRepo(e.currentTarget.value), (e.currentTarget.value = ""))}>
            <option value="">Vorhandenes Archiv verknüpfen…</option>
            {#each repositories.filter((r) => !current?.repositories.some((c) => c.xref === r.xref)) as r (r.xref)}
              <option value={r.xref}>{r.name}</option>
            {/each}
          </select>
          <input type="text" placeholder="… oder neues Archiv" bind:value={newRepoName} onkeydown={(e) => e.key === "Enter" && newRepo()} />
          <button onclick={newRepo} disabled={!newRepoName.trim()}>+</button>
        </div>
      {/if}

      <h3>Zitiert bei ({currentUses.length})</h3>
      {#if currentUses.length === 0}
        <p class="muted small">Diese Quelle wird noch nirgends zitiert.</p>
      {:else}
        <ul class="uses">
          {#each currentUses as u (u.node)}
            <li>
              <button onclick={() => u.personXref && app.show(u.personXref)} disabled={!u.personXref}>
                {model ? citationLabel(model, u) : u.recordXref}
              </button>
              {#if u.page}<span class="muted small">{u.page}</span>{/if}
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
</div>

<style>
  .sources {
    height: 100%;
    display: grid;
    grid-template-columns: minmax(18rem, 26rem) 1fr;
    gap: 1rem;
    padding: 1rem;
    box-sizing: border-box;
  }
  section {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    overflow-y: auto;
    min-height: 0;
  }
  .list {
    display: flex;
    flex-direction: column;
    padding: 0.6rem;
  }
  .bar {
    display: flex;
    gap: 0.4rem;
  }
  .bar input {
    flex: 1;
    min-width: 0;
  }
  .items,
  .dups,
  .uses {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .items button {
    width: 100%;
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 0 0.5rem;
    text-align: left;
    border: none;
    background: none;
    padding: 0.35rem 0.4rem;
    border-radius: 6px;
    cursor: pointer;
  }
  .items button:hover {
    background: var(--accent-soft);
  }
  .items button.active {
    background: var(--accent);
    color: #fff;
  }
  .items button.active .muted {
    color: #e6f0ea;
  }
  .title {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .meta {
    grid-column: 1;
    font-size: 0.8rem;
  }
  .count {
    grid-row: 1 / span 2;
    grid-column: 2;
    align-self: center;
    font-size: 0.78rem;
    background: var(--neutral);
    color: var(--text);
    border-radius: 999px;
    padding: 0 0.45em;
  }
  .dup-toggle {
    margin: 0.2rem 0 0.4rem;
    background: #fff4d6;
    border-color: #e6c96b;
    font-size: 0.85rem;
  }
  .dups li {
    border: 1px solid #e6c96b;
    border-radius: 6px;
    padding: 0.4rem;
    margin-bottom: 0.4rem;
    font-size: 0.85rem;
  }
  .dups button {
    margin-top: 0.3rem;
    font-size: 0.8rem;
  }
  .detail {
    padding: 1rem 1.25rem;
  }
  .empty {
    margin-top: 2rem;
    text-align: center;
  }
  .head {
    display: flex;
    align-items: baseline;
    gap: 0.75rem;
  }
  .head h2 {
    margin: 0 0 0.75rem;
    font-size: 1.15rem;
    flex: 1;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    font-size: 0.8rem;
    color: var(--muted);
    margin-bottom: 0.5rem;
  }
  label input,
  label textarea {
    font: inherit;
    font-size: 0.95rem;
    color: var(--text);
  }
  textarea {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.35rem 0.6rem;
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.75rem;
  }
  h3 {
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
    margin: 1.2rem 0 0.4rem;
  }
  .repo {
    display: flex;
    gap: 0.4rem;
    margin-bottom: 0.35rem;
  }
  .repo input {
    flex: 1;
    min-width: 0;
  }
  .repo .caln {
    flex: 0 0 9rem;
  }
  .repo select {
    flex: 1;
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
  }
  .uses li {
    display: flex;
    gap: 0.6rem;
    align-items: baseline;
    padding: 0.2rem 0;
    border-bottom: 1px solid var(--neutral);
  }
  .uses button {
    border: none;
    background: none;
    padding: 0;
    color: var(--accent);
    cursor: pointer;
    text-align: left;
  }
  .x {
    border: none;
    background: none;
    color: var(--muted);
    font-size: 1rem;
  }
  .danger {
    color: #9b1c15;
  }
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: 0.82rem;
  }
</style>
