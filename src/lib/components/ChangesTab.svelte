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

  let { filter = "" }: { filter?: string } = $props();

  const RANGES = [
    { days: 1, label: i18n.t.changesTab.rangeYesterday },
    { days: 7, label: i18n.t.changesTab.range7 },
    { days: 30, label: i18n.t.changesTab.range30 },
    { days: 365, label: i18n.t.changesTab.rangeYear },
    { days: 0, label: i18n.t.changesTab.rangeAll },
  ];
  let days = $state(30);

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

  const rows = $derived.by(() => {
    if (!app.model) return [];
    const since = days ? new Date(Date.now() - days * 86400000) : undefined;
    const all = recentlyChanged(app.model.file, { since }).map((r) => ({ ...r, label: label(r) }));
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    const filtered = terms.length ? all.filter((r) => terms.every((t) => normalize(r.label).includes(t))) : all;
    return filtered.slice(0, 500);
  });

  const fmt = new Intl.DateTimeFormat(i18n.intl, { dateStyle: "medium", timeStyle: "short" });

  function open(r: ChangedRecord & { label: string }) {
    if (r.tag === "INDI") app.show(r.xref);
    else if (r.tag === "FAM") {
      const p = app.model!.parentsIn(r.node)[0] ?? app.model!.childrenIn(r.node)[0];
      if (p) app.show(p.xref!);
    } else if (r.tag === "SOUR" || r.tag === "REPO") app.view = "sources";
  }
</script>

<div class="opts">
  <select bind:value={days} title={i18n.t.changesTab.rangeTitle}>
    {#each RANGES as r (r.days)}<option value={r.days}>{r.label}</option>{/each}
  </select>
  <label title={i18n.t.changesTab.changeDatesTitle}>
    <input
      type="checkbox"
      checked={treeSettings.data.changeDates}
      disabled={!app.canEdit}
      onchange={(e) => treeSettings.update({ changeDates: e.currentTarget.checked })}
    />
    {i18n.t.changesTab.changeDates}
  </label>
</div>
<p class="hint muted">{hintStart}<code>CHAN</code>{hintMiddle}<code>_UPD</code>{hintEnd}</p>
<div class="table-wrap">
  {#if rows.length === 0}
    <p class="empty muted">{i18n.t.changesTab.empty}</p>
  {:else}
    <table>
      <tbody>
        {#each rows as r (r.xref)}
          <tr onclick={() => open(r)}>
            <td class="when">{fmt.format(r.when)}</td>
            <td class="kind">{KIND[r.tag] ?? r.tag}</td>
            <td class="who">
              {r.label}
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
  .opts {
    display: flex;
    gap: 1rem;
    align-items: center;
    font-size: 0.88rem;
  }
  .hint {
    margin: 0;
    font-size: 0.85rem;
    max-width: 60rem;
  }
  .table-wrap {
    flex: 1;
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.92rem;
  }
  td {
    padding: 0.4rem 0.75rem;
    border-bottom: 1px solid var(--neutral);
    vertical-align: top;
  }
  tbody tr {
    cursor: pointer;
  }
  tbody tr:hover {
    background: var(--accent-soft);
  }
  .when,
  .kind,
  .src {
    width: 1%;
    white-space: nowrap;
  }
  .who {
    font-weight: 600;
  }
  .years {
    font-weight: 400;
    color: var(--muted);
    margin-left: 0.4rem;
    font-size: 0.85em;
  }
  .empty {
    padding: 1rem;
    margin: 0;
  }
  .muted {
    color: var(--muted);
  }
  select {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    padding: 0.3rem;
  }
</style>
