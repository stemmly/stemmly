<script lang="ts">
  /**
   * Orte bereinigen: Schreibweisen vereinheitlichen, umbenennen und
   * Koordinaten setzen (Vorschläge aus dem Offline-Ortsverzeichnis).
   * Alle Änderungen sind rückgängig machbar und werden mit „Speichern" in die
   * GEDCOM-Datei geschrieben (PLAC/MAP/LATI/LONG).
   */
  import { app } from "../state.svelte";
  import { analysis } from "../analysis.svelte";
  import {
    eventLabel,
    geocodePlaces,
    historicDuplicates,
    historicNamesIn,
    placeForm,
    placeHierarchy,
    type PlaceTreeNode,
    nameOf,
    placeSuggestions,
    renamePlace,
    renamePlaces,
    setPlaceCoords,
    setPlacesCoords,
    type GeocodeResult,
    type PlaceInfo,
  } from "@stemmly/gedcom-core";
  import { geoAttribution, loadGazetteer } from "../geo";
  import { message } from "../platform";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";

  let filter = $state("");
  let only = $state<"all" | "missing" | "suggested">("all");
  let expanded = $state<string | null>(null);
  let renaming = $state<{ from: string; to: string } | null>(null);
  let manual = $state<{ name: string; text: string } | null>(null);
  let showSuggestions = $state(true);
  let loadingGeo = $state(false);
  let proposals = $state<Map<string, GeocodeResult>>(new Map());

  const places = $derived([...analysis.places.values()]);
  const withCoords = $derived(places.filter((p) => p.coords).length);
  /** Vereinheitlichen: Schreibweisen, unvollständige und historische Namen. */
  const suggestions = $derived.by(() => {
    const base: { kind: "spelling" | "incomplete" | "historic"; target: string; variants: string[] }[] = placeSuggestions(analysis.places);
    const covered = new Set(base.flatMap((s) => [s.target, ...s.variants]));
    for (const group of historicDuplicates(analysis.places.values())) {
      if (group.every((p) => covered.has(p.name))) continue;
      const sorted = [...group].sort((a, b) => b.refs.length - a.refs.length || a.name.localeCompare(b.name, "de"));
      base.push({ kind: "historic", target: sorted[0].name, variants: sorted.slice(1).map((p) => p.name) });
    }
    return base;
  });
  /** Liste oder Hierarchie (Land → Region → Kreis → Ort). */
  let mode = $state<"list" | "tree">("list");
  const tree = $derived(app.model ? placeHierarchy(analysis.places.values(), placeForm(app.model)) : null);

  function showPlace(name: string) {
    mode = "list";
    filter = name;
    expanded = name;
  }
  // Ziel je Vorschlag (änderbar)
  let chosenTarget = $state<Record<string, string>>({});

  const rows = $derived.by(() => {
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    return places
      .filter((p) => terms.every((t) => normalize(p.name).includes(t)))
      .filter((p) => (only === "missing" ? !p.coords : only === "suggested" ? !p.coords && proposals.has(p.name) : true))
      .sort((a, b) => b.refs.length - a.refs.length || a.name.localeCompare(b.name, "de"));
  });

  const openProposals = $derived(
    [...proposals].filter(([name, r]) => !analysis.places.get(name)?.coords && r.confidence === "sicher"),
  );

  async function propose() {
    loadingGeo = true;
    try {
      const index = await loadGazetteer();
      const missing = places.filter((p) => !p.coords).map((p) => p.name);
      const known = places.flatMap((p) => (p.coords ? [p.coords] : []));
      proposals = geocodePlaces(index, missing, known);
      only = "suggested";
    } catch (e) {
      await message(i18n.t.placesPanel.gazetteerFailed(e instanceof Error ? e.message : String(e)));
    } finally {
      loadingGeo = false;
    }
  }

  function applyCoords(name: string, c: { lat: number; lon: number } | null) {
    app.commit((m) => setPlaceCoords(m, name, c));
  }

  function applyAllSure() {
    const coords = new Map(openProposals.map(([name, r]) => [name, { lat: r.lat, lon: r.lon }]));
    app.commit((m) => setPlacesCoords(m, coords));
  }

  function merge(target: string, variants: string[]) {
    const renames = new Map(variants.filter((v) => v !== target).map((v) => [v, target]));
    app.commit((m) => renamePlaces(m, renames));
  }

  function mergeAll() {
    const renames = new Map<string, string>();
    for (const s of suggestions) {
      const target = chosenTarget[s.target] ?? s.target;
      for (const v of [s.target, ...s.variants]) if (v !== target) renames.set(v, target);
    }
    app.commit((m) => renamePlaces(m, renames));
  }

  function commitRename() {
    if (!renaming) return;
    const { from, to } = renaming;
    renaming = null;
    if (to.trim() && to.trim() !== from) app.commit((m) => renamePlace(m, from, to.trim()));
  }

  function commitManual() {
    if (!manual) return;
    const m = /^\s*(-?\d+(?:[.,]\d+)?)\s*[,; ]\s*(-?\d+(?:[.,]\d+)?)\s*$/.exec(manual.text);
    if (!m) {
      void message(i18n.t.placesPanel.coordsFormat);
      return;
    }
    const lat = Number(m[1].replace(",", "."));
    const lon = Number(m[2].replace(",", "."));
    if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
      void message(i18n.t.placesPanel.coordsOutOfRange);
      return;
    }
    applyCoords(manual.name, { lat, lon });
    manual = null;
  }

  function personsOf(p: PlaceInfo, ref: PlaceInfo["refs"][number]): string {
    return ref.persons.map((x) => (app.model?.individual(x) ? nameOf(app.model.individual(x)!).full : x)).join(" & ");
  }

  const fmt = (n: number) => n.toFixed(3);
</script>

<div class="places">
  <div class="bar">
    <input type="search" placeholder={i18n.t.placesPanel.filterPlaceholder} bind:value={filter} />
    <select bind:value={only}>
      <option value="all">{i18n.t.placesPanel.onlyAll}</option>
      <option value="missing">{i18n.t.placesPanel.onlyMissing}</option>
      <option value="suggested">{i18n.t.placesPanel.onlySuggested}</option>
    </select>
    <span class="mode" role="group" aria-label={i18n.t.placesPanel.modeLabel}>
      <button class:active={mode === "list"} onclick={() => (mode = "list")}>{i18n.t.placesPanel.modeList}</button>
      <button class:active={mode === "tree"} onclick={() => (mode = "tree")} title={i18n.t.placesPanel.modeTreeTitle}>{i18n.t.placesPanel.modeTree}</button>
    </span>
    <span class="muted">{i18n.t.placesPanel.summary(places.length, withCoords)}</span>
    {#if app.canEdit}
      <button onclick={propose} disabled={loadingGeo}>
        {loadingGeo ? i18n.t.placesPanel.loadingGazetteer : i18n.t.placesPanel.suggestCoords}
      </button>
      {#if openProposals.length > 0}
        <button class="primary" onclick={applyAllSure}>{i18n.t.placesPanel.applyAllSure(openProposals.length)}</button>
      {/if}
    {/if}
  </div>

  {#if app.canEdit && suggestions.length > 0}
    <details class="suggestions" bind:open={showSuggestions}>
      <summary>
        {i18n.t.placesPanel.unify} <span class="count">{suggestions.length}</span>
        <span class="muted">{i18n.t.placesPanel.unifyHint}</span>
      </summary>
      <button class="merge-all" onclick={mergeAll}>{i18n.t.placesPanel.mergeAll(suggestions.length)}</button>
      <ul>
        {#each suggestions as s (s.target + s.variants.join())}
          {@const all = [s.target, ...s.variants]}
          {@const target = chosenTarget[s.target] ?? s.target}
          <li>
            <div class="variants">
              {#each all as v (v)}
                <label class:target={v === target}>
                  <input type="radio" name={s.target} checked={v === target} onchange={() => (chosenTarget[s.target] = v)} />
                  {v} <span class="muted">({analysis.places.get(v)?.refs.length ?? 0}×)</span>
                </label>
              {/each}
            </div>
            <span class="kind">{s.kind === "spelling" ? i18n.t.placesPanel.kindSpelling : s.kind === "historic" ? i18n.t.placesPanel.kindHistoric : i18n.t.placesPanel.kindIncomplete}</span>
            <button onclick={() => merge(target, all)}>{i18n.t.placesPanel.merge}</button>
          </li>
        {/each}
      </ul>
    </details>
  {/if}

  {#snippet treeNode(n: PlaceTreeNode)}
    <li>
      {#if n.children.length}
        <details open={n.path.length < 2}>
          <summary>
            {n.label} <span class="muted">({n.count})</span>{#if n.level}<span class="level">{n.level}</span>{/if}
            {#each n.places as p (p.name)}<button class="small" onclick={() => showPlace(p.name)} title={p.name}>{i18n.t.placesPanel.treePlaces}</button>{/each}
          </summary>
          <ul>{#each n.children as c (c.path.join("|"))}{@render treeNode(c)}{/each}</ul>
        </details>
      {:else}
        <span class="leaf">
          {n.label} <span class="muted">({n.count})</span>{#if n.level}<span class="level">{n.level}</span>{/if}
          {#each n.places as p (p.name)}
            <button class="small" onclick={() => showPlace(p.name)} title={i18n.t.placesPanel.showInListTitle(p.name)}>{n.places.length > 1 ? p.name : i18n.t.placesPanel.showInList}</button>
          {/each}
        </span>
      {/if}
    </li>
  {/snippet}

  {#if mode === "tree" && tree}
    <div class="table-wrap tree">
      <ul>{#each tree.children as c (c.path.join("|"))}{@render treeNode(c)}{/each}</ul>
    </div>
  {:else}
  <div class="table-wrap">
    <table>
      <thead>
        <tr><th>{i18n.t.common.place}</th><th class="num">{i18n.t.placesPanel.colUsed}</th><th>{i18n.t.placesPanel.colCoords}</th></tr>
      </thead>
      <tbody>
        {#each rows as p (p.name)}
          {@const prop = proposals.get(p.name)}
          <tr class:open={expanded === p.name}>
            <td>
              {#if renaming?.from === p.name}
                <!-- svelte-ignore a11y_autofocus -->
                <input
                  class="rename"
                  bind:value={renaming.to}
                  autofocus
                  onkeydown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") renaming = null;
                  }}
                  onblur={commitRename}
                />
              {:else}
                <button class="name" onclick={() => (expanded = expanded === p.name ? null : p.name)}>
                  {expanded === p.name ? "▾" : "▸"} {p.name}
                </button>
                {#each historicNamesIn(p.name) as h (h.part)}
                  <span class="hist" title="{h.entry.historic} = {h.entry.current}">{h.text}</span>
                {/each}
                {#if app.canEdit}
                  <button class="small" title={i18n.t.placesPanel.renameTitle} onclick={() => (renaming = { from: p.name, to: p.name })}>✎</button>
                {/if}
              {/if}
            </td>
            <td class="num">{p.refs.length}</td>
            <td class="coords">
              {#if p.coords}
                <span class="ok">✓ {fmt(p.coords.lat)}, {fmt(p.coords.lon)}</span>
                {#if app.canEdit}
                  <button class="small" title={i18n.t.placesPanel.removeCoordsTitle} onclick={() => applyCoords(p.name, null)}>×</button>
                {/if}
              {:else if manual?.name === p.name}
                <!-- svelte-ignore a11y_autofocus -->
                <input
                  class="manual"
                  placeholder={i18n.t.placesPanel.manualPlaceholder}
                  bind:value={manual.text}
                  autofocus
                  onkeydown={(e) => {
                    if (e.key === "Enter") commitManual();
                    if (e.key === "Escape") manual = null;
                  }}
                />
                <button class="small" onclick={commitManual}>{i18n.t.common.ok}</button>
              {:else if prop}
                <span class="proposal {prop.confidence === 'sicher' ? 'sure' : 'guess'}" title={prop.alternatives ? i18n.t.placesPanel.alternativesTitle(prop.alternatives) : ""}>
                  {i18n.t.placesPanel.proposal(prop.confidence === "sicher", prop.label)}
                </span>
                {#if prop.note}<span class="note">⚠ {prop.note}</span>{/if}
                {#if app.canEdit}
                  <button class="small" onclick={() => applyCoords(p.name, prop)}>{i18n.t.placesPanel.applyProposal}</button>
                  <button class="small" onclick={() => (manual = { name: p.name, text: "" })}>{i18n.t.placesPanel.manual}</button>
                {/if}
              {:else}
                <span class="muted">—</span>
                {#if app.canEdit}
                  <button class="small" onclick={() => (manual = { name: p.name, text: "" })}>{i18n.t.placesPanel.manual}</button>
                {/if}
              {/if}
            </td>
          </tr>
          {#if expanded === p.name}
            <tr class="refs">
              <td colspan="3">
                {#each p.refs as r, i (i)}
                  <button class="ref" onclick={() => r.persons[0] && app.show(r.persons[0])}>
                    {eventLabel(r.event)}{r.year ? ` ${r.year}` : ""}: {personsOf(p, r)}
                  </button>
                {/each}
              </td>
            </tr>
          {/if}
        {/each}
      </tbody>
    </table>
  </div>
  {/if}
  <p class="attribution">{geoAttribution()}</p>
</div>

<style>
  .places {
    height: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 1rem;
    min-height: 0;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .mode {
    display: inline-flex;
  }
  .mode button {
    font-size: 0.85rem;
    border-radius: 0;
  }
  .mode button:first-child {
    border-radius: 6px 0 0 6px;
  }
  .mode button:last-child {
    border-radius: 0 6px 6px 0;
  }
  .mode button.active {
    background: var(--accent);
    color: #fff;
  }
  .tree {
    padding: 0.5rem 0.75rem;
  }
  .tree ul {
    list-style: none;
    margin: 0;
    padding-left: 1.1rem;
  }
  .tree > ul {
    padding-left: 0;
  }
  .tree li {
    padding: 0.1rem 0;
  }
  .tree summary {
    cursor: pointer;
  }
  .level {
    font-size: 0.72rem;
    color: var(--muted);
    border: 1px solid var(--border);
    border-radius: 4px;
    padding: 0 0.3rem;
    margin-left: 0.4rem;
  }
  .hist {
    font-size: 0.75rem;
    color: #5d4a1f;
    background: #f6edd6;
    border-radius: 4px;
    padding: 0.05rem 0.35rem;
    margin-left: 0.4rem;
  }
  .note {
    display: block;
    font-size: 0.78rem;
    color: #7a5600;
  }
  .bar input[type="search"] {
    width: 16rem;
  }
  select {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    padding: 0.3rem 0.4rem;
  }
  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .muted {
    color: var(--muted);
    font-size: 0.88rem;
  }
  .count {
    display: inline-block;
    min-width: 1.4em;
    padding: 0 0.35em;
    border-radius: 999px;
    background: var(--accent);
    color: #fff;
    font-size: 0.8em;
    text-align: center;
  }
  .suggestions {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.5rem 0.75rem;
    max-height: 40%;
    overflow-y: auto;
  }
  .suggestions summary {
    cursor: pointer;
    font-weight: 600;
  }
  .merge-all {
    margin: 0.5rem 0;
  }
  .suggestions ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .suggestions li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.4rem 0;
    border-top: 1px solid var(--neutral);
  }
  .variants {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    font-size: 0.9rem;
  }
  .variants label.target {
    font-weight: 600;
  }
  .kind {
    font-size: 0.75rem;
    color: var(--muted);
    white-space: nowrap;
  }
  .table-wrap {
    flex: 1;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    min-height: 8rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
  }
  th {
    position: sticky;
    top: 0;
    background: var(--neutral);
    text-align: left;
    padding: 0.45rem 0.75rem;
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: 0.3rem 0.75rem;
    border-bottom: 1px solid var(--neutral);
    vertical-align: middle;
  }
  .num {
    text-align: right;
    width: 1%;
    white-space: nowrap;
  }
  .name {
    border: none;
    background: none;
    padding: 0;
    text-align: left;
  }
  .small {
    font-size: 0.78rem;
    padding: 0.1rem 0.45rem;
    margin-left: 0.3rem;
  }
  .ok {
    color: var(--accent);
  }
  .proposal.sure {
    color: #1f5f3f;
  }
  .proposal.guess {
    color: #8a6200;
  }
  .rename,
  .manual {
    width: 100%;
    max-width: 28rem;
  }
  .manual {
    max-width: 12rem;
  }
  tr.refs td {
    background: #faf9f6;
  }
  .ref {
    display: inline-block;
    margin: 0.15rem 0.3rem 0.15rem 0;
    font-size: 0.82rem;
    padding: 0.1rem 0.5rem;
  }
  .attribution {
    margin: 0;
    font-size: 0.75rem;
    color: var(--muted);
    text-align: right;
  }
</style>
