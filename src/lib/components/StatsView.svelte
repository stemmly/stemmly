<script lang="ts">
  /**
   * Statistik (Plan 4.5): Überblick (Lebenserwartung, häufigste Namen und
   * Orte, Altersverteilung, Rekorde) und Jahrestage („heute vor … Jahren“,
   * die nächsten Tage).
   */
  import { anniversaries, lifespanOf, livingPersons, nameOf, treeStatistics, type CountEntry } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { treeSettings } from "../settings.svelte";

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
  const yrs = (n: number | undefined) => (n === undefined ? "–" : `${n.toFixed(1).replace(".", ",")} Jahre`);
  const pct = (n: number, total: number) => (total ? Math.round((n / total) * 100) : 0);
  const max = (xs: CountEntry[]) => Math.max(1, ...xs.map((x) => x.count));
  const dayFmt = new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long" });
</script>

{#snippet bars(title: string, items: CountEntry[])}
  <section>
    <h3>{title}</h3>
    {#if items.length === 0}<p class="muted">Keine Angaben.</p>{/if}
    <ul class="bars">
      {#each items as it (it.label)}
        {@const m = max(items)}
        <li>
          <span class="lbl" title={it.label}>{it.label}</span>
          <span class="bar"><span style="width:{(it.count / m) * 100}%"></span></span>
          <span class="num">{it.count}</span>
        </li>
      {/each}
    </ul>
  </section>
{/snippet}

<div class="stats">
  <div class="tabs" role="tablist">
    <button role="tab" aria-selected={tab === "overview"} class:active={tab === "overview"} onclick={() => (tab = "overview")}>Überblick</button>
    <button role="tab" aria-selected={tab === "days"} class:active={tab === "days"} onclick={() => (tab = "days")}>Jahrestage</button>
  </div>

  {#if tab === "overview" && stats}
    <div class="grid">
      <section class="kpis">
        <div><strong>{stats.persons}</strong><span>Personen</span></div>
        <div><strong>{stats.families}</strong><span>Familien</span></div>
        <div><strong>{pct(stats.male, stats.persons)} % / {pct(stats.female, stats.persons)} %</strong><span>männlich / weiblich</span></div>
        <div><strong>{yrs(stats.avgAge)}</strong><span>mittleres Sterbealter (Median {yrs(stats.medianAge)})</span></div>
        <div><strong>{stats.avgChildren?.toFixed(1).replace(".", ",") ?? "–"}</strong><span>Kinder je Familie mit Kindern</span></div>
        <div><strong>{yrs(stats.marriageAgeMale)} / {yrs(stats.marriageAgeFemale)}</strong><span>Alter bei der ersten Heirat (Männer / Frauen)</span></div>
      </section>

      <section>
        <h3>Lebenserwartung nach Geburtsjahrhundert</h3>
        <table>
          <thead><tr><th>Geboren</th><th class="num">Personen</th><th class="num">mit Sterbealter</th><th class="num">Ø Alter</th></tr></thead>
          <tbody>
            {#each stats.byCentury as c (c.century)}
              <tr><td>{c.century}–{c.century + 99}</td><td class="num">{c.persons}</td><td class="num">{c.withAge}</td><td class="num">{yrs(c.avgAge)}</td></tr>
            {/each}
          </tbody>
        </table>
        <p class="muted small">Nur Personen mit Geburts- und Sterbedatum auf höchstens zwei Jahre genau.</p>
      </section>

      {@render bars("Sterbealter", stats.ageGroups)}
      {@render bars("Häufigste Nachnamen", stats.surnames)}
      {@render bars("Häufigste Vornamen (männlich)", stats.givenMale)}
      {@render bars("Häufigste Vornamen (weiblich)", stats.givenFemale)}
      {@render bars("Häufigste Geburtsorte", stats.birthPlaces)}

      <section>
        <h3>Rekorde</h3>
        <h4>Am ältesten geworden</h4>
        <ol>
          {#each stats.oldest as o (o.xref)}
            <li><button class="link" onclick={() => app.show(o.xref)}>{name(o.xref)}</button> – {Math.floor(o.age)} Jahre</li>
          {/each}
        </ol>
        <h4>Die meisten Kinder</h4>
        <ol>
          {#each stats.mostChildren as f (f.famXref)}
            {@const fam = app.model?.family(f.famXref)}
            {@const ps = fam ? app.model!.parentsIn(fam) : []}
            <li>
              {#each ps as p, i (p.xref)}{#if i > 0} & {/if}<button class="link" onclick={() => app.show(p.xref!)}>{nameOf(p).full}</button>{/each}
              – {f.children} Kinder
            </li>
          {/each}
        </ol>
      </section>
    </div>
  {:else if tab === "days"}
    <div class="opts">
      <select bind:value={range}>
        <option value={0}>Heute vor … Jahren</option>
        <option value={7}>nächste 7 Tage</option>
        <option value={30}>nächste 30 Tage</option>
        <option value={365}>nächstes Jahr</option>
      </select>
      <label><input type="checkbox" bind:checked={onlyLiving} /> nur Geburtstage und Hochzeitstage Lebender</label>
    </div>
    {#if days.length === 0}
      <p class="muted">Keine Jahrestage mit genauem Datum in diesem Zeitraum.</p>
    {:else}
      <table class="days">
        <tbody>
          {#each days as d, i (i)}
            {@const when = new Date(new Date().getFullYear(), d.month - 1, d.day)}
            <tr onclick={() => app.show(d.xref)}>
              <td class="when">{d.inDays === 0 ? "heute" : d.inDays === 1 ? "morgen" : dayFmt.format(when)}</td>
              <td>
                <strong>{name(d.xref)}</strong>
                {#if d.tag === "MARR" && d.famXref}
                  {@const fam = app.model?.family(d.famXref)}
                  {@const other = fam ? app.model!.parentsIn(fam).find((p) => p.xref !== d.xref) : undefined}
                  {#if other}&amp; {nameOf(other).full}{/if}
                {/if}
                <span class="muted">{app.model?.individual(d.xref) ? lifespanOf(app.model.individual(d.xref)!) : ""}</span>
              </td>
              <td>{d.label} vor {d.years} Jahren ({d.day}.{d.month}.{d.year})</td>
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
  .tabs {
    display: flex;
    gap: 0.35rem;
  }
  .tabs button.active {
    background: var(--accent);
    color: #fff;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(22rem, 1fr));
    gap: 0.75rem;
  }
  section {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.75rem 1rem;
  }
  h3 {
    margin: 0 0 0.5rem;
    font-size: 0.95rem;
  }
  h4 {
    margin: 0.5rem 0 0.25rem;
    font-size: 0.85rem;
    color: var(--muted);
  }
  .kpis {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr));
    gap: 0.75rem;
  }
  .kpis div {
    display: flex;
    flex-direction: column;
  }
  .kpis strong {
    font-size: 1.25rem;
  }
  .kpis span {
    font-size: 0.8rem;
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
    font-size: 0.85rem;
    padding: 0.1rem 0;
  }
  .lbl {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .bar {
    background: var(--neutral);
    border-radius: 3px;
    height: 0.7rem;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent);
    border-radius: 3px;
  }
  .num {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.88rem;
  }
  th,
  td {
    text-align: left;
    padding: 0.25rem 0.4rem;
    border-bottom: 1px solid var(--neutral);
  }
  th.num,
  td.num {
    text-align: right;
  }
  .days {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
  }
  .days tr {
    cursor: pointer;
  }
  .days tr:hover {
    background: var(--accent-soft);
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
    font-size: 0.88rem;
  }
  select {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    padding: 0.3rem;
  }
  .link {
    border: none;
    background: none;
    padding: 0;
    color: var(--accent);
    cursor: pointer;
    font: inherit;
  }
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: 0.78rem;
  }
  ol {
    margin: 0;
    padding-left: 1.3rem;
    font-size: 0.88rem;
  }
</style>
