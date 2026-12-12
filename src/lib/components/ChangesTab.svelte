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

  let { filter = "" }: { filter?: string } = $props();

  const RANGES = [
    { days: 1, label: "seit gestern" },
    { days: 7, label: "letzte 7 Tage" },
    { days: 30, label: "letzte 30 Tage" },
    { days: 365, label: "letztes Jahr" },
    { days: 0, label: "alle" },
  ];
  let days = $state(30);

  const KIND: Record<string, string> = { INDI: "Person", FAM: "Familie", SOUR: "Quelle", REPO: "Archiv", NOTE: "Notiz", OBJE: "Medium" };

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

  const fmt = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" });

  function open(r: ChangedRecord & { label: string }) {
    if (r.tag === "INDI") app.show(r.xref);
    else if (r.tag === "FAM") {
      const p = app.model!.parentsIn(r.node)[0] ?? app.model!.childrenIn(r.node)[0];
      if (p) app.show(p.xref!);
    } else if (r.tag === "SOUR" || r.tag === "REPO") app.view = "sources";
  }
</script>

<div class="opts">
  <select bind:value={days} title="Zeitraum">
    {#each RANGES as r (r.days)}<option value={r.days}>{r.label}</option>{/each}
  </select>
  <label title="Beim Bearbeiten das GEDCOM-Änderungsdatum (CHAN) an geänderten Datensätzen setzen. Abschalten, wenn Dateien byte-genau verglichen werden sollen.">
    <input
      type="checkbox"
      checked={treeSettings.data.changeDates}
      disabled={!app.canEdit}
      onchange={(e) => treeSettings.update({ changeDates: e.currentTarget.checked })}
    />
    Änderungsdatum (CHAN) beim Bearbeiten setzen
  </label>
</div>
<p class="hint muted">
  Zuletzt geänderte Personen, Familien und Quellen. Grundlage ist das GEDCOM-Änderungsdatum
  (<code>CHAN</code>); fehlt es, wird das MyHeritage-Datum (<code>_UPD</code>) verwendet.
</p>
<div class="table-wrap">
  {#if rows.length === 0}
    <p class="empty muted">Keine Änderungen in diesem Zeitraum.</p>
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
