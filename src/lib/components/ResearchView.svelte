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
  import SpellingTab from "./SpellingTab.svelte";
  import { DEFAULT_DUPLICATE_THRESHOLD, duplicateKey, findDuplicates, groupIssueKey, type DisconnectedGroup, type DuplicateCandidate } from "@stemmly/gedcom-core";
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
  import EmptyState from "./ui/EmptyState.svelte";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Check from "@lucide/svelte/icons/check";
  import CircleCheck from "@lucide/svelte/icons/circle-check";
  import OctagonExclamationPoint from "@lucide/svelte/icons/octagon-exclamation-point";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import SearchX from "@lucide/svelte/icons/search-x";
  import SlidersHorizontal from "@lucide/svelte/icons/sliders-horizontal";
  import TriangleExclamationPoint from "@lucide/svelte/icons/triangle-exclamation-point";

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
  /** Nicht verbundene Gruppen: offene, auf Wunsch auch die als bewusst getrennt markierten. */
  let showSeparate = $state(false);
  const separateCount = $derived(analysis.groups.groups.length - analysis.openGroups.length);
  // Ohne markierte Gruppen gibt es nichts zu zeigen: Schalter zurücksetzen
  $effect(() => {
    if (separateCount === 0) showSeparate = false;
  });
  const groupRows = $derived(
    (showSeparate ? analysis.groups.groups : analysis.openGroups).filter((g) => matches(...g.persons.map((x) => label(x)))),
  );
  const isSeparate = (g: DisconnectedGroup) => analysis.checked.has(groupIssueKey(g));
  /** So viele Namen je Gruppe; der Rest als „und N weitere“. */
  const GROUP_NAMES = 4;
  const integrityCount = $derived(analysis.invalidDates.length + analysis.integrity.length + analysis.openGroups.length);
  const autoDates = $derived(dateRows.filter((d) => d.kind === "date"));

  function applyDates(items: InvalidDate[]) {
    if (!items.length) return;
    app.commit(() => {
      for (const d of items) setDateValue(d.node, d.suggestion);
    }, items.length > 1);
  }

  function repair(issue: IntegrityIssue) {
    app.commit((m) => {
      repairIntegrity(m, issue);
    }, true);
  }

  function open(xref: string | undefined) {
    if (xref) app.show(xref);
  }

  function openGap(g: { xref: string; category: GapCategory }) {
    app.show(g.xref);
    // „Ohne Quelle“, „Ereignis ohne Quelle“: gleich in den Editor mit den Zitat-Feldern
    if ((g.category === "noSource" || g.category === "uncited") && app.canEdit) app.editing = true;
  }

  const TABS = [
    { id: "issues", label: () => i18n.t.researchView.tabIssues },
    { id: "gaps", label: () => i18n.t.researchView.tabGaps },
    { id: "integrity", label: () => i18n.t.researchView.tabIntegrity },
    { id: "duplicates", label: () => i18n.t.researchView.tabDuplicates },
    { id: "spelling", label: () => i18n.t.researchView.tabSpelling },
    { id: "changes", label: () => i18n.t.researchView.tabChanges },
    { id: "tasks", label: () => i18n.t.researchView.tabTasks },
  ] as const;

  /** Zähler am Reiter; `undefined` = kein Zähler. */
  function tabCount(id: (typeof TABS)[number]["id"]): number | undefined {
    if (id === "issues") return openIssues.length;
    if (id === "gaps") return analysis.gaps.length;
    if (id === "integrity") return integrityCount;
    if (id === "duplicates" && app.researchTab === "duplicates") return duplicates.length;
    return undefined;
  }

  /** Pfeiltasten wechseln den Reiter (wie bei Reitern üblich). */
  function tabKey(e: KeyboardEvent) {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const idx = TABS.findIndex((t) => t.id === app.researchTab);
    const next = TABS[(idx + step + TABS.length) % TABS.length];
    app.researchTab = next.id;
    (e.currentTarget as HTMLElement).querySelector<HTMLElement>(`[data-tab="${next.id}"]`)?.focus();
  }
</script>

<!-- Schweregrad: Icon und Wort, nicht nur Farbe -->
{#snippet severity(level: "error" | "warning", text: string, hidden?: string)}
  <span class="badge {level}">
    {#if level === "error"}<OctagonExclamationPoint size={13} />{:else}<TriangleExclamationPoint size={13} />{/if}{#if hidden}<span class="sr-only">{hidden}: </span>{/if}{text}</span>
{/snippet}

<!-- Person in einer Zeile: Knopf, damit sie auch per Tastatur erreichbar ist -->
{#snippet who(xref: string | undefined, onopen: () => void, note?: string)}
  {#if person(xref)}
    <button
      class="person"
      onclick={(e) => {
        e.stopPropagation();
        onopen();
      }}>{label(xref)}</button
    >
  {:else}
    {label(xref)}
  {/if}
  <span class="years">{note ?? (person(xref) ? lifespanOf(person(xref)!) : "")}</span>
{/snippet}

{#snippet noMatches()}
  <EmptyState icon={SearchX} title={i18n.t.researchView.noMatches} text={i18n.t.researchView.noMatchesText}>
    <button onclick={() => (filter = "")}>{i18n.t.researchView.clearFilter}</button>
  </EmptyState>
{/snippet}

<div class="research">
  <div class="bar">
    <!-- svelte-ignore a11y_interactive_supports_focus -->
    <div class="tabs" role="tablist" aria-label={i18n.t.researchView.tabsLabel} onkeydown={tabKey}>
      {#each TABS as tab (tab.id)}
        {@const count = tabCount(tab.id)}
        <button
          role="tab"
          data-tab={tab.id}
          aria-selected={app.researchTab === tab.id}
          tabindex={app.researchTab === tab.id ? 0 : -1}
          class:active={app.researchTab === tab.id}
          onclick={() => (app.researchTab = tab.id)}
        >
          {tab.label()}{#if count !== undefined}{" "}<span class="count" class:alert={tab.id === "integrity" && count > 0}>{count}</span>{/if}
        </button>
      {/each}
    </div>
    <input
      type="search"
      class="filter"
      placeholder={i18n.t.common.filterPlaceholder}
      aria-label={i18n.t.researchView.filterLabel}
      bind:value={filter}
    />
  </div>

  {#if treeSettings.error}<p class="error" role="alert">{treeSettings.error}</p>{/if}

  {#if app.researchTab === "issues"}
    <p class="intro">{i18n.t.researchView.issuesHint}</p>
    <div class="opts">
      <label class="check"><input type="checkbox" bind:checked={showChecked} /> {i18n.t.researchView.showChecked}</label>
      <button class="compact" onclick={() => (showRules = true)} title={i18n.t.researchView.rulesTitle}>
        <SlidersHorizontal size={15} />{i18n.t.researchView.rules}
      </button>
    </div>
    <div class="table-wrap">
      {#if issueRows.length === 0}
        {#if filter.trim()}
          {@render noMatches()}
        {:else}
          <EmptyState positive icon={CircleCheck} title={i18n.t.researchView.noIssues} text={i18n.t.researchView.noIssuesText} />
        {/if}
      {:else}
        <table>
          <tbody>
            {#each issueRows as i (issueKey(i))}
              {@const checked = analysis.checked.has(issueKey(i))}
              <tr class:checked onclick={() => app.show(i.xref)}>
                <td class="sev">
                  {@render severity(i.severity, i.severity === "error" ? i18n.t.researchView.severityError : i18n.t.researchView.severityWarning)}
                </td>
                <td class="who">{@render who(i.xref, () => app.show(i.xref))}</td>
                <td>{i.message}</td>
                <td class="act">
                  <button
                    title={checked ? i18n.t.researchView.markOpenTitle : i18n.t.researchView.markCheckedTitle}
                    onclick={(e) => {
                      e.stopPropagation();
                      analysis.setChecked(i, !checked);
                    }}
                  >
                    {#if checked}<RotateCcw size={14} />{:else}<Check size={14} />{/if}<span class="lbl">{checked ? i18n.t.researchView.markOpen : i18n.t.researchView.markChecked}</span>
                  </button>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </div>
  {:else if app.researchTab === "duplicates"}
    <p class="intro">{i18n.t.researchView.duplicatesHint}</p>
    <div class="opts">
      <label class="field">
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
    </div>
    <div class="table-wrap">
      {#if dupRows.length === 0}
        {#if filter.trim() && duplicates.length > 0}
          {@render noMatches()}
        {:else}
          <EmptyState positive icon={CircleCheck} title={i18n.t.researchView.noDuplicates} text={i18n.t.researchView.noDuplicatesText} />
        {/if}
      {:else}
        <table>
          <tbody>
            {#each dupRows as d (duplicateKey(d.a, d.b))}
              <tr onclick={() => app.show(d.a)}>
                <td class="sev"><span class="score" title={i18n.t.researchView.scoreTitle}>{d.score}</span></td>
                <td>
                  <div class="pair">
                    <span class="who">{@render who(d.a, () => app.show(d.a))}</span>
                    <span class="who">{@render who(d.b, () => app.show(d.b))}</span>
                  </div>
                  <div class="small muted">{d.reasons.join(", ")}</div>
                </td>
                <td class="act">
                  {#if app.canEdit}
                    <button
                      onclick={(e) => {
                        e.stopPropagation();
                        comparing = d;
                      }}>{i18n.t.researchView.compare}</button
                    >
                    <button
                      class="ghost"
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
    <p class="intro">{i18n.t.researchView.integrityHint}</p>
    <div class="table-wrap">
      {#if dateRows.length === 0 && integrityRows.length === 0 && groupRows.length === 0}
        {#if filter.trim() && integrityCount > 0}
          {@render noMatches()}
        {:else}
          <EmptyState positive icon={CircleCheck} title={i18n.t.researchView.noIntegrity} text={i18n.t.researchView.noIntegrityText} />
        {/if}
      {/if}
      {#if dateRows.length > 0}
        <div class="section-head">
          <h3>{i18n.t.researchView.invalidDates} <span class="count">{dateRows.length}</span></h3>
          {#if app.canEdit && autoDates.length > 0}
            <button class="compact" onclick={() => applyDates(autoDates)}>
              {i18n.t.researchView.fixAllDates(autoDates.length)}
            </button>
          {/if}
        </div>
        <table>
          <tbody>
            {#each dateRows as d (d.node)}
              <tr onclick={() => open(d.personXref)} class:static={!d.personXref}>
                <td class="who">{@render who(d.personXref, () => open(d.personXref), d.label)}</td>
                <td>
                  <code>{d.raw}</code>
                  {#if d.reason}<div class="small reason">{d.reason}</div>{/if}
                </td>
                <td class="becomes"><ArrowRight size={14} /><span class="sr-only">{i18n.t.researchView.becomes}</span> {d.display}</td>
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
                  {@render severity(
                    i.severity,
                    integrityLabels()[i.code],
                    i.severity === "error" ? i18n.t.researchView.severityError : i18n.t.researchView.severityWarning,
                  )}
                </td>
                <td>
                  {#if i.personXref}
                    <button
                      class="person plain"
                      onclick={(e) => {
                        e.stopPropagation();
                        open(i.personXref);
                      }}>{i.message}</button
                    >
                  {:else}
                    {i.message}
                  {/if}
                </td>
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
      {#if groupRows.length > 0 || separateCount > 0}
        <div class="section-head" data-section="disconnected">
          <h3>{i18n.t.researchView.disconnected} <span class="count">{analysis.openGroups.length}</span></h3>
          {#if separateCount > 0}
            <label class="check"><input type="checkbox" bind:checked={showSeparate} /> {i18n.t.researchView.showSeparate(separateCount)}</label>
          {/if}
        </div>
        {#if groupRows.length > 0}
          <p class="hint muted group-hint">{i18n.t.researchView.disconnectedHint(analysis.groups.mainSize)}</p>
          <table>
            <tbody>
              {#each groupRows as g (g.key)}
                {@const separate = isSeparate(g)}
                <tr onclick={() => open(g.persons[0])} class:checked={separate} data-group={g.key}>
                  <td class="sev">
                    {@render severity("warning", separate ? i18n.t.researchView.separate : i18n.t.researchView.disconnectedLabel, i18n.t.researchView.severityWarning)}
                  </td>
                  <td>
                    <div class="small muted">{i18n.t.researchView.groupSize(g.persons.length, g.families.length)}</div>
                    <span class="names">
                      {#each g.persons.slice(0, GROUP_NAMES) as x, idx (x)}
                        {@const years = person(x) ? lifespanOf(person(x)!) : ""}
                        {#if idx > 0}<span class="sep">{", "}</span>{/if}<button
                          class="person plain"
                          onclick={(e) => {
                            e.stopPropagation();
                            open(x);
                          }}>{label(x)}</button
                        >{#if years}{" "}<span class="years">{years}</span>{/if}
                      {/each}
                      {#if g.persons.length > GROUP_NAMES}<span class="muted"> {i18n.t.researchView.groupMore(g.persons.length - GROUP_NAMES)}</span>{/if}
                    </span>
                  </td>
                  <td class="act">
                    {#if app.canEdit}
                      <button
                        title={separate ? undefined : i18n.t.researchView.markSeparateTitle}
                        data-action={separate ? "group-count" : "group-separate"}
                        onclick={(e) => {
                          e.stopPropagation();
                          analysis.setGroupSeparate(g, !separate);
                        }}
                      >
                        {separate ? i18n.t.researchView.unmarkSeparate : i18n.t.researchView.markSeparate}
                      </button>
                    {/if}
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        {/if}
      {/if}
    </div>
  {:else if app.researchTab === "changes"}
    <ChangesTab {filter} onClearFilter={() => (filter = "")} />
  {:else if app.researchTab === "tasks"}
    <TasksTab {filter} onClearFilter={() => (filter = "")} />
  {:else if app.researchTab === "spelling"}
    <SpellingTab {filter} onClearFilter={() => (filter = "")} />
  {:else}
    <p class="intro">{i18n.t.researchView.gapsHint}</p>
    <div class="chips" role="group" aria-label={i18n.t.researchView.gapCategories}>
      {#each categories as c (c)}
        <button class="compact" class:active={category === c} aria-pressed={category === c} onclick={() => (category = c)} title={gapLabels()[c].hint}>
          {gapLabels()[c].title} <span class="count">{gapCounts[c]}</span>
        </button>
      {/each}
    </div>
    <p class="hint muted">{gapLabels()[category].hint}</p>
    <div class="table-wrap">
      {#if gapRows.length === 0}
        {#if filter.trim() && gapCounts[category] > 0}
          {@render noMatches()}
        {:else}
          <EmptyState positive icon={CircleCheck} title={i18n.t.researchView.noGaps} text={i18n.t.researchView.noGapsText} />
        {/if}
      {:else}
        <table>
          <tbody>
            {#each gapRows as g, idx (idx)}
              <tr onclick={() => openGap(g)}>
                <td class="who">{@render who(g.xref, () => openGap(g))}</td>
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
    gap: 0.75rem;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }
  /* Reiter füllen die Zeile; passt der Filter nicht daneben, rückt er linksbündig darunter */
  .bar .tabs {
    flex: 1 1 auto;
  }
  .bar .filter {
    flex: 0 1 14rem;
    min-width: 10rem;
  }
  /* Zähler als ruhige Plakette */
  .count {
    display: inline-block;
    min-width: 1.5em;
    padding: 0 0.4em;
    margin-left: 0.15em;
    border-radius: 999px;
    background: var(--hover);
    color: var(--muted);
    font-size: var(--fs-xs);
    font-weight: 600;
    text-align: center;
  }
  button.active .count {
    background: color-mix(in srgb, var(--on-accent) 22%, transparent);
    color: var(--on-accent);
  }
  .count.alert,
  button.active .count.alert {
    background: var(--danger-soft);
    color: var(--danger-text);
  }
  .intro {
    margin: 0;
    max-width: 52rem;
    color: var(--muted);
  }
  .hint {
    margin: 0;
    font-size: var(--fs-sm);
    max-width: 52rem;
  }
  .error {
    margin: 0;
    color: var(--danger-text);
  }
  .opts {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
    font-size: var(--fs-sm);
  }
  .check,
  .field {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .field select {
    font-size: var(--fs-sm);
    padding: 0.25rem 0.5rem;
  }
  button.compact,
  .act button {
    font-size: var(--fs-sm);
    padding: 0.25rem 0.6rem;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }
  .table-wrap {
    container-type: inline-size;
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
  tr.checked td:not(.act) {
    opacity: 0.6;
  }
  .who {
    white-space: nowrap;
    font-weight: 600;
  }
  /* Personenname als Knopf: sieht aus wie Text, ist aber per Tastatur erreichbar */
  .person {
    border: none;
    background: none;
    padding: 0;
    font-weight: 600;
    text-align: left;
    color: var(--text);
  }
  .person.plain {
    font-weight: 400;
  }
  .person:hover:not(:disabled) {
    background: none;
    color: var(--accent-text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  /* Duplikat-Paar: nebeneinander, bei wenig Platz untereinander */
  .pair {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr));
    gap: 0.15rem 1rem;
    margin-bottom: 0.15rem;
  }
  .years {
    font-weight: 400;
    color: var(--muted);
    margin-left: 0.4rem;
    font-size: var(--fs-sm);
  }
  .sev,
  .act {
    width: 1%;
    white-space: nowrap;
  }
  .act {
    text-align: right;
  }
  .act button + button {
    margin-left: 0.25rem;
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-size: var(--fs-xs);
    font-weight: 600;
    border-radius: var(--r-sm);
    padding: 0.15rem 0.45rem;
    border: 1px solid transparent;
  }
  .badge.error {
    background: var(--danger-soft);
    color: var(--danger-text);
  }
  .badge.warning {
    background: var(--warn-soft);
    color: var(--warn-text);
    border-color: var(--warn-border);
  }
  .section-head {
    display: flex;
    align-items: center;
    gap: 1rem;
    padding: 0.5rem 0.75rem;
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--panel-2);
    border-bottom: 1px solid var(--border);
  }
  .section-head h3 {
    margin: 0;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .small {
    font-size: var(--fs-sm);
  }
  .reason {
    color: var(--danger-text);
  }
  .becomes {
    white-space: nowrap;
  }
  .becomes :global(svg) {
    vertical-align: -2px;
    color: var(--muted);
  }
  /* Wenig Platz (z. B. Detailbereich offen): Namen dürfen umbrechen, „geprüft“ wird zum Icon-Knopf */
  @container (max-width: 44rem) {
    .who {
      white-space: normal;
    }
    .who .years {
      display: block;
      margin-left: 0;
    }
    .act .lbl {
      position: absolute;
      width: 1px;
      height: 1px;
      overflow: hidden;
      clip: rect(0 0 0 0);
      white-space: nowrap;
    }
    .act button:has(.lbl) {
      padding: 0.35rem;
    }
  }
  .score {
    display: inline-block;
    min-width: 2.2em;
    padding: 0.1rem 0.3rem;
    text-align: center;
    font-weight: 600;
    font-size: var(--fs-sm);
    border-radius: var(--r-sm);
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  .group-hint {
    margin: 0;
    padding: 0.5rem 0.75rem;
  }
</style>
