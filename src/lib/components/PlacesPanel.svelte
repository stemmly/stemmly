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
  import EmptyState from "./ui/EmptyState.svelte";
  import Check from "@lucide/svelte/icons/check";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import List from "@lucide/svelte/icons/list";
  import ListTree from "@lucide/svelte/icons/list-tree";
  import MapPin from "@lucide/svelte/icons/map-pin";
  import Pencil from "@lucide/svelte/icons/pencil";
  import SearchX from "@lucide/svelte/icons/search-x";
  import TriangleExclamationPoint from "@lucide/svelte/icons/triangle-exclamation-point";
  import WandSparkles from "@lucide/svelte/icons/wand-sparkles";
  import X from "@lucide/svelte/icons/x";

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
    app.commit((m) => setPlacesCoords(m, coords), true);
  }

  function merge(target: string, variants: string[]) {
    const renames = new Map(variants.filter((v) => v !== target).map((v) => [v, target]));
    app.commit((m) => renamePlaces(m, renames), true);
  }

  function mergeAll() {
    const renames = new Map<string, string>();
    for (const s of suggestions) {
      const target = chosenTarget[s.target] ?? s.target;
      for (const v of [s.target, ...s.variants]) if (v !== target) renames.set(v, target);
    }
    app.commit((m) => renamePlaces(m, renames), true);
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
    <span class="mode" role="group" aria-label={i18n.t.placesPanel.modeLabel}>
      <button class:active={mode === "list"} aria-pressed={mode === "list"} onclick={() => (mode = "list")}>
        <List size={15} />{i18n.t.placesPanel.modeList}
      </button>
      <button class:active={mode === "tree"} aria-pressed={mode === "tree"} onclick={() => (mode = "tree")} title={i18n.t.placesPanel.modeTreeTitle}>
        <ListTree size={15} />{i18n.t.placesPanel.modeTree}
      </button>
    </span>
    <!-- Filter und Auswahl wirken auf die Liste -->
    <input
      type="search"
      placeholder={i18n.t.placesPanel.filterPlaceholder}
      aria-label={i18n.t.placesPanel.filterPlaceholder}
      disabled={mode === "tree"}
      bind:value={filter}
    />
    <select aria-label={i18n.t.placesPanel.onlyLabel} disabled={mode === "tree"} bind:value={only}>
      <option value="all">{i18n.t.placesPanel.onlyAll}</option>
      <option value="missing">{i18n.t.placesPanel.onlyMissing}</option>
      <option value="suggested">{i18n.t.placesPanel.onlySuggested}</option>
    </select>
    <span class="muted">{i18n.t.placesPanel.summary(places.length, withCoords)}</span>
    {#if app.canEdit}
      <span class="actions">
        <button onclick={propose} disabled={loadingGeo}>
          <WandSparkles size={16} />{loadingGeo ? i18n.t.placesPanel.loadingGazetteer : i18n.t.placesPanel.suggestCoords}
        </button>
        {#if openProposals.length > 0}
          <button class="primary" onclick={applyAllSure}>{i18n.t.placesPanel.applyAllSure(openProposals.length)}</button>
        {/if}
      </span>
    {/if}
  </div>

  {#if app.canEdit && suggestions.length > 0}
    <details class="suggestions" bind:open={showSuggestions}>
      <summary>
        {i18n.t.placesPanel.unify} <span class="count">{suggestions.length}</span>
      </summary>
      <div class="sugg-head">
        <p>{i18n.t.placesPanel.unifyHint}</p>
        <button class="compact" onclick={mergeAll}>{i18n.t.placesPanel.mergeAll(suggestions.length)}</button>
      </div>
      <ul>
        {#each suggestions as s (s.target + s.variants.join())}
          {@const all = [s.target, ...s.variants]}
          {@const target = chosenTarget[s.target] ?? s.target}
          <li>
            <div class="variants" role="radiogroup" aria-label={i18n.t.placesPanel.chooseTarget}>
              {#each all as v (v)}
                <label class:target={v === target}>
                  <input type="radio" name={s.target} checked={v === target} onchange={() => (chosenTarget[s.target] = v)} />
                  {v} <span class="uses">({analysis.places.get(v)?.refs.length ?? 0}×)</span>
                </label>
              {/each}
            </div>
            <span class="kind">{s.kind === "spelling" ? i18n.t.placesPanel.kindSpelling : s.kind === "historic" ? i18n.t.placesPanel.kindHistoric : i18n.t.placesPanel.kindIncomplete}</span>
            <button class="compact" onclick={() => merge(target, all)}>{i18n.t.placesPanel.merge}</button>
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
            {n.label} <span class="uses">({n.count})</span>{#if n.level}<span class="level">{n.level}</span>{/if}
            {#each n.places as p (p.name)}<button class="compact" onclick={() => showPlace(p.name)} title={p.name}>{i18n.t.placesPanel.treePlaces}</button>{/each}
          </summary>
          <ul>{#each n.children as c (c.path.join("|"))}{@render treeNode(c)}{/each}</ul>
        </details>
      {:else}
        <span class="leaf">
          {n.label} <span class="uses">({n.count})</span>{#if n.level}<span class="level">{n.level}</span>{/if}
          {#each n.places as p (p.name)}
            <button class="compact" onclick={() => showPlace(p.name)} title={i18n.t.placesPanel.showInListTitle(p.name)}>{n.places.length > 1 ? p.name : i18n.t.placesPanel.showInList}</button>
          {/each}
        </span>
      {/if}
    </li>
  {/snippet}

  {#if places.length === 0}
    <div class="table-wrap">
      <EmptyState icon={MapPin} title={i18n.t.placesPanel.noPlaces} text={i18n.t.placesPanel.noPlacesText} />
    </div>
  {:else if mode === "tree" && tree}
    <div class="table-wrap tree">
      <ul>{#each tree.children as c (c.path.join("|"))}{@render treeNode(c)}{/each}</ul>
    </div>
  {:else if rows.length === 0}
    <div class="table-wrap">
      <EmptyState icon={SearchX} title={i18n.t.placesPanel.noMatches} text={i18n.t.placesPanel.noMatchesText}>
        <button
          onclick={() => {
            filter = "";
            only = "all";
          }}>{i18n.t.placesPanel.clearFilter}</button
        >
      </EmptyState>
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
                    type="text"
                    class="rename"
                    aria-label={i18n.t.placesPanel.renameLabel(p.name)}
                    bind:value={renaming.to}
                    autofocus
                    onkeydown={(e) => {
                      if (e.key === "Enter") commitRename();
                      if (e.key === "Escape") renaming = null;
                    }}
                    onblur={commitRename}
                  />
                {:else}
                  <span class="place">
                    <button
                      class="name"
                      aria-expanded={expanded === p.name}
                      title={expanded === p.name ? i18n.t.placesPanel.hideRefs(p.name) : i18n.t.placesPanel.showRefs(p.name)}
                      onclick={() => (expanded = expanded === p.name ? null : p.name)}
                    >
                      {#if expanded === p.name}<ChevronDown size={14} />{:else}<ChevronRight size={14} />{/if}{p.name}
                    </button>
                    {#each historicNamesIn(p.name) as h (h.part)}
                      <span class="hist" title="{h.entry.historic} = {h.entry.current}">{h.text}</span>
                    {/each}
                    {#if app.canEdit}
                      <button
                        class="ghost icon mini"
                        title={i18n.t.placesPanel.renameTitle}
                        aria-label="{i18n.t.placesPanel.renameTitle}: {p.name}"
                        onclick={() => (renaming = { from: p.name, to: p.name })}><Pencil size={14} /></button
                      >
                    {/if}
                  </span>
                {/if}
              </td>
              <td class="num">{p.refs.length}</td>
              <td>
                <span class="coords">
                  {#if p.coords}
                    <span class="ok"><Check size={14} /><span class="sr-only">{i18n.t.placesPanel.hasCoords}: </span>{fmt(p.coords.lat)}, {fmt(p.coords.lon)}</span>
                    {#if app.canEdit}
                      <button
                        class="ghost icon mini"
                        title={i18n.t.placesPanel.removeCoordsTitle}
                        aria-label="{i18n.t.placesPanel.removeCoordsTitle}: {p.name}"
                        onclick={() => applyCoords(p.name, null)}><X size={14} /></button
                      >
                    {/if}
                  {:else if manual?.name === p.name}
                    <!-- svelte-ignore a11y_autofocus -->
                    <input
                      type="text"
                      class="manual"
                      placeholder={i18n.t.placesPanel.manualPlaceholder}
                      aria-label={i18n.t.placesPanel.manualLabel(p.name)}
                      bind:value={manual.text}
                      autofocus
                      onkeydown={(e) => {
                        if (e.key === "Enter") commitManual();
                        if (e.key === "Escape") manual = null;
                      }}
                    />
                    <button class="compact" onclick={commitManual}>{i18n.t.common.ok}</button>
                  {:else if prop}
                    <span class="proposal {prop.confidence === 'sicher' ? 'sure' : 'guess'}" title={prop.alternatives ? i18n.t.placesPanel.alternativesTitle(prop.alternatives) : ""}>
                      {i18n.t.placesPanel.proposal(prop.confidence === "sicher", prop.label)}
                    </span>
                    {#if app.canEdit}
                      <span class="btns">
                        <button class="compact" onclick={() => applyCoords(p.name, prop)}>{i18n.t.placesPanel.applyProposal}</button>
                        <button class="compact ghost" onclick={() => (manual = { name: p.name, text: "" })}>{i18n.t.placesPanel.manual}</button>
                      </span>
                    {/if}
                    {#if prop.note}<span class="note"><TriangleExclamationPoint size={13} />{prop.note}</span>{/if}
                  {:else}
                    <span class="none" aria-hidden="true">—</span><span class="sr-only">{i18n.t.placesPanel.noCoords}</span>
                    {#if app.canEdit}
                      <button class="compact" onclick={() => (manual = { name: p.name, text: "" })}>{i18n.t.placesPanel.manual}</button>
                    {/if}
                  {/if}
                </span>
              </td>
            </tr>
            {#if expanded === p.name}
              <tr class="refs">
                <td colspan="3">
                  {#each p.refs as r, i (i)}
                    <button class="person-chip ref" disabled={!r.persons[0]} onclick={() => r.persons[0] && app.show(r.persons[0])}>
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
    gap: 0.75rem;
    padding: 1rem;
    min-height: 0;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  .bar input[type="search"] {
    width: 14rem;
  }
  .bar .muted {
    font-size: var(--fs-sm);
  }
  .actions {
    display: inline-flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    margin-left: auto;
  }
  /* Umschalter Liste/Hierarchie: zwei verbundene Knöpfe */
  .mode {
    display: inline-flex;
  }
  .mode button:first-child {
    border-radius: var(--r-md) 0 0 var(--r-md);
  }
  .mode button:last-child {
    border-radius: 0 var(--r-md) var(--r-md) 0;
    margin-left: -1px;
  }
  button.compact {
    font-size: var(--fs-sm);
    padding: 0.2rem 0.6rem;
  }
  button.mini {
    min-width: 1.6rem;
    min-height: 1.6rem;
    padding: 0.2rem;
    color: var(--muted);
  }
  .count {
    display: inline-block;
    min-width: 1.5em;
    padding: 0 0.4em;
    border-radius: 999px;
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--fs-xs);
    text-align: center;
  }
  .suggestions {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: 0.75rem 1rem;
    max-height: 40%;
    overflow-y: auto;
    flex-shrink: 0;
  }
  .suggestions summary {
    cursor: pointer;
    font-weight: 600;
  }
  .sugg-head {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 0;
  }
  .sugg-head p {
    flex: 1;
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-sm);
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
    padding: 0.5rem 0;
    border-top: 1px solid var(--border);
  }
  .variants {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .variants label {
    display: flex;
    align-items: center;
    gap: 0.4rem;
  }
  .variants label.target {
    font-weight: 600;
  }
  .uses {
    color: var(--muted);
    font-weight: 400;
  }
  .kind,
  .level {
    font-size: var(--fs-xs);
    color: var(--muted);
    border: 1px solid var(--border);
    border-radius: var(--r-sm);
    padding: 0 0.35rem;
    white-space: nowrap;
  }
  .level {
    margin-left: 0.4rem;
  }
  .table-wrap {
    flex: 1;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    min-height: 8rem;
  }
  .tree {
    padding: 0.75rem 1rem;
  }
  .tree ul {
    list-style: none;
    margin: 0;
    padding-left: 1.25rem;
  }
  .tree > ul {
    padding-left: 0;
  }
  .tree li {
    padding: 0.15rem 0;
  }
  .tree summary {
    cursor: pointer;
  }
  .tree .leaf {
    padding-left: 1rem;
  }
  .tree button {
    margin-left: 0.4rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--panel-2);
    color: var(--muted);
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    text-align: left;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: 0.25rem 0.75rem;
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
  }
  tbody tr:not(.refs):hover {
    background: var(--hover);
  }
  th:first-child {
    width: 50%;
  }
  th.num,
  td.num {
    text-align: right;
    width: 1%;
    white-space: nowrap;
  }
  .place,
  .coords {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
    min-height: 1.75rem;
  }
  .place {
    flex-wrap: nowrap;
  }
  .place > * {
    flex-shrink: 0;
  }
  .btns {
    display: inline-flex;
    gap: 0.25rem;
  }
  .place .name {
    flex-shrink: 1;
    min-width: 0;
  }
  .name {
    border: none;
    background: none;
    padding: 0.2rem 0;
    text-align: left;
  }
  .name:hover:not(:disabled) {
    background: none;
    color: var(--accent-text);
  }
  .name :global(svg) {
    color: var(--muted);
  }
  .hist {
    font-size: var(--fs-xs);
    color: var(--warn-text);
    background: var(--warn-soft);
    border-radius: var(--r-sm);
    padding: 0.05rem 0.35rem;
  }
  .ok {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    color: var(--accent-text);
    font-variant-numeric: tabular-nums;
  }
  .none {
    color: var(--faint);
  }
  .proposal.sure {
    color: var(--accent-text);
  }
  .proposal.guess {
    color: var(--warn-text);
  }
  .note {
    flex-basis: 100%;
    display: flex;
    align-items: center;
    gap: 0.3rem;
    font-size: var(--fs-sm);
    color: var(--warn-text);
  }
  .rename {
    width: 100%;
    max-width: 28rem;
  }
  .manual {
    width: 12rem;
  }
  .rename,
  .manual {
    padding: 0.2rem 0.5rem;
  }
  tr.refs td {
    background: var(--panel-2);
    padding: 0.5rem 0.75rem 0.5rem 2rem;
  }
  .ref {
    margin: 0.15rem 0.3rem 0.15rem 0;
    font-size: var(--fs-sm);
    text-align: left;
  }
  .attribution {
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--muted);
    text-align: right;
  }
</style>
