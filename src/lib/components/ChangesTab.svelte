<script lang="ts">
  /**
   * Reiter „Änderungen“ in „Prüfen“: zuletzt geänderte Datensätze nach
   * `CHAN` (bzw. MyHeritage `_UPD`) und die Einstellung, ob beim Bearbeiten
   * ein Änderungsdatum gesetzt wird.
   */
  import { app } from "../state.svelte";
  import { treeSettings } from "../settings.svelte";
  import { childValue, lifespanOf, nameOf, recentlyChanged, type ChangedRecord } from "@stemmly/gedcom-core";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import CalendarClock from "@lucide/svelte/icons/calendar-clock";
  import SearchX from "@lucide/svelte/icons/search-x";

  let { filter = "", onClearFilter }: { filter?: string; onClearFilter?: () => void } = $props();

  const RANGES = [
    { days: 1, label: i18n.t.changesTab.rangeYesterday },
    { days: 7, label: i18n.t.changesTab.range7 },
    { days: 30, label: i18n.t.changesTab.range30 },
    { days: 365, label: i18n.t.changesTab.rangeYear },
    { days: 0, label: i18n.t.changesTab.rangeAll },
  ];
  let days = $state(30);
  /** „Weitere Einstellungen“: von selbst offen, wenn die Einstellung vom Standard abweicht. */
  let moreOpen = $state(!treeSettings.data.changeDates);

  const KIND: Record<string, string> = {
    INDI: i18n.t.changesTab.kindPerson,
    FAM: i18n.t.changesTab.kindFamily,
    SOUR: i18n.t.changesTab.kindSource,
    REPO: i18n.t.changesTab.kindRepository,
    NOTE: i18n.t.changesTab.kindNote,
    OBJE: i18n.t.changesTab.kindMedia,
  };
  const [hintStart, hintMiddle, hintEnd] = i18n.t.changesTab.hint.split(/\{chan\}|\{upd\}/);

  function label(r: ChangedRecord): string {
    const m = app.model!;
    if (r.tag === "INDI") return nameOf(r.node).full;
    if (r.tag === "FAM") {
      const p = m.parentsIn(r.node).map((x) => nameOf(x).full);
      return p.length ? p.join(" & ") : r.xref;
    }
    if (r.tag === "SOUR") return childValue(r.node, "TITL") ?? r.xref;
    if (r.tag === "REPO") return childValue(r.node, "NAME") ?? r.xref;
    return r.xref;
  }

  const inRange = $derived.by(() => {
    if (!app.model) return [];
    const since = days ? new Date(Date.now() - days * 86400000) : undefined;
    return recentlyChanged(app.model.file, { since }).map((r) => ({ ...r, label: label(r) }));
  });
  const rows = $derived.by(() => {
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    const filtered = terms.length ? inRange.filter((r) => terms.every((t) => normalize(r.label).includes(t))) : inRange;
    return filtered.slice(0, 500);
  });

  const fmt = new Intl.DateTimeFormat(i18n.intl, { dateStyle: "medium", timeStyle: "short" });

  /** Ziel eines Klicks; Notizen und Medien haben keins. */
  function target(r: ChangedRecord): (() => void) | undefined {
    if (r.tag === "INDI") return () => app.show(r.xref);
    if (r.tag === "FAM") {
      const p = app.model!.parentsIn(r.node)[0] ?? app.model!.childrenIn(r.node)[0];
      return p ? () => app.show(p.xref!) : undefined;
    }
    if (r.tag === "SOUR" || r.tag === "REPO") return () => (app.view = "sources");
    return undefined;
  }
</script>

<p class="intro">{i18n.t.changesTab.intro}</p>
<div class="opts">
  <select bind:value={days} title={i18n.t.changesTab.rangeTitle} aria-label={i18n.t.changesTab.rangeTitle}>
    {#each RANGES as r (r.days)}<option value={r.days}>{r.label}</option>{/each}
  </select>
  <details class="more" bind:open={moreOpen}>
    <summary>{i18n.t.changesTab.more}</summary>
    <div class="more-body">
      <label class="check" title={i18n.t.changesTab.changeDatesTitle}>
        <input
          type="checkbox"
          checked={treeSettings.data.changeDates}
          disabled={!app.canEdit}
          onchange={(e) => treeSettings.update({ changeDates: e.currentTarget.checked })}
        />
        {i18n.t.changesTab.changeDates}
      </label>
      <p class="muted">{hintStart}<code>CHAN</code>{hintMiddle}<code>_UPD</code>{hintEnd}</p>
    </div>
  </details>
</div>
<div class="table-wrap">
  {#if rows.length === 0}
    {#if inRange.length > 0}
      <EmptyState icon={SearchX} title={i18n.t.researchView.noMatches} text={i18n.t.researchView.noMatchesText}>
        {#if onClearFilter}<button onclick={onClearFilter}>{i18n.t.researchView.clearFilter}</button>{/if}
      </EmptyState>
    {:else}
      <EmptyState icon={CalendarClock} title={i18n.t.changesTab.empty} text={days ? i18n.t.changesTab.emptyText : undefined}>
        {#if days}<button onclick={() => (days = 0)}>{i18n.t.changesTab.showAll}</button>{/if}
      </EmptyState>
    {/if}
  {:else}
    <table>
      <tbody>
        {#each rows as r (r.xref)}
          {@const go = target(r)}
          <tr onclick={go} class:static={!go}>
            <td class="when">{fmt.format(r.when)}</td>
            <td class="kind">{KIND[r.tag] ?? r.tag}</td>
            <td class="who">
              {#if go}
                <button
                  class="person"
                  onclick={(e) => {
                    e.stopPropagation();
                    go();
                  }}>{r.label}</button
                >
              {:else}
                {r.label}
              {/if}
              {#if r.tag === "INDI"}<span class="years">{lifespanOf(r.node)}</span>{/if}
            </td>
            <td class="src muted">{r.source === "_UPD" ? "MyHeritage" : ""}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</div>

<style>
  .intro {
    margin: 0;
    max-width: 52rem;
    color: var(--muted);
  }
  .opts {
    display: flex;
    gap: 1rem;
    align-items: flex-start;
    flex-wrap: wrap;
    font-size: var(--fs-sm);
  }
  .opts select {
    font-size: var(--fs-sm);
    padding: 0.25rem 0.5rem;
  }
  .more {
    flex: 1;
    min-width: 16rem;
  }
  .more summary {
    cursor: pointer;
    color: var(--muted);
    padding: 0.25rem 0;
  }
  .more-body {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.25rem 0 0 1rem;
    max-width: 44rem;
  }
  .more-body p {
    margin: 0;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .table-wrap {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  td {
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--border);
    vertical-align: middle;
  }
  tbody tr {
    cursor: pointer;
  }
  tbody tr:hover {
    background: var(--hover);
  }
  tr.static {
    cursor: default;
  }
  .when,
  .kind,
  .src {
    width: 1%;
    white-space: nowrap;
  }
  .when,
  .kind {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .who {
    font-weight: 600;
  }
  /* Name als Knopf: sieht aus wie Text, ist aber per Tastatur erreichbar */
  .person {
    border: none;
    background: none;
    padding: 0;
    font-weight: 600;
    text-align: left;
    color: var(--text);
  }
  .person:hover:not(:disabled) {
    background: none;
    color: var(--accent-text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .years {
    font-weight: 400;
    color: var(--muted);
    margin-left: 0.4rem;
    font-size: var(--fs-sm);
  }
</style>
