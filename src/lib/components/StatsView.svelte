<script lang="ts">
  /**
   * Statistik (Plan 4.5): Überblick (Lebenserwartung, häufigste Namen und
   * Orte, Altersverteilung, Rekorde) und Jahrestage („heute vor … Jahren“,
   * die nächsten Tage).
   */
  import { anniversaries, lifespanOf, livingPersons, nameOf, treeStatistics, type CountEntry } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { ui } from "../ui.svelte";
  import { treeSettings } from "../settings.svelte";
  import { i18n } from "../i18n.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import CalendarDays from "@lucide/svelte/icons/calendar-days";

  let tab = $state<"overview" | "days">("overview");
  let range = $state(0);
  let onlyLiving = $state(false);

  const stats = $derived(app.model ? treeStatistics(app.model) : null);
  const living = $derived(app.model ? livingPersons(app.model, { years: treeSettings.data.privacy.years }) : new Set<string>());
  const days = $derived(
    app.model
      ? anniversaries(app.model, new Date(), range, onlyLiving ? { tags: ["BIRT", "MARR"], onlyXrefs: living } : {})
      : [],
  );

  const name = (x: string) => {
    const p = app.model?.individual(x);
    return p ? nameOf(p).full : x;
  };
  const yrs = (n: number | undefined) => (n === undefined ? "–" : i18n.t.statsView.yearsDecimal(n));
  const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
  const max = (xs: CountEntry[]) => Math.max(1, ...xs.map((x) => x.count));
  const dayFmt = new Intl.DateTimeFormat(i18n.intl, { day: "numeric", month: "long" });
</script>

{#snippet bars(title: string, items: CountEntry[])}
  <section>
    <h3>{title}</h3>
    {#if items.length === 0}<p class="muted small">{i18n.t.statsView.noData}</p>{/if}
    <ul class="bars">
      {#each items as it (it.label)}
        {@const m = max(items)}
        <li>
          <span class="lbl" title={it.label}>{it.label}</span>
          <span class="bar" aria-hidden="true"><span style="width:{(it.count / m) * 100}%"></span></span>
          <span class="num">{it.count}</span>
        </li>
      {/each}
    </ul>
  </section>
{/snippet}

<div class="stats">
  <div class="tabs" role="tablist">
    <button role="tab" aria-selected={tab === "overview"} class:active={tab === "overview"} onclick={() => (tab = "overview")}>{i18n.t.statsView.tabOverview}</button>
    <button role="tab" aria-selected={tab === "days"} class:active={tab === "days"} onclick={() => (tab = "days")}>{i18n.t.statsView.tabDays}</button>
  </div>

  {#if tab === "overview" && stats}
    <div class="grid">
      <section class="kpis">
        <div><strong>{stats.persons}</strong><span>{i18n.t.statsView.persons}</span></div>
        <div><strong>{stats.families}</strong><span>{i18n.t.statsView.families}</span></div>
        <div><strong>{i18n.t.statsView.percentPair(pct(stats.male, stats.persons), pct(stats.female, stats.persons))}</strong><span>{i18n.t.statsView.maleFemale}</span></div>
        <div><strong>{yrs(stats.avgAge)}</strong><span>{i18n.t.statsView.avgAgeAtDeath(yrs(stats.medianAge))}</span></div>
        <div><strong>{stats.avgChildren === undefined ? "–" : i18n.t.statsView.decimal(stats.avgChildren)}</strong><span>{i18n.t.statsView.childrenPerFamily}</span></div>
        <div><strong>{stats.marriageAgeMale === undefined ? "–" : i18n.t.statsView.decimal(stats.marriageAgeMale)} / {yrs(stats.marriageAgeFemale)}</strong><span>{i18n.t.statsView.marriageAge}</span></div>
      </section>

      <section>
        <h3>{i18n.t.statsView.byCentury}</h3>
        <table>
          <thead><tr><th>{i18n.t.statsView.colBorn}</th><th class="num">{i18n.t.statsView.colPersons}</th><th class="num">{i18n.t.statsView.colWithAge}</th><th class="num">{i18n.t.statsView.colAvgAge}</th></tr></thead>
          <tbody>
            {#each stats.byCentury as c (c.century)}
              <tr><td class="nowrap">{c.century}–{c.century + 99}</td><td class="num">{c.persons}</td><td class="num">{c.withAge}</td><td class="num nowrap">{yrs(c.avgAge)}</td></tr>
            {/each}
          </tbody>
        </table>
        <p class="muted small">{i18n.t.statsView.byCenturyHint}</p>
      </section>

      {@render bars(i18n.t.statsView.ageAtDeath, stats.ageGroups)}
      {@render bars(i18n.t.statsView.topSurnames, stats.surnames)}
      {@render bars(i18n.t.statsView.topGivenMale, stats.givenMale)}
      {@render bars(i18n.t.statsView.topGivenFemale, stats.givenFemale)}
      {@render bars(i18n.t.statsView.topBirthPlaces, stats.birthPlaces)}

      <section>
        <h3>{i18n.t.statsView.records}</h3>
        <h4>{i18n.t.statsView.oldest}</h4>
        <ol>
          {#each stats.oldest as o (o.xref)}
            <li><button class="link" onclick={() => app.show(o.xref)}>{name(o.xref)}</button> – {i18n.t.statsView.years(Math.floor(o.age))}</li>
          {/each}
        </ol>
        <h4>{i18n.t.statsView.mostChildren}</h4>
        <ol>
          {#each stats.mostChildren as f (f.famXref)}
            {@const fam = app.model?.family(f.famXref)}
            {@const ps = fam ? app.model!.parentsIn(fam) : []}
            <li>
              {#each ps as p, i (p.xref)}{#if i > 0}{" & "}{/if}<button class="link" onclick={() => app.show(p.xref!)}>{nameOf(p).full}</button>{/each}
              – {i18n.t.statsView.childrenCount(f.children)}
            </li>
          {/each}
        </ol>
      </section>
    </div>
  {:else if tab === "days"}
    <div class="opts">
      <select bind:value={range} aria-label={i18n.t.statsView.rangeLabel}>
        <option value={0}>{i18n.t.statsView.rangeToday}</option>
        <option value={7}>{i18n.t.statsView.rangeDays(7)}</option>
        <option value={30}>{i18n.t.statsView.rangeDays(30)}</option>
        <option value={365}>{i18n.t.statsView.rangeYear}</option>
      </select>
      <label><input type="checkbox" bind:checked={onlyLiving} /> {i18n.t.statsView.onlyLiving}</label>
      <button class="calendar" data-action="calendar" onclick={() => ui.open("calendar")}><CalendarDays size={16} /> {i18n.t.calendarDialog.open}</button>
    </div>
    {#if days.length === 0}
      <section>
        <EmptyState icon={CalendarDays} title={i18n.t.statsView.noDaysTitle} text={i18n.t.statsView.noDaysText} />
      </section>
    {:else}
      <table class="days">
        <tbody>
          {#each days as d, i (i)}
            {@const when = new Date(new Date().getFullYear(), d.month - 1, d.day)}
            <tr
              tabindex="0"
              onclick={() => app.show(d.xref)}
              onkeydown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                app.show(d.xref);
              }}
            >
              <td class="when">{d.inDays === 0 ? i18n.t.statsView.today : d.inDays === 1 ? i18n.t.statsView.tomorrow : dayFmt.format(when)}</td>
              <td>
                <strong>{name(d.xref)}</strong>
                {#if d.tag === "MARR" && d.famXref}
                  {@const fam = app.model?.family(d.famXref)}
                  {@const other = fam ? app.model!.parentsIn(fam).find((p) => p.xref !== d.xref) : undefined}
                  {#if other}&amp; {nameOf(other).full}{/if}
                {/if}
                <span class="muted">{app.model?.individual(d.xref) ? lifespanOf(app.model.individual(d.xref)!) : ""}</span>
              </td>
              <td>{i18n.t.statsView.anniversary(d.label, d.years, d.day, d.month, d.year)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  {/if}
</div>

<style>
  .stats {
    height: 100%;
    overflow-y: auto;
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr));
    gap: 0.75rem;
  }
  section {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: 1rem;
  }
  h3 {
    margin: 0 0 0.75rem;
    font-size: var(--fs-md);
    font-weight: 600;
  }
  h4 {
    margin: 0.75rem 0 0.25rem;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  h3 + h4 {
    margin-top: 0;
  }
  .kpis {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(11rem, 1fr));
    gap: 1rem;
  }
  .kpis div {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .kpis strong {
    font-size: var(--fs-xl);
    line-height: 1.2;
  }
  .kpis span {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .bars {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .bars li {
    display: grid;
    grid-template-columns: 9rem 1fr 2.5rem;
    gap: 0.5rem;
    align-items: center;
    font-size: var(--fs-sm);
    padding: 0.15rem 0;
  }
  .lbl {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bar {
    background: var(--hover);
    border-radius: var(--r-sm);
    height: 0.6rem;
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    border-radius: var(--r-sm);
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .nowrap {
    white-space: nowrap;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th,
  td {
    text-align: left;
    padding: 0.4rem 0.5rem;
    border-bottom: 1px solid var(--border);
  }
  th {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
    vertical-align: bottom;
  }
  th:first-child,
  td:first-child {
    padding-left: 0;
  }
  th:last-child,
  td:last-child {
    padding-right: 0;
  }
  tbody tr:last-child td {
    border-bottom: none;
  }
  th.num,
  td.num {
    text-align: right;
  }
  /* Jahrestage: Liste als Karte */
  .days {
    border-collapse: separate;
    border-spacing: 0;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  .days td,
  .days td:first-child,
  .days td:last-child {
    padding: 0.5rem 0.75rem;
  }
  .days tr {
    cursor: pointer;
  }
  .days tr:hover {
    background: var(--hover);
  }
  .days tr:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: -2px;
    box-shadow: none;
  }
  .when {
    white-space: nowrap;
    width: 1%;
    font-weight: 600;
  }
  .opts {
    display: flex;
    gap: 1rem;
    align-items: center;
    flex-wrap: wrap;
  }
  .opts .calendar {
    margin-left: auto;
  }
  .small {
    font-size: var(--fs-sm);
  }
  p.small {
    margin: 0.75rem 0 0;
  }
  ol {
    margin: 0;
    padding-left: 1.25rem;
  }
  ol li {
    padding: 0.1rem 0;
  }
</style>
