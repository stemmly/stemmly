<script lang="ts">
  import ChartSwitch from "./ChartSwitch.svelte";
  import { prefs } from "../prefs.svelte";
  import CardPortrait from "./CardPortrait.svelte";
  import PortraitToggle from "./PortraitToggle.svelte";
  import { hierarchy, tree } from "d3-hierarchy";
  import { onMount, untrack } from "svelte";
  import { ChartZoom } from "../chart-zoom.svelte";
  import { app } from "../state.svelte";
  import { lifespanOf, nameOf, sexOf } from "@stemmly/gedcom-core";
  import { ancestorHierarchy, type AncestorTreeNode } from "../tree-layout";
  import { downloadSvg } from "../svg-export";
  import PrintDialog from "./PrintDialog.svelte";
  import { truncate } from "../util";
  import { i18n } from "../i18n.svelte";
  import Menu, { type MenuItem } from "./ui/Menu.svelte";
  import Minus from "@lucide/svelte/icons/minus";
  import Plus from "@lucide/svelte/icons/plus";
  import Printer from "@lucide/svelte/icons/printer";
  import FileDown from "@lucide/svelte/icons/file-down";
  import LocateFixed from "@lucide/svelte/icons/locate-fixed";
  import Hash from "@lucide/svelte/icons/hash";
  import { analysis } from "../analysis.svelte";

  const W = 175;
  const H = 50;

  let svgEl = $state<SVGSVGElement>();
  let toolbarEl: HTMLDivElement;
  let printing = $state(false);
  let generations = $state(5);
  const chart = new ChartZoom();

  interface PlacedNode {
    x: number;
    y: number;
    person: NonNullable<AncestorTreeNode["person"]>;
    multiParents?: boolean;
    parentX?: number;
    parentY?: number;
  }

  /** Ahnennummern auf den Karten (Plan 16b, wahlweise). */
  const showNumbers = $derived(prefs.value.chartAncestorNumbers);
  const numberOf = (xref: string) => analysis.ancestorNumbers.get(xref)?.join(", ") ?? "";

  const nodes: PlacedNode[] = $derived.by(() => {
    const focus = app.focusPerson();
    if (!app.model || !focus) return [];
    const root = hierarchy(ancestorHierarchy(app.model, focus, generations - 1, false, app.parentChoice));
    // Elternpaare dicht beieinander, zwischen den Paaren nur wenig mehr Luft:
    // so bleibt die Tafel kompakt und die Namen am Bildschirm lesbar
    tree<AncestorTreeNode>()
      .nodeSize([H + 14, W + 70])
      .separation((a, b) => (a.parent === b.parent ? 1 : 1.2))(root);
    // d3: x = vertikal, y = horizontal (Wurzel links)
    return root
      .descendants()
      .filter((d) => d.data.person)
      .map((d) => ({
        x: d.y!,
        y: d.x!,
        person: d.data.person!,
        multiParents: d.data.multiParents,
        parentX: d.parent?.y,
        parentY: d.parent?.x,
      }));
  });

  /** Ausdehnung der Tafel in SVG-Einheiten (mit Platz für den Umschalter am rechten Rand). */
  const bounds = $derived.by(() => {
    if (nodes.length === 0) return { x: 0, y: -H / 2, width: W, height: H };
    const minX = Math.min(...nodes.map((n) => n.x));
    const minY = Math.min(...nodes.map((n) => n.y)) - H / 2;
    const maxX = Math.max(...nodes.map((n) => n.x)) + W + 10;
    const maxY = Math.max(...nodes.map((n) => n.y)) + H / 2;
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  });

  /**
   * Passt die Tafel unter der Werkzeugleiste ein. Darunter sind die Namen
   * nicht mehr lesbar (0.65): dann bleibt die Hauptperson links im Bild,
   * der Rest lässt sich verschieben.
   */
  function center() {
    const top = toolbarEl ? toolbarEl.offsetTop + toolbarEl.offsetHeight : 0;
    chart.fit(bounds, { top, minScale: 0.65, maxScale: 1.25, keep: { x: 0, y: 0 } });
  }

  onMount(() => {
    const detach = chart.attach(svgEl!);
    center();
    return detach;
  });

  // Neue Hauptperson, andere Generationenzahl oder anderes Elternpaar: neu einpassen
  $effect(() => {
    void bounds;
    untrack(center);
  });

  function nodeClass(p: PlacedNode["person"]): string {
    const sex = sexOf(p);
    return sex === "M" ? "node m" : sex === "F" ? "node f" : sex === "U" ? "node u" : "node";
  }

  const outputItems: MenuItem[] = $derived([
    { label: i18n.t.common.printPdf, icon: Printer, disabled: !svgEl, onselect: () => (printing = true) },
    { label: i18n.t.common.exportSvg, icon: FileDown, onselect: () => svgEl && downloadSvg(svgEl, `${i18n.t.pedigreeView.fileName}.svg`) },
  ]);

  /** Zeichen des Umschalters (um den Mittelpunkt gezeichnet). */
  const GLYPH_SWITCH = "M-4-1.8H4M2-4L4-1.8L2 .4M4 1.8H-4M-2-.4L-4 1.8L-2 4";

  function linkPath(n: PlacedNode): string {
    // Vom rechten Rand des Kindes (parent im d3-Sinn) zum linken Rand des Vorfahren
    const x1 = n.parentX! + W;
    const y1 = n.parentY!;
    const midX = (x1 + n.x) / 2;
    return `M ${x1} ${y1} H ${midX} V ${n.y} H ${n.x}`;
  }
</script>

<div class="pedigree">
  <div class="view-toolbar" bind:this={toolbarEl}>
    <ChartSwitch />
    <span class="group stepper" role="group" aria-label={i18n.t.common.generations}>
      <span>{i18n.t.common.generations}</span>
      <button
        class="icon"
        disabled={generations <= 2}
        title={i18n.t.charts.fewer(i18n.t.common.generations)}
        aria-label={i18n.t.charts.fewer(i18n.t.common.generations)}
        onclick={() => (generations = Math.max(2, generations - 1))}
      >
        <Minus size={14} />
      </button>
      <span class="value" aria-live="polite">{generations}</span>
      <button
        class="icon"
        disabled={generations >= 8}
        title={i18n.t.charts.more(i18n.t.common.generations)}
        aria-label={i18n.t.charts.more(i18n.t.common.generations)}
        onclick={() => (generations = Math.min(8, generations + 1))}
      >
        <Plus size={14} />
      </button>
    </span>
    <PortraitToggle />
    <button
      class="numbers-toggle"
      class:on={showNumbers}
      aria-pressed={showNumbers}
      title={i18n.t.charts.ancestorNumbersTitle}
      data-action="ancestor-numbers"
      onclick={() => prefs.set("chartAncestorNumbers", !showNumbers)}
    >
      <Hash size={15} />{i18n.t.charts.ancestorNumbers}
    </button>
    <button onclick={center}><LocateFixed size={15} />{i18n.t.treeView.center}</button>
    <Menu label={i18n.t.charts.output} items={outputItems} triggerClass="" align="start">
      {#snippet trigger()}<Printer size={15} />{i18n.t.charts.output}{/snippet}
    </Menu>
  </div>

  <svg bind:this={svgEl}>
    <g transform="translate({chart.transform.x},{chart.transform.y}) scale({chart.transform.k})">
      {#each nodes as n, i (i)}
        {#if n.parentX !== undefined}
          <path class="link" d={linkPath(n)} />
        {/if}
      {/each}
      {#each nodes as n, i (i)}
        <g
          class={nodeClass(n.person)}
          transform="translate({n.x},{n.y - H / 2})"
          onclick={() => app.show(n.person.xref!)}
          onkeydown={(e) => {
            if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
            e.preventDefault();
            app.show(n.person.xref!);
          }}
          role="button"
          tabindex="0"
        >
          <title>{nameOf(n.person).full} {lifespanOf(n.person)}</title>
          <rect width={W} height={H} rx="7" />
          {#if prefs.value.chartPortraits}
            <CardPortrait person={n.person} cx={25} cy={H / 2} r={17} />
            <text class="name" x={(46 + W) / 2} y="20">{truncate(nameOf(n.person).full, 18)}</text>
            <text class="years" x={(46 + W) / 2} y="38">{lifespanOf(n.person)}</text>
          {:else}
            <text class="name" x={W / 2} y="20">{truncate(nameOf(n.person).full, 25)}</text>
            <text class="years" x={W / 2} y="38">{lifespanOf(n.person)}</text>
          {/if}
          {#if showNumbers && numberOf(n.person.xref!)}
            <text class="number" x={W - 7} y={H - 6}>{truncate(numberOf(n.person.xref!), 14)}</text>
          {/if}
          {#if n.multiParents}
            <g
              class="switch"
              data-no-export
              role="button"
              tabindex="0"
              onclick={(e) => {
                e.stopPropagation();
                app.cycleParentFamily(n.person.xref!);
              }}
              onkeydown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), app.cycleParentFamily(n.person.xref!))}
            >
              <title>{i18n.t.pedigreeView.switchParents}</title>
              <circle cx={W - 2} cy={H / 2} r="8" />
              <path class="glyph" transform="translate({W - 2},{H / 2})" d={GLYPH_SWITCH} />
            </g>
          {/if}
        </g>
      {/each}
    </g>
  </svg>
</div>

{#if printing && svgEl}
  <PrintDialog
    svg={svgEl}
    defaultTitle={i18n.t.pedigreeView.printTitle(app.focusPerson() ? nameOf(app.focusPerson()!).full : "")}
    fileName={i18n.t.pedigreeView.fileName}
    onclose={() => (printing = false)}
  />
{/if}

<style>
  .pedigree {
    height: 100%;
    position: relative;
  }

  .stepper .value {
    min-width: 1.25rem;
    text-align: center;
    font-variant-numeric: tabular-nums;
    font-weight: 600;
  }

  .stepper button {
    min-width: 1.6rem;
    min-height: 1.6rem;
    padding: 0.15rem;
  }

  svg {
    width: 100%;
    height: 100%;
    display: block;
    cursor: grab;
  }

  svg:active {
    cursor: grabbing;
  }

  .link {
    fill: none;
    stroke: var(--line);
    stroke-width: 1.5;
  }

  .node {
    cursor: pointer;
  }

  .node rect {
    fill: var(--neutral);
    stroke: var(--neutral-border);
    stroke-width: 1.5;
  }

  .node.m rect {
    fill: var(--male);
    stroke: var(--male-border);
  }

  .node.f rect {
    fill: var(--female);
    stroke: var(--female-border);
  }

  .node.u rect {
    fill: var(--unknown);
    stroke: var(--unknown-border);
    stroke-dasharray: 4 3;
  }

  .node:hover rect {
    stroke-width: 2.5;
  }

  /* Tastaturfokus: der globale Fokusring (box-shadow) wirkt in SVG nicht */
  .node:focus-visible,
  .switch:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: 3px;
  }

  .node text {
    text-anchor: middle;
    fill: var(--text);
    pointer-events: none;
  }

  .node .name {
    font-size: 12px;
    font-weight: 600;
  }

  .node .years {
    font-size: 11px;
    fill: var(--muted);
  }

  .node .number {
    text-anchor: end;
    font-size: 10px;
    font-variant-numeric: tabular-nums;
    fill: var(--muted);
  }

  .numbers-toggle.on {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent-text);
  }

  .switch circle {
    fill: var(--panel);
    stroke: var(--border-strong);
  }

  .switch:hover circle {
    fill: var(--accent-soft);
  }

  .glyph {
    fill: none;
    stroke: var(--text);
    stroke-width: 1.2;
    stroke-linecap: round;
    stroke-linejoin: round;
    pointer-events: none;
  }
</style>
