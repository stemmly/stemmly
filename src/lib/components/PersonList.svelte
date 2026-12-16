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
  import EmptyState from "./ui/EmptyState.svelte";
  import PortraitToggle from "./PortraitToggle.svelte";
  import { initialsOf, personPortrait } from "../portraits.svelte";
  import ArrowUp from "@lucide/svelte/icons/arrow-up";
  import ArrowDown from "@lucide/svelte/icons/arrow-down";
  import SearchX from "@lucide/svelte/icons/search-x";

  interface Row {
    xref: string;
    name: string;
    person: PersonName;
    /** Weitere Namen (Geburts-/Ehenamen …) für die Anzeige unter dem Hauptnamen. */
    others: string[];
    surname: string;
    norm: string;
    birth: When;
    birthKey: number;
    death: When;
    deathKey: number;
  }

  /** Datum und Ort eines Ereignisses, getrennt für die Anzeige. */
  interface When {
    date: string;
    place: string;
    /** „Datum, Ort“ – für Suche und Tooltip. */
    text: string;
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
      const when = (e?: { dateText?: string; place?: string }): When => ({
        date: e?.dateText ?? "",
        place: e?.place ?? "",
        text: [e?.dateText, e?.place].filter(Boolean).join(", "),
      });
      const b = when(birth);
      const d = when(death);
      const all = allNameTexts(indi);
      return {
        xref: indi.xref!,
        name: n.full,
        person: n,
        others: all.filter((t) => t !== n.full && t !== n.nickname),
        surname: surnameSortKey(n, prefs.value.sortIgnorePrefix),
        norm: normalize(`${all.join(" ")} ${b.text} ${d.text}`),
        birth: b,
        birthKey: (birth?.date && dateSortKey(birth.date)) ?? Number.MAX_SAFE_INTEGER,
        death: d,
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

  const ariaSort = (by: typeof sortBy) => (sortBy === by ? (asc ? "ascending" : "descending") : "none");

  function resetFilter() {
    filter = "";
    filters.activeId = null;
  }

  /** Enter/Leertaste öffnet die Person, Pfeiltasten wandern durch die Zeilen. */
  function onRowKey(e: KeyboardEvent, xref: string) {
    const row = e.currentTarget as HTMLTableRowElement;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      app.show(xref);
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const next = e.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
      (next as HTMLElement | null)?.focus();
    }
  }
</script>

{#snippet sortHead(by: typeof sortBy, label: string)}
  <th aria-sort={ariaSort(by)}>
    <button onclick={() => sort(by)}>
      {label}
      {#if sortBy === by}
        {#if asc}<ArrowUp size={14} />{:else}<ArrowDown size={14} />{/if}
      {/if}
    </button>
  </th>
{/snippet}

{#snippet whenCell(w: When)}
  <td title={w.text || undefined}>
    {#if w.date}<span class="date">{w.date}</span>{/if}
    {#if w.place}<span class="place">{w.place}</span>{/if}
  </td>
{/snippet}

<div class="list">
  <div class="bar">
    <input type="search" placeholder={i18n.t.common.filterPlaceholder} aria-label={i18n.t.personList.searchLabel} bind:value={filter} />
    <FilterSelect bind:value={filters.activeId} />
    <PortraitToggle />
    <span class="muted count" aria-live="polite">{i18n.t.personList.countOf(visible.length, rows.length)}</span>
  </div>
  {#if visible.length === 0 && rows.length > 0}
    <div class="table-wrap empty">
      <EmptyState icon={SearchX} title={i18n.t.empty.noMatches} text={i18n.t.empty.noMatchesText}>
        <button onclick={resetFilter}>{i18n.t.empty.resetFilter}</button>
      </EmptyState>
    </div>
  {:else}
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            {@render sortHead("name", i18n.t.common.name)}
            {@render sortHead("birth", i18n.t.personList.birth)}
            {@render sortHead("death", i18n.t.personList.death)}
          </tr>
        </thead>
        <tbody>
          {#each visible as r (r.xref)}
            <tr
              class:selected={app.detailXref === r.xref}
              aria-current={app.detailXref === r.xref ? "true" : undefined}
              tabindex="0"
              onclick={() => app.show(r.xref)}
              onkeydown={(e) => onRowKey(e, r.xref)}
            >
              <td title={r.others.length ? `${r.name} (${r.others.join("; ")})` : r.name}>
                {#if prefs.value.chartPortraits && app.model}
                  {@const indi = app.model.individual(r.xref)}
                  {@const href = indi ? personPortrait(app.model, indi) : null}
                  {#if href}<img class="portrait" src={href} alt="" />{:else}<span class="portrait initials" aria-hidden="true">{indi ? initialsOf(indi) : ""}</span>{/if}
                {/if}
                <span class="name"><NameText name={r.person} /></span>
                {#each tags.of(r.xref) as t (t.id)}<span class="tagdot" style="background:{t.color}" title={t.name}></span>{/each}
                {#if r.others.length}<span class="other-names">({r.others.join("; ")})</span>{/if}
              </td>
              {@render whenCell(r.birth)}
              {@render whenCell(r.death)}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

<style>
  .list {
    height: 100%;
    display: flex;
    flex-direction: column;
    padding: 1rem;
    gap: 0.75rem;
  }

  .bar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
  }

  .portrait {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    vertical-align: middle;
    margin-right: 0.5rem;
    object-fit: cover;
    border: 1px solid var(--border);
  }

  .portrait.initials {
    background: var(--panel-2);
    color: var(--muted);
    font-size: var(--fs-xs);
    font-weight: 600;
  }

  .bar input[type="search"] {
    width: 18rem;
    max-width: 100%;
  }

  .count {
    margin-left: auto;
    font-size: var(--fs-sm);
    white-space: nowrap;
  }

  .tagdot {
    display: inline-block;
    width: 0.5rem;
    height: 0.5rem;
    border-radius: 50%;
    margin-left: 0.25rem;
  }

  .other-names {
    color: var(--muted);
    font-size: var(--fs-sm);
    margin-left: 0.25rem;
  }

  .table-wrap {
    overflow-y: auto;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }

  .table-wrap.empty {
    flex: 1;
  }

  /* feste Spaltenbreiten: lange Orte werden gekürzt statt umbrochen */
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--panel-2);
    text-align: left;
    padding: 0;
    box-shadow: inset 0 -1px 0 var(--border);
  }

  th:first-child {
    width: 34%;
  }

  th button {
    width: 100%;
    justify-content: flex-start;
    text-align: left;
    border: none;
    background: none;
    padding: 0.5rem 0.75rem;
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
    border-radius: 0;
  }

  th[aria-sort="ascending"] button,
  th[aria-sort="descending"] button {
    color: var(--text);
  }

  td {
    padding: 0.45rem 0.75rem;
    border-bottom: 1px solid var(--border);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  tbody tr:last-child td {
    border-bottom: none;
  }

  .date + .place {
    margin-left: 0.25rem;
  }

  .place {
    color: var(--muted);
  }

  /* Zeilen sind Schaltflächen: ohne Textauswahl, sonst blendet der Klick
     (Textmarke in der Zelle) die Auslassungspunkte der Zeile aus */
  tbody tr {
    cursor: pointer;
    user-select: none;
  }

  tbody tr:hover {
    background: var(--hover);
  }

  /* Fokusring innen, damit ihn der Tabellenrand nicht abschneidet */
  tbody tr:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: -2px;
    box-shadow: none;
  }

  tr.selected,
  tr.selected:hover {
    background: var(--accent-soft);
  }

  tr.selected td:first-child {
    box-shadow: inset 3px 0 0 var(--accent-text);
  }

  tr.selected .name {
    font-weight: 600;
  }
</style>
