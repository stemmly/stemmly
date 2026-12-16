<script lang="ts">
  /**
   * Zeitleiste: das Leben der Hauptperson als senkrechter Zeitstrahl, mit
   * Alter bei jedem Ereignis, auf Wunsch mit Geburt, Heirat und Tod der
   * Angehörigen und mit geschichtlichen Ereignissen. Als SVG gezeichnet,
   * damit „Drucken / PDF“ und „SVG exportieren“ wie bei den Diagrammen gehen.
   */
  import { app } from "../state.svelte";
  import { prefs } from "../prefs.svelte";
  import { treeSettings } from "../settings.svelte";
  import { i18n } from "../i18n.svelte";
  import { truncate } from "../util";
  import { downloadSvg } from "../svg-export";
  import {
    lifespanOf,
    nameOf,
    timelineEventKind,
    timelineOf,
    timelineRoleLabels,
    type EventInfo,
    type TimelineItem,
  } from "@stemmly/gedcom-core";
  import PrintDialog from "./PrintDialog.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import Menu, { type MenuItem } from "./ui/Menu.svelte";
  import History from "@lucide/svelte/icons/history";
  import Printer from "@lucide/svelte/icons/printer";
  import FileDown from "@lucide/svelte/icons/file-down";
  import UserRound from "@lucide/svelte/icons/user-round";

  const t = $derived(i18n.t.timelineView);

  /** Breite und Spalten der Zeichnung (px). */
  const W = 820;
  const DATE_X = 150; // rechte Kante der Datumsspalte
  const AXIS_X = 172;
  const TEXT_X = 194;
  const AGE_X = W - 12; // rechte Kante der Altersspalte
  const HEAD_H = 34;
  const ROW_H = 46;
  const SECTION_H = 40;
  /** Zeichen je Zeile (Ereignistext bzw. Ort), damit nichts in die Altersspalte läuft. */
  const MAX_LINE1 = 72;
  const MAX_LINE2 = 86;
  const MAX_DATE = 22;

  let svgEl = $state<SVGSVGElement>();
  let printing = $state(false);
  let picking = $state(false);

  const focus = $derived(app.focusPerson());

  const timeline = $derived.by(() => {
    if (!app.model || !focus) return null;
    return timelineOf(app.model, focus, {
      relatives: prefs.value.timelineRelatives,
      history: prefs.value.timelineHistory,
      approxYears: treeSettings.data.plausibility.limits.approxYears,
      locale: i18n.locale,
    });
  });

  interface Row {
    y: number;
    date: string;
    line1: string;
    line2?: string;
    age?: string;
    /** Farbgruppe bzw. Art der Markierung. */
    mark: "birth" | "death" | "marriage" | "other" | "history" | "none";
    muted: boolean;
    /** Person, zu der ein Klick führt (Angehörige, Partner). */
    xref?: string;
    title: string;
  }

  function eventText(ev: EventInfo): string {
    return ev.detail ? `${ev.label}: ${ev.detail}` : ev.label;
  }

  function rowOf(item: TimelineItem, y: number): Row {
    const age = item.age ? t.age(item.age.years, item.age.approx) : undefined;
    if (item.kind === "history") {
      const h = item.event;
      const date = h.to ? `${h.from}–${h.to}` : String(h.from);
      return {
        y,
        date,
        line1: item.text,
        line2: t.categories[h.category],
        age,
        mark: "history",
        muted: true,
        title: `${date}: ${item.text}`,
      };
    }
    const ev = item.event;
    const who = item.person ? nameOf(item.person).full : undefined;
    const role = item.role ? timelineRoleLabels()[item.role] : undefined;
    const line1 =
      item.source === "relative" && who
        ? `${eventText(ev)} · ${role ? `${role} ` : ""}${who}`
        : item.source === "family" && who
          ? `${eventText(ev)} · ${who}`
          : eventText(ev);
    return {
      y,
      date: ev.dateText ?? "",
      line1,
      line2: ev.place,
      age,
      mark: timelineEventKind(ev.tag),
      muted: item.source === "relative",
      xref: item.person?.xref,
      title: [ev.dateText, line1, ev.place].filter(Boolean).join(" · "),
    };
  }

  const layout = $derived.by(() => {
    if (!timeline) return { rows: [] as Row[], undatedY: undefined as number | undefined, undated: [] as Row[], height: 0, axisEnd: 0 };
    let y = HEAD_H;
    const rows = timeline.items.map((item) => {
      const r = rowOf(item, y);
      y += ROW_H;
      return r;
    });
    const axisEnd = y - ROW_H / 2;
    let undatedY: number | undefined;
    const undated: Row[] = [];
    if (timeline.undated.length > 0) {
      undatedY = y + 8;
      y += SECTION_H;
      for (const ev of timeline.undated) {
        undated.push({ y, date: "", line1: eventText(ev), line2: ev.place, mark: "none", muted: false, title: eventText(ev) });
        y += ROW_H;
      }
    }
    return { rows, undatedY, undated, height: y + 8, axisEnd };
  });

  const hasContent = $derived(layout.rows.length > 0 || layout.undated.length > 0);

  const outputItems: MenuItem[] = $derived([
    { label: i18n.t.common.printPdf, icon: Printer, disabled: !svgEl || !hasContent, onselect: () => (printing = true) },
    {
      label: i18n.t.common.exportSvg,
      icon: FileDown,
      disabled: !hasContent,
      onselect: () => svgEl && downloadSvg(svgEl, `${t.fileName}.svg`),
    },
  ]);

  function open(row: Row) {
    if (row.xref) app.show(row.xref);
  }
</script>

<div class="timeline">
  <div class="view-toolbar toolbar">
    <button class="person" onclick={() => (picking = true)} title={t.change}>
      <UserRound size={15} />
      {#if focus}{nameOf(focus).full}{#if lifespanOf(focus)}<span class="muted"> {lifespanOf(focus)}</span>{/if}{:else}{t.pickPerson}{/if}
    </button>
    <label class="toggle" title={t.relativesTitle}>
      <input type="checkbox" checked={prefs.value.timelineRelatives} onchange={(e) => prefs.set("timelineRelatives", e.currentTarget.checked)} />
      {t.relatives}
    </label>
    <label class="toggle" title={t.historyTitle}>
      <input type="checkbox" checked={prefs.value.timelineHistory} onchange={(e) => prefs.set("timelineHistory", e.currentTarget.checked)} />
      {t.history}
    </label>
    <Menu label={i18n.t.charts.output} items={outputItems} triggerClass="" align="start">
      {#snippet trigger()}<Printer size={15} />{i18n.t.charts.output}{/snippet}
    </Menu>
  </div>

  {#if !focus}
    <EmptyState icon={History} title={t.emptyTitle} text={t.emptyText}>
      <button class="primary" onclick={() => (picking = true)}>{t.pickPerson}</button>
    </EmptyState>
  {:else if !hasContent}
    <EmptyState icon={History} title={t.noEventsTitle} text={t.noEventsText(nameOf(focus).full)} />
  {:else}
    <div class="sheet">
      <svg bind:this={svgEl} data-timeline width={W} height={layout.height} viewBox="0 0 {W} {layout.height}" role="list" aria-label={t.printTitle(nameOf(focus).full)}>
        <!-- Im SVG definiert, damit die Elemente im SVG-Namensraum entstehen -->
        {#snippet rowContent(r: Row)}
          <title>{r.title}</title>
          <rect class="hit" x="0" y={r.y} width={W} height={ROW_H} />
          <text class="date" x={DATE_X} y={r.y + 20}>{truncate(r.date, MAX_DATE)}</text>
          {#if r.mark === "history"}
            <rect class="mark history" x={AXIS_X - 6} y={r.y + 9} width="12" height="12" rx="2.5" />
          {:else if r.mark !== "none"}
            <circle class="mark {r.mark}" class:relative={r.muted} cx={AXIS_X} cy={r.y + 15} r={r.muted ? 4.5 : 6.5} />
          {/if}
          <text class="line1" class:muted={r.muted} class:history={r.mark === "history"} x={TEXT_X} y={r.y + 20}>{truncate(r.line1, MAX_LINE1)}</text>
          {#if r.line2}<text class="line2" x={TEXT_X} y={r.y + 37}>{truncate(r.line2, MAX_LINE2)}</text>{/if}
          {#if r.age}<text class="age" class:muted={r.muted} x={AGE_X} y={r.y + 20}>{r.age}</text>{/if}
        {/snippet}
        <text class="head" x={DATE_X} y="20">{t.colDate}</text>
        <text class="head start" x={TEXT_X} y="20">{t.colEvent}</text>
        <text class="head" x={AGE_X} y="20">{t.colAge}</text>
        {#if layout.rows.length > 0}
          <line class="axis" x1={AXIS_X} x2={AXIS_X} y1={HEAD_H + 15} y2={layout.axisEnd} />
        {/if}
        {#each layout.rows as r (r.y)}
          {#if r.xref}
            <g
              class="row link"
              role="button"
              tabindex="0"
              onclick={() => open(r)}
              onkeydown={(e) => {
                if (e.key !== "Enter" && e.key !== " ") return;
                e.preventDefault();
                open(r);
              }}
            >
              {@render rowContent(r)}
            </g>
          {:else}
            <g class="row" role="listitem">{@render rowContent(r)}</g>
          {/if}
        {/each}
        {#if layout.undatedY !== undefined}
          <text class="head start" x={TEXT_X} y={layout.undatedY + 18}>{t.undated}</text>
          {#each layout.undated as r (r.y)}
            <g class="row" role="listitem">{@render rowContent(r)}</g>
          {/each}
        {/if}
      </svg>
      {#if prefs.value.timelineHistory}
        <p class="note muted">{t.historyNote}</p>
      {/if}
    </div>
  {/if}
</div>

{#if printing && svgEl && focus}
  <PrintDialog svg={svgEl} defaultTitle={t.printTitle(nameOf(focus).full)} fileName={t.fileName} onclose={() => (printing = false)} />
{/if}

{#if picking}
  <PersonPicker
    title={t.pickPerson}
    allowCreate={false}
    onpick={(x) => {
      app.focusXref = x;
      picking = false;
    }}
    oncancel={() => (picking = false)}
  />
{/if}

<style>
  .timeline {
    height: 100%;
    overflow: auto;
    position: relative;
  }

  /* Werkzeugleiste wie bei den Diagrammen, hier aber mitlaufend über einer scrollbaren Seite */
  .toolbar {
    position: sticky;
    top: 0.75rem;
    margin: 0.75rem;
    width: fit-content;
  }

  .person {
    max-width: 22rem;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    cursor: pointer;
    padding: 0 0.25rem;
  }

  .sheet {
    padding: 0.5rem 1rem 2rem;
    max-width: calc(820px + 2rem);
    margin: 0 auto;
  }

  /* Volle Größe, in schmalen Fenstern verkleinert (viewBox) */
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }

  .note {
    max-width: 55rem;
    font-size: var(--fs-sm);
    margin: 1rem 0 0;
  }

  .head {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    fill: var(--muted);
    text-anchor: end;
  }

  .head.start {
    text-anchor: start;
  }

  .axis {
    stroke: var(--border-strong);
    stroke-width: 2;
  }

  .hit {
    fill: transparent;
  }

  .row.link {
    cursor: pointer;
  }

  .row.link:hover .hit,
  .row.link:focus-visible .hit {
    fill: var(--hover);
  }

  .row.link:focus-visible {
    outline: none;
  }

  .row.link:focus-visible .line1 {
    text-decoration: underline;
  }

  .date {
    font-size: 13px;
    fill: var(--text);
    text-anchor: end;
    font-variant-numeric: tabular-nums;
  }

  .line1 {
    font-size: 14px;
    font-weight: 600;
    fill: var(--text);
  }

  .line1.muted {
    font-weight: 400;
    fill: var(--muted);
  }

  .line1.history {
    font-style: italic;
  }

  .line2 {
    font-size: 12px;
    fill: var(--muted);
  }

  .age {
    font-size: 13px;
    fill: var(--text);
    text-anchor: end;
    font-variant-numeric: tabular-nums;
  }

  .age.muted {
    fill: var(--muted);
  }

  .mark {
    stroke: var(--panel);
    stroke-width: 2;
  }

  .mark.birth {
    fill: var(--ev-birth);
  }

  .mark.death {
    fill: var(--ev-death);
  }

  .mark.marriage {
    fill: var(--ev-marriage);
  }

  .mark.other {
    fill: var(--ev-other);
  }

  /* Angehörige: kleiner Ring in der Ereignisfarbe */
  .mark.relative {
    fill: var(--panel);
    stroke-width: 2;
  }

  .mark.relative.birth {
    stroke: var(--ev-birth);
  }

  .mark.relative.death {
    stroke: var(--ev-death);
  }

  .mark.relative.marriage {
    stroke: var(--ev-marriage);
  }

  .mark.relative.other {
    stroke: var(--ev-other);
  }

  .mark.history {
    fill: var(--info-soft);
    stroke: var(--info-border);
    stroke-width: 1.5;
  }
</style>
