<script lang="ts">
  import { app } from "../state.svelte";
  import { allNameTexts, eventOf, nameOf, surnameSortKey, type PersonName } from "@stemmly/gedcom-core";
  import NameText from "./NameText.svelte";
  import { prefs } from "../prefs.svelte";
  import { filters } from "../filters.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import { tags } from "../tags.svelte";
  import { dateSortKey } from "@stemmly/gedcom-core";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";

  interface Row {
    xref: string;
    name: string;
    person: PersonName;
    /** Weitere Namen (Geburts-/Ehenamen …) für die Anzeige unter dem Hauptnamen. */
    others: string[];
    surname: string;
    norm: string;
    birthText: string;
    birthKey: number;
    deathText: string;
    deathKey: number;
  }

  let filter = $state("");
  let sortBy = $state<"name" | "birth" | "death">("name");
  let asc = $state(true);

  const rows: Row[] = $derived.by(() => {
    if (!app.model) return [];
    return [...app.model.individuals.values()].map((indi) => {
      const n = nameOf(indi);
      const birth = eventOf(indi, "BIRT");
      const death = eventOf(indi, "DEAT");
      const fmt = (e?: { dateText?: string; place?: string }) =>
        [e?.dateText, e?.place].filter(Boolean).join(", ");
      const all = allNameTexts(indi);
      return {
        xref: indi.xref!,
        name: n.full,
        person: n,
        others: all.filter((t) => t !== n.full && t !== n.nickname),
        surname: surnameSortKey(n, prefs.value.sortIgnorePrefix),
        norm: normalize(`${all.join(" ")} ${fmt(birth)} ${fmt(death)}`),
        birthText: fmt(birth),
        birthKey: (birth?.date && dateSortKey(birth.date)) ?? Number.MAX_SAFE_INTEGER,
        deathText: fmt(death),
        deathKey: (death?.date && dateSortKey(death.date)) ?? Number.MAX_SAFE_INTEGER,
      };
    });
  });

  const visible: Row[] = $derived.by(() => {
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    const set = filters.activeSet;
    const base = set ? rows.filter((r) => set.has(r.xref)) : rows;
    const filtered = terms.length ? base.filter((r) => terms.every((t) => r.norm.includes(t))) : [...base];
    const dir = asc ? 1 : -1;
    filtered.sort((a, b) => {
      if (sortBy === "birth") return (a.birthKey - b.birthKey) * dir;
      if (sortBy === "death") return (a.deathKey - b.deathKey) * dir;
      return (a.surname.localeCompare(b.surname, "de") || a.name.localeCompare(b.name, "de")) * dir;
    });
    return filtered;
  });

  function sort(by: typeof sortBy) {
    if (sortBy === by) asc = !asc;
    else {
      sortBy = by;
      asc = true;
    }
  }

  function arrow(by: typeof sortBy): string {
    return sortBy === by ? (asc ? " ▲" : " ▼") : "";
  }
</script>

<div class="list">
  <div class="bar">
    <input type="search" placeholder={i18n.t.common.filterPlaceholder} bind:value={filter} />
    <FilterSelect bind:value={filters.activeId} />
    <span class="muted">{i18n.t.personList.countOf(visible.length, rows.length)}</span>
    <span class="prefs">
      <label title={i18n.t.personList.callNameTitle}>
        <input type="checkbox" checked={prefs.value.highlightCallName} onchange={(e) => prefs.set("highlightCallName", e.currentTarget.checked)} />
        {i18n.t.personList.callName}
      </label>
      <label title={i18n.t.personList.ignorePrefixTitle}>
        <input type="checkbox" checked={prefs.value.sortIgnorePrefix} onchange={(e) => prefs.set("sortIgnorePrefix", e.currentTarget.checked)} />
        {i18n.t.personList.ignorePrefix}
      </label>
    </span>
  </div>
  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th><button onclick={() => sort("name")}>{i18n.t.common.name}{arrow("name")}</button></th>
          <th><button onclick={() => sort("birth")}>{i18n.t.personList.birth}{arrow("birth")}</button></th>
          <th><button onclick={() => sort("death")}>{i18n.t.personList.death}{arrow("death")}</button></th>
        </tr>
      </thead>
      <tbody>
        {#each visible as r (r.xref)}
          <tr
            class:selected={app.detailXref === r.xref}
            onclick={() => app.show(r.xref)}
          >
            <td>
              <NameText name={r.person} />
              {#each tags.of(r.xref) as t (t.id)}<span class="tagdot" style="background:{t.color}" title={t.name}></span>{/each}
              {#if r.others.length}<span class="other-names">({r.others.join("; ")})</span>{/if}
            </td>
            <td>{r.birthText}</td>
            <td>{r.deathText}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</div>

<style>
  .list {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 1rem;
    gap: 0.5rem;
  }

  .bar {
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .bar input[type="search"] {
    width: 18rem;
  }

  .prefs {
    margin-left: auto;
    display: flex;
    gap: 1rem;
    font-size: 0.82rem;
    color: var(--muted);
  }

  .tagdot {
    display: inline-block;
    width: 0.55rem;
    height: 0.55rem;
    border-radius: 50%;
    margin-left: 0.3rem;
  }

  .other-names {
    color: var(--muted);
    font-size: 0.85em;
    margin-left: 0.4em;
  }

  .table-wrap {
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

  th {
    position: sticky;
    top: 0;
    background: var(--neutral);
    text-align: left;
    padding: 0;
    border-bottom: 1px solid var(--border);
  }

  th button {
    width: 100%;
    text-align: left;
    border: none;
    background: none;
    padding: 0.5rem 0.75rem;
    font-weight: 600;
    border-radius: 0;
  }

  td {
    padding: 0.4rem 0.75rem;
    border-bottom: 1px solid var(--neutral);
  }

  tbody tr {
    cursor: pointer;
  }

  tbody tr:hover {
    background: var(--accent-soft);
  }

  tr.selected {
    background: var(--accent-soft);
  }
</style>
