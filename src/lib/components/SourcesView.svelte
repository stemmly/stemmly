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
    linkMedia,
    mediaOf,
    MediaOrder,
    mergeSources,
    removeChild as removeNode,
    setRepositoryFields,
    setSourceFields,
    sourceInfo,
    unlinkRepository,
    type CitationUse,
    type SourceFields,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { mediaRulesActive } from "../media-order.svelte";
  import { treeSettings } from "../settings.svelte";
  import { ask } from "../platform";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import EvidenceList from "./EvidenceList.svelte";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import Plus from "@lucide/svelte/icons/plus";
  import SearchX from "@lucide/svelte/icons/search-x";
  import Trash from "@lucide/svelte/icons/trash";
  import TriangleExclamationPoint from "@lucide/svelte/icons/triangle-exclamation-point";
  import X from "@lucide/svelte/icons/x";

  let filter = $state("");
  let selected = $state<string | null>(null);
  let showDuplicates = $state(false);
  let newRepoName = $state("");

  const model = $derived(app.model);
  const sources = $derived(model ? listSources(model) : []);
  const uses = $derived(model ? citationUses(model) : new Map<string, CitationUse[]>());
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
  /** Dateien an der Quelle selbst (z. B. Titelblatt des Kirchenbuchs), nicht an ihren Zitaten. */
  const currentMedia = $derived(model && current ? mediaOf(current.node, model) : []);

  /** Ablageregel (nur Desktop, wenn eingeschaltet): Vorschläge für Ordner und Kurzname ohne die hinterlegten Angaben. */
  const order = $derived(!ro && model && mediaRulesActive() ? new MediaOrder(model, treeSettings.data.media) : null);
  const suggested = $derived(current ? order?.suggestSource(current.xref) : undefined);

  function setPlace(xref: string, field: "folder" | "short", input: HTMLInputElement) {
    const rules = treeSettings.data.media;
    void treeSettings.update({ media: { ...rules, sources: { ...rules.sources, [xref]: { ...rules.sources[xref], [field]: input.value } } } });
    // bereinigte Fassung zeigen, auch wenn sie dem bisherigen Wert gleicht
    input.value = treeSettings.data.media.sources[xref]?.[field] ?? "";
  }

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
      xref = createSource(m, { title: i18n.t.sourcesView.newSourceTitle }).xref!;
    });
    selected = xref;
    filter = "";
  }

  async function removeSource() {
    if (!current) return;
    const n = currentUses.length;
    const text = n
      ? i18n.t.sourcesView.confirmDeleteCited(current.title, n)
      : i18n.t.sourcesView.confirmDelete(current.title);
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
    }, true);
    selected = keep;
  }
</script>

{#if sources.length === 0}
  <div class="sources none">
    <section>
      <EmptyState icon={BookOpen} title={i18n.t.sourcesView.emptyTitle} text={i18n.t.sourcesView.emptyText}>
        {#if !ro}<button class="primary" onclick={addSource}><Plus size={16} />{i18n.t.sourcesView.addSource}</button>{/if}
      </EmptyState>
    </section>
  </div>
{:else}
  <div class="sources">
    <section class="list">
      <div class="bar">
        <input
          type="search"
          placeholder={i18n.t.sourcesView.filterPlaceholder}
          aria-label={i18n.t.sourcesView.filterLabel}
          bind:value={filter}
        />
        {#if !ro}<button class="primary" onclick={addSource}><Plus size={16} />{i18n.t.sourcesView.addSource}</button>{/if}
      </div>
      <p class="summary">{i18n.t.sourcesView.summary(sources.length, repositories.length)}</p>
      <div class="scroll">
      {#if duplicates.length > 0}
        <button class="dup-toggle" aria-expanded={showDuplicates} onclick={() => (showDuplicates = !showDuplicates)}>
          <TriangleExclamationPoint size={15} />
          <span class="grow">{i18n.t.sourcesView.possibleDuplicates(duplicates.length)}</span>
          {#if showDuplicates}<ChevronDown size={15} />{:else}<ChevronRight size={15} />{/if}
        </button>
        {#if showDuplicates}
          <ul class="dups">
            {#each duplicates as g (g[0].xref)}
              <li>
                <div class="dup-title" title={g[0].title}>{g[0].title}</div>
                {#if g[0].author}<div class="muted small">{g[0].author}</div>{/if}
                <div class="muted small">{g.map((s) => i18n.t.sourcesView.duplicateEntry(s.xref, s.citationCount)).join(", ")}</div>
                {#if !ro}
                  <button onclick={() => merge(g)} title={i18n.t.sourcesView.mergeTitle(g[0].xref)}>{i18n.t.sourcesView.merge}</button>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      {/if}
      {#if rows.length === 0}
        <EmptyState compact icon={SearchX} title={i18n.t.sourcesView.noMatches} text={i18n.t.sourcesView.noMatchesText}>
          <button onclick={() => (filter = "")}>{i18n.t.sourcesView.clearFilter}</button>
        </EmptyState>
      {:else}
        <ul class="items">
          {#each rows as s (s.xref)}
            <li>
              <button
                class:selected={selected === s.xref}
                aria-current={selected === s.xref ? "true" : undefined}
                title={s.title}
                onclick={() => (selected = s.xref)}
              >
                <span class="title">{s.title}</span>
                <span class="meta">{s.author ?? ""}</span>
                <span class="count" title={i18n.t.sourcesView.citationCountTitle}>{s.citationCount}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      </div>
    </section>

    <section class="detail">
      {#if !current}
        <EmptyState icon={BookOpen} title={i18n.t.sourcesView.selectTitle} text={i18n.t.sourcesView.selectHint(ro)} />
      {:else}
        <div class="head">
          <div class="titles">
            <h2 title={current.title}>{current.title}</h2>
            <span class="xref">{current.xref}</span>
          </div>
          {#if !ro}<button class="danger" onclick={removeSource}><Trash size={16} />{i18n.t.common.delete}</button>{/if}
        </div>
        <label>{i18n.t.sourcesView.fieldTitle}<input type="text" value={current.title} disabled={ro} onchange={(e) => setField({ title: e.currentTarget.value })} /></label>
        <div class="two">
          <label>{i18n.t.sourcesView.fieldAuthor}<input type="text" value={current.author ?? ""} disabled={ro} onchange={(e) => setField({ author: e.currentTarget.value })} /></label>
          <label>{i18n.t.sourcesView.fieldAbbreviation}<input type="text" value={current.abbreviation ?? ""} disabled={ro} onchange={(e) => setField({ abbreviation: e.currentTarget.value })} /></label>
        </div>
        <label>{i18n.t.sourcesView.fieldPublication}<input type="text" value={current.publication ?? ""} disabled={ro} onchange={(e) => setField({ publication: e.currentTarget.value })} /></label>
        <label>{i18n.t.sourcesView.fieldText}<textarea rows="3" value={current.text ?? ""} disabled={ro} onchange={(e) => setField({ text: e.currentTarget.value })}></textarea></label>

        <h3>{i18n.t.sourcesView.repositories}</h3>
        {#each current.repositories as r (r.xref)}
          <div class="repo">
            <input
              type="text"
              value={r.name ?? r.xref}
              disabled={ro}
              title={i18n.t.sourcesView.repositoryNameTitle}
              aria-label={i18n.t.sourcesView.repositoryName}
              onchange={(e) => renameRepo(r.xref, e.currentTarget.value)}
            />
            <input
              type="text"
              class="caln"
              placeholder={i18n.t.sourcesView.callNumber}
              aria-label={i18n.t.sourcesView.callNumber}
              value={r.callNumber ?? ""}
              disabled={ro}
              onchange={(e) => setCallNumber(r.xref, e.currentTarget.value)}
            />
            {#if !ro}
              <button class="ghost icon" title={i18n.t.sourcesView.unlinkTitle} aria-label={i18n.t.sourcesView.unlinkTitle} onclick={() => unlinkRepo(r.xref)}>
                <X size={16} />
              </button>
            {/if}
          </div>
        {/each}
        {#if !ro}
          <div class="repo add">
            <select aria-label={i18n.t.sourcesView.linkExisting} onchange={(e) => (linkRepo(e.currentTarget.value), (e.currentTarget.value = ""))}>
              <option value="">{i18n.t.sourcesView.linkExisting}</option>
              {#each repositories.filter((r) => !current?.repositories.some((c) => c.xref === r.xref)) as r (r.xref)}
                <option value={r.xref}>{r.name}</option>
              {/each}
            </select>
            <span class="new">
              <input
                type="text"
                placeholder={i18n.t.sourcesView.newRepositoryPlaceholder}
                aria-label={i18n.t.sourcesView.newRepositoryLabel}
                bind:value={newRepoName}
                onkeydown={(e) => e.key === "Enter" && newRepo()}
              />
              <button class="icon" title={i18n.t.sourcesView.addRepository} aria-label={i18n.t.sourcesView.addRepository} onclick={newRepo} disabled={!newRepoName.trim()}>
                <Plus size={16} />
              </button>
            </span>
          </div>
        {/if}

        {#if !ro || currentMedia.length > 0}
          <h3>{i18n.t.sourcesView.files}</h3>
          {#if order && suggested}
            {@const x = current.xref}
            {@const own = treeSettings.data.media.sources[x]}
            <div class="two" data-source-place>
              <label>
                {i18n.t.mediaRules.sourceFolder}
                <input type="text" value={own?.folder ?? ""} placeholder={suggested.folder} title={i18n.t.mediaRules.sourceFolderTitle} data-field="source-folder" onchange={(e) => setPlace(x, "folder", e.currentTarget)} />
              </label>
              <label>
                {i18n.t.mediaRules.sourceShort}
                <input type="text" value={own?.short ?? ""} placeholder={suggested.short} title={i18n.t.mediaRules.sourceShortTitle} data-field="source-short" onchange={(e) => setPlace(x, "short", e.currentTarget)} />
              </label>
            </div>
          {/if}
          <EvidenceList
            media={currentMedia}
            at={() => current?.node}
            prefer={() => currentUses.flatMap((u) => (model ? mediaOf(u.node, model).map((m) => m.url) : []))}
            describe={{ source: current.title, text: current.text }}
            onadd={(files) => {
              const x = current!.xref;
              app.commit((m) => {
                const s = m.sources.get(x);
                if (s) for (const f of files) linkMedia(m, s, f.url, { title: f.title });
              });
            }}
            onremove={(m) => {
              const s = current!.node;
              app.commit(() => removeNode(s, m.node));
            }}
          />
        {/if}

        <h3>{i18n.t.sourcesView.citedBy(currentUses.length)}</h3>
        {#if currentUses.length === 0}
          <p class="muted small">{i18n.t.sourcesView.notCited}</p>
        {:else}
          <ul class="uses">
            {#each currentUses as u (u.node)}
              <li>
                <button class="link" onclick={() => u.personXref && app.show(u.personXref)} disabled={!u.personXref}>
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
{/if}

<style>
  .sources {
    height: 100%;
    display: grid;
    grid-template-columns: minmax(18rem, 26rem) 1fr;
    gap: 1rem;
    padding: 1rem;
  }
  .sources.none {
    grid-template-columns: 1fr;
  }
  section {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    overflow-y: auto;
    min-height: 0;
    min-width: 0;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem 0.75rem 0;
    overflow: hidden;
  }
  /* Suche bleibt stehen, die Liste rollt */
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: 0 -0.25rem;
    padding: 0.25rem 0.25rem 0.75rem;
  }
  .bar {
    display: flex;
    gap: 0.5rem;
  }
  .bar input {
    flex: 1;
    min-width: 0;
  }
  .bar button {
    white-space: nowrap;
  }
  .summary {
    margin: 0;
    padding: 0 0.25rem;
    color: var(--muted);
    font-size: var(--fs-sm);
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
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 0 0.5rem;
    text-align: left;
    border: none;
    background: none;
    padding: 0.4rem 0.5rem;
    border-radius: var(--r-md);
  }
  .items button:hover {
    background: var(--hover);
  }
  .items button.selected,
  .items button.selected:hover {
    background: var(--accent-soft);
  }
  .title {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .items button.selected .title {
    color: var(--accent-text);
  }
  .meta {
    grid-column: 1;
    min-height: 1.2em;
    font-size: var(--fs-sm);
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .count {
    grid-row: 1 / span 2;
    grid-column: 2;
    align-self: center;
    min-width: 1.6em;
    text-align: center;
    font-size: var(--fs-xs);
    font-weight: 600;
    background: var(--hover);
    color: var(--muted);
    border-radius: 999px;
    padding: 0.05rem 0.45em;
  }
  .items button.selected .count,
  .items button:hover .count {
    background: var(--panel);
  }
  .dup-toggle {
    width: 100%;
    text-align: left;
    background: var(--warn-soft);
    border-color: var(--warn-border);
    color: var(--warn-text);
    font-size: var(--fs-sm);
  }
  .dup-toggle:hover:not(:disabled) {
    background: var(--warn-soft);
    border-color: var(--warn-text);
  }
  .grow {
    flex: 1;
  }
  .dups {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .dups li {
    border: 1px solid var(--warn-border);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
    font-size: var(--fs-sm);
  }
  .dup-title {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dups button {
    margin-top: 0.5rem;
    font-size: var(--fs-sm);
    padding: 0.25rem 0.6rem;
  }
  .detail {
    padding: 1rem 1.25rem 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .head {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
  }
  .titles {
    flex: 1;
    min-width: 0;
  }
  .head h2 {
    margin: 0;
    font-size: var(--fs-xl);
    overflow-wrap: anywhere;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .xref {
    color: var(--faint);
    font-size: var(--fs-xs);
    font-family: var(--font-mono);
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  label input,
  label textarea {
    width: 100%;
    min-width: 0;
  }
  textarea {
    resize: vertical;
  }
  .two {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
    gap: 0.75rem;
  }
  h3 {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    margin: 0.75rem 0 0;
  }
  .repo {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .repo input,
  .repo select {
    flex: 1 1 10rem;
    min-width: 0;
  }
  .repo .new {
    flex: 1 1 12rem;
    min-width: 0;
    display: flex;
    gap: 0.5rem;
  }
  .repo .caln {
    flex: 0 0 9rem;
  }
  .uses li {
    display: flex;
    gap: 0.75rem;
    align-items: baseline;
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--border);
  }
  .uses li:last-child {
    border-bottom: none;
  }
  .uses button {
    text-align: left;
    text-decoration: none;
  }
  .uses button:hover:not(:disabled) {
    text-decoration: underline;
  }
  .uses button:disabled {
    color: var(--text);
    opacity: 1;
  }
  .muted {
    margin: 0;
  }
  .small {
    font-size: var(--fs-sm);
  }
</style>
