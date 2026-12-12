<script lang="ts">
  /**
   * „Prüfen": Unstimmigkeiten in den Lebensdaten und Forschungslücken als
   * abarbeitbare Listen. Klick auf eine Zeile öffnet die Person.
   */
  import { app } from "../state.svelte";
  import { analysis, issueKey } from "../analysis.svelte";
  import { treeSettings } from "../settings.svelte";
  import RulesDialog from "./RulesDialog.svelte";
  import MergeDialog from "./MergeDialog.svelte";
  import ChangesTab from "./ChangesTab.svelte";
  import TasksTab from "./TasksTab.svelte";
  import { DEFAULT_DUPLICATE_THRESHOLD, duplicateKey, findDuplicates, type DuplicateCandidate } from "@stemmly/gedcom-core";
  import {
    gapLabels,
    integrityLabels,
    integrityKey,
    lifespanOf,
    nameOf,
    repairIntegrity,
    setDateValue,
    type GapCategory,
    type IntegrityIssue,
    type InvalidDate,
  } from "@stemmly/gedcom-core";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";

  let showChecked = $state(false);
  let showRules = $state(false);
  let comparing = $state<DuplicateCandidate | null>(null);
  let category = $state<GapCategory>("noBirth");
  let filter = $state("");

  const categories = Object.keys(gapLabels()) as GapCategory[];

  const gapCounts = $derived.by(() => {
    const counts = Object.fromEntries(categories.map((c) => [c, 0])) as Record<GapCategory, number>;
    for (const g of analysis.gaps) counts[g.category] += 1;
    return counts;
  });

  function person(xref: string | undefined) {
    return xref ? app.model?.individual(xref) : undefined;
  }

  function label(xref: string | undefined): string {
    const p = person(xref);
    return p ? nameOf(p).full : "—";
  }

  function matches(...texts: (string | undefined)[]): boolean {
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    if (terms.length === 0) return true;
    const hay = normalize(texts.filter(Boolean).join(" "));
    return terms.every((t) => hay.includes(t));
  }

  const openIssues = $derived(analysis.issues.filter((i) => !analysis.checked.has(issueKey(i))));

  const issueRows = $derived(
    (showChecked ? analysis.issues : openIssues)
      .filter((i) => matches(label(i.xref), label(i.otherXref), i.message))
      .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1)),
  );

  const gapRows = $derived(
    analysis.gaps
      .filter((g) => g.category === category)
      .filter((g) => matches(label(g.xref), g.detail))
      .sort((a, b) => label(a.xref).localeCompare(label(b.xref), "de")),
  );

  // --- Duplikate (nur berechnet, solange der Reiter offen ist) ---

  const dupSettings = $derived(treeSettings.data.duplicates);
  const threshold = $derived(dupSettings.threshold ?? DEFAULT_DUPLICATE_THRESHOLD);
  const duplicates = $derived(
    app.researchTab === "duplicates" && app.model
      ? findDuplicates(app.model, { threshold, ignored: dupSettings.ignored })
      : [],
  );
  const dupRows = $derived(duplicates.filter((d) => matches(label(d.a), label(d.b))));

  function ignoreDuplicate(d: DuplicateCandidate) {
    void treeSettings.update({
      duplicates: { ...dupSettings, ignored: [...dupSettings.ignored, duplicateKey(d.a, d.b)] },
    });
    comparing = null;
  }

  // --- Integrität ---

  const dateRows = $derived(analysis.invalidDates.filter((d) => matches(label(d.personXref), d.raw, d.label)));
  const integrityRows = $derived(
    analysis.integrity
      .filter((i) => matches(label(i.personXref), i.message, integrityLabels()[i.code]))
      .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "error" ? -1 : 1)),
  );
  const integrityCount = $derived(analysis.invalidDates.length + analysis.integrity.length);
  const autoDates = $derived(dateRows.filter((d) => d.kind === "date"));

  function applyDates(items: InvalidDate[]) {
    if (!items.length) return;
    app.commit(() => {
      for (const d of items) setDateValue(d.node, d.suggestion);
    });
  }

  function repair(issue: IntegrityIssue) {
    app.commit((m) => {
      repairIntegrity(m, issue);
    });
  }

  function open(xref: string | undefined) {
    if (xref) app.show(xref);
  }
</script>

<div class="research">
  <div class="bar">
    <div class="tabs" role="tablist">
      <button role="tab" aria-selected={app.researchTab === "issues"} class:active={app.researchTab === "issues"} onclick={() => (app.researchTab = "issues")}>
        {i18n.t.researchView.tabIssues} <span class="count">{openIssues.length}</span>
      </button>
      <button role="tab" aria-selected={app.researchTab === "gaps"} class:active={app.researchTab === "gaps"} onclick={() => (app.researchTab = "gaps")}>
        {i18n.t.researchView.tabGaps} <span class="count">{analysis.gaps.length}</span>
      </button>
      <button
        role="tab"
        aria-selected={app.researchTab === "integrity"}
        class:active={app.researchTab === "integrity"}
        onclick={() => (app.researchTab = "integrity")}
      >
        {i18n.t.researchView.tabIntegrity} <span class="count" class:alert={integrityCount > 0}>{integrityCount}</span>
      </button>
      <button
        role="tab"
        aria-selected={app.researchTab === "duplicates"}
        class:active={app.researchTab === "duplicates"}
        onclick={() => (app.researchTab = "duplicates")}
      >
        {i18n.t.researchView.tabDuplicates}{#if app.researchTab === "duplicates"}<span class="count">{duplicates.length}</span>{/if}
      </button>
      <button
        role="tab"
        aria-selected={app.researchTab === "changes"}
        class:active={app.researchTab === "changes"}
        onclick={() => (app.researchTab = "changes")}
      >
        {i18n.t.researchView.tabChanges}
      </button>
      <button
        role="tab"
        aria-selected={app.researchTab === "tasks"}
        class:active={app.researchTab === "tasks"}
        onclick={() => (app.researchTab = "tasks")}
      >
        {i18n.t.researchView.tabTasks}
      </button>
    </div>
    <input type="search" placeholder={i18n.t.common.filterPlaceholder} bind:value={filter} />
    {#if app.researchTab === "issues"}
      <label class="muted"><input type="checkbox" bind:checked={showChecked} /> {i18n.t.researchView.showChecked}</label>
      <button onclick={() => (showRules = true)} title={i18n.t.researchView.rulesTitle}>{i18n.t.researchView.rules}</button>
    {/if}
  </div>

  {#if treeSettings.error}<p class="hint err">{treeSettings.error}</p>{/if}

  {#if app.researchTab === "issues"}
    <p class="hint muted">{i18n.t.researchView.issuesHint}</p>
    <div class="table-wrap">
      {#if issueRows.length === 0}
        <p class="empty muted">{i18n.t.researchView.noIssues}</p>
      {:else}
        <table>
          <tbody>
            {#each issueRows as i (issueKey(i))}
              {@const checked = analysis.checked.has(issueKey(i))}
              <tr class:checked onclick={() => app.show(i.xref)}>
                <td class="sev">
                  <span class="badge {i.severity}">{i.severity === "error" ? i18n.t.researchView.severityError : i18n.t.researchView.severityWarning}</span>
                </td>
                <td class="who">
                  {label(i.xref)}
                  <span class="years">{person(i.xref) ? lifespanOf(person(i.xref)!) : ""}</span>
                </td>
                <td>{i.message}</td>
                <td class="act">
                  <button
                    title={checked ? i18n.t.researchView.markOpenTitle : i18n.t.researchView.markCheckedTitle}
                    onclick={(e) => {
                      e.stopPropagation();
                      analysis.setChecked(i, !checked);
                    }}
                  >
                    {checked ? i18n.t.researchView.markOpen : i18n.t.researchView.markChecked}
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  {:else if app.researchTab === "duplicates"}
    <p class="hint muted">
      {i18n.t.researchView.duplicatesHint}
      <label class="thr">
        {i18n.t.researchView.minScore}
        <select
          value={String(threshold)}
          onchange={(e) => treeSettings.update({ duplicates: { ...dupSettings, threshold: Number(e.currentTarget.value) } })}
        >
          {#each [40, 50, 60, 70, 80, 90] as t (t)}<option value={String(t)}>{t}</option>{/each}
        </select>
      </label>
      {#if dupSettings.ignored.length}
        <button
          class="link"
          onclick={() => treeSettings.update({ duplicates: { ...dupSettings, ignored: [] } })}
          title={i18n.t.researchView.showIgnoredTitle}
        >{i18n.t.researchView.showIgnored(dupSettings.ignored.length)}</button>
      {/if}
    </p>
    <div class="table-wrap">
      {#if dupRows.length === 0}
        <p class="empty muted">{i18n.t.researchView.noDuplicates}</p>
      {:else}
        <table>
          <tbody>
            {#each dupRows as d (duplicateKey(d.a, d.b))}
              <tr onclick={() => app.show(d.a)}>
                <td class="sev"><span class="score" title={i18n.t.researchView.scoreTitle}>{d.score}</span></td>
                <td class="who">
                  {label(d.a)} <span class="years">{person(d.a) ? lifespanOf(person(d.a)!) : ""}</span>
                </td>
                <td class="who">
                  {label(d.b)} <span class="years">{person(d.b) ? lifespanOf(person(d.b)!) : ""}</span>
                </td>
                <td class="small muted">{d.reasons.join(", ")}</td>
                <td class="act">
                  {#if app.canEdit}
                    <button
                      onclick={(e) => {
                        e.stopPropagation();
                        comparing = d;
                      }}>{i18n.t.researchView.compare}</button
                    >
                    <button
                      onclick={(e) => {
                        e.stopPropagation();
                        ignoreDuplicate(d);
                      }}>{i18n.t.researchView.notDuplicate}</button
                    >
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  {:else if app.researchTab === "integrity"}
    <p class="hint muted">{i18n.t.researchView.integrityHint}</p>
    <div class="table-wrap">
      {#if dateRows.length === 0 && integrityRows.length === 0}
        <p class="empty muted">{i18n.t.researchView.noIntegrity}</p>
      {/if}
      {#if dateRows.length > 0}
        <div class="section-head">
          <h3>{i18n.t.researchView.invalidDates} <span class="count">{dateRows.length}</span></h3>
          {#if app.canEdit && autoDates.length > 0}
            <button onclick={() => applyDates(autoDates)}>
              {i18n.t.researchView.fixAllDates(autoDates.length)}
            </button>
          {/if}
        </div>
        <table>
          <tbody>
            {#each dateRows as d (d.node)}
              <tr onclick={() => open(d.personXref)}>
                <td class="who">
                  {label(d.personXref)}
                  <span class="years">{d.label}</span>
                </td>
                <td>
                  <code>{d.raw}</code>
                  {#if d.reason}<div class="small err">{d.reason}</div>{/if}
                </td>
                <td>→ {d.display}</td>
                <td class="act">
                  {#if app.canEdit}
                    <button
                      title={d.kind === "date" ? i18n.t.researchView.saveAsTitle(d.suggestion) : i18n.t.researchView.markAsTextTitle}
                      onclick={(e) => {
                        e.stopPropagation();
                        applyDates([d]);
                      }}
                    >
                      {d.kind === "date" ? i18n.t.researchView.fixDate : i18n.t.researchView.markAsText}
                    </button>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
      {#if integrityRows.length > 0}
        <div class="section-head">
          <h3>{i18n.t.researchView.linksAndRecords} <span class="count">{integrityRows.length}</span></h3>
        </div>
        <table>
          <tbody>
            {#each integrityRows as i (integrityKey(i))}
              <tr onclick={() => open(i.personXref)} class:static={!i.personXref}>
                <td class="sev">
                  <span class="badge {i.severity}">{integrityLabels()[i.code]}</span>
                </td>
                <td>{i.message}</td>
                <td class="act">
                  {#if app.canEdit && i.repairLabel}
                    <button
                      onclick={(e) => {
                        e.stopPropagation();
                        repair(i);
                      }}
                    >
                      {i.repairLabel}
                    </button>
                  {:else if !i.repairLabel}
                    <span class="muted small">{i18n.t.researchView.manualRepair}</span>
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  {:else if app.researchTab === "changes"}
    <ChangesTab {filter} />
  {:else if app.researchTab === "tasks"}
    <TasksTab {filter} />
  {:else}
    <div class="chips">
      {#each categories as c (c)}
        <button class:active={category === c} onclick={() => (category = c)} title={gapLabels()[c].hint}>
          {gapLabels()[c].title} <span class="count">{gapCounts[c]}</span>
        </button>
      {/each}
    </div>
    <p class="hint muted">{gapLabels()[category].hint}</p>
    <div class="table-wrap">
      {#if gapRows.length === 0}
        <p class="empty muted">{i18n.t.researchView.noEntries}</p>
      {:else}
        <table>
          <tbody>
            {#each gapRows as g, idx (idx)}
              <tr
                onclick={() => {
                  app.show(g.xref);
                  // „Ohne Quelle“: gleich in den Editor mit den Zitat-Feldern
                  if (g.category === "noSource" && app.canEdit) app.editing = true;
                }}
              >
                <td class="who">
                  {label(g.xref)}
                  <span class="years">{person(g.xref) ? lifespanOf(person(g.xref)!) : ""}</span>
                </td>
                <td>{g.detail ?? ""}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  {/if}
</div>

{#if comparing}
  {@const c = comparing}
  <MergeDialog a={c.a} b={c.b} onClose={() => (comparing = null)} onIgnore={() => ignoreDuplicate(c)} />
{/if}
{#if showRules}
  <RulesDialog onClose={() => (showRules = false)} />
{/if}

<style>
  .research {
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
    flex-wrap: wrap;
  }
  .bar input[type="search"] {
    width: 16rem;
  }
  .tabs {
    display: inline-flex;
    gap: 0.25rem;
  }
  .tabs button.active,
  .chips button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .count {
    display: inline-block;
    min-width: 1.4em;
    padding: 0 0.35em;
    margin-left: 0.2em;
    border-radius: 999px;
    background: var(--neutral);
    color: var(--text);
    font-size: 0.8em;
    text-align: center;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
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
  tr.checked {
    opacity: 0.5;
  }
  .who {
    white-space: nowrap;
    font-weight: 600;
  }
  .years {
    font-weight: 400;
    color: var(--muted);
    margin-left: 0.4rem;
    font-size: 0.85em;
  }
  .sev,
  .act {
    width: 1%;
    white-space: nowrap;
  }
  .act button {
    font-size: 0.8rem;
    padding: 0.15rem 0.5rem;
  }
  .badge {
    font-size: 0.75rem;
    border-radius: 6px;
    padding: 0.1rem 0.45rem;
  }
  .badge.error {
    background: #fde2e1;
    color: #9b1c15;
  }
  .badge.warning {
    background: #fff1cc;
    color: #7a5600;
  }
  .empty {
    padding: 1rem;
    margin: 0;
  }
  .muted {
    color: var(--muted);
  }
  .count.alert {
    background: #fde2e1;
    color: #9b1c15;
  }
  .section-head {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.6rem 0.75rem 0.3rem;
    position: sticky;
    top: 0;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
  }
  .section-head h3 {
    margin: 0;
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }
  .section-head button {
    font-size: 0.8rem;
    padding: 0.15rem 0.5rem;
  }
  .small {
    font-size: 0.8rem;
  }
  .err {
    color: #9b1c15;
  }
  tr.static {
    cursor: default;
  }
  .score {
    display: inline-block;
    min-width: 2em;
    text-align: center;
    font-weight: 600;
    border-radius: 6px;
    background: var(--accent-soft);
    color: var(--accent);
  }
  .thr {
    margin-left: 1rem;
  }
  .link {
    border: none;
    background: none;
    color: var(--accent);
    cursor: pointer;
    font-size: 0.85rem;
  }
</style>
