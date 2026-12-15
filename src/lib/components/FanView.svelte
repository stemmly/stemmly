<script lang="ts">
  import ChartSwitch from "./ChartSwitch.svelte";
  import { arc } from "d3-shape";
  import { onMount, untrack } from "svelte";
  import { ChartZoom } from "../chart-zoom.svelte";
  import { app } from "../state.svelte";
  import { lifespanOf, nameOf } from "@stemmly/gedcom-core";
  import type { GedcomNode } from "@stemmly/gedcom-core";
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

  const R0 = 80; // Radius des Zentrums
  const RING = 88; // Dicke eines Generationenrings

  let svgEl = $state<SVGSVGElement>();
  let toolbarEl: HTMLDivElement;
  let printing = $state(false);
  let generations = $state(5);
  const chart = new ChartZoom();

  interface Segment {
    person: GedcomNode;
    depth: number;
    a0: number;
    a1: number;
    side: "f" | "m";
  }

  const focus = $derived(app.focusPerson());

  const segments: Segment[] = $derived.by(() => {
    if (!app.model || !focus) return [];
    const root = ancestorHierarchy(app.model, focus, generations, true, app.parentChoice);
    const segs: Segment[] = [];
    function walk(
      node: AncestorTreeNode,
      depth: number,
      a0: number,
      a1: number,
      side: "f" | "m" | null,
    ) {
      if (node.person && depth > 0) {
        segs.push({ person: node.person, depth, a0, a1, side: side ?? "f" });
      }
      const mid = (a0 + a1) / 2;
      const [father, mother] = node.children ?? [];
      if (father) walk(father, depth + 1, a0, mid, side ?? "f");
      if (mother) walk(mother, depth + 1, mid, a1, side ?? "m");
    }
    // Halbkreis nach oben: -90°…+90° (d3-Konvention: 0 = 12 Uhr, im Uhrzeigersinn)
    walk(root, 0, -Math.PI / 2, Math.PI / 2, null);
    return segs;
  });

  const inner = (depth: number) => R0 + (depth - 1) * RING;
  const outer = (depth: number) => R0 + depth * RING;

  const arcGen = arc<Segment>()
    .innerRadius((d) => inner(d.depth))
    .outerRadius((d) => outer(d.depth) - 4)
    .startAngle((d) => d.a0)
    .endAngle((d) => d.a1)
    .padAngle(0.005)
    .cornerRadius(3);

  /**
   * Deckkraft der Segmentfarbe je Generation: innen kräftig, außen zart.
   * Die Farbe selbst kommt aus den Tokens (Vaterseite/Mutterseite), damit
   * der Fächer auch in dunkler Darstellung lesbar bleibt.
   */
  const tint = (depth: number) => Math.max(0.1, 0.46 - depth * 0.06);

  const outputItems: MenuItem[] = $derived([
    { label: i18n.t.common.printPdf, icon: Printer, disabled: !svgEl, onselect: () => (printing = true) },
    { label: i18n.t.common.exportSvg, icon: FileDown, onselect: () => svgEl && downloadSvg(svgEl, `${i18n.t.fanView.fileName}.svg`) },
  ]);

  function labelTransform(s: Segment): string {
    const mid = (s.a0 + s.a1) / 2;
    const deg = (mid * 180) / Math.PI;
    const rMid = (inner(s.depth) + outer(s.depth) - 4) / 2;
    if (s.depth <= 2) {
      // Tangential (Text waagerecht zur Ringrichtung)
      return `rotate(${deg}) translate(0, ${-rMid})`;
    }
    // Radial (Text läuft wie eine Speiche), links gespiegelt für Lesbarkeit
    return `rotate(${deg - 90}) translate(${rMid}, 0)${mid < 0 ? " rotate(180)" : ""}`;
  }

  function maxChars(s: Segment): number {
    if (s.depth > 2) return 13;
    const rMid = (inner(s.depth) + outer(s.depth)) / 2;
    return Math.max(6, Math.floor(((s.a1 - s.a0) * rMid) / 7));
  }

  const R = $derived(R0 + generations * RING);

  /** Passt den ganzen Fächer unter der Werkzeugleiste ein (Halbkreis plus Mittelpunkt). */
  function center() {
    const top = toolbarEl ? toolbarEl.offsetTop + toolbarEl.offsetHeight : 0;
    chart.fit({ x: -R, y: -R, width: 2 * R, height: R + R0 }, { top, maxScale: 1.25 });
  }

  onMount(() => {
    const detach = chart.attach(svgEl!);
    center();
    return detach;
  });

  // Neue Hauptperson oder andere Generationenzahl: neu einpassen
  $effect(() => {
    void R;
    void app.focusXref;
    untrack(center);
  });
</script>

<div class="fan">
  <div class="view-toolbar" bind:this={toolbarEl}>
    <ChartSwitch />
    <span class="group stepper" role="group" aria-label={i18n.t.common.generations}>
      <span>{i18n.t.common.generations}</span>
      <button
        class="icon"
        disabled={generations <= 3}
        title={i18n.t.charts.fewer(i18n.t.common.generations)}
        aria-label={i18n.t.charts.fewer(i18n.t.common.generations)}
        onclick={() => (generations = Math.max(3, generations - 1))}
      >
        <Minus size={14} />
      </button>
      <span class="value" aria-live="polite">{generations}</span>
      <button
        class="icon"
        disabled={generations >= 7}
        title={i18n.t.charts.more(i18n.t.common.generations)}
        aria-label={i18n.t.charts.more(i18n.t.common.generations)}
        onclick={() => (generations = Math.min(7, generations + 1))}
      >
        <Plus size={14} />
      </button>
    </span>
    <button onclick={center}><LocateFixed size={15} />{i18n.t.treeView.center}</button>
    <Menu label={i18n.t.charts.output} items={outputItems} triggerClass="" align="start">
      {#snippet trigger()}<Printer size={15} />{i18n.t.charts.output}{/snippet}
    </Menu>
  </div>

  <svg bind:this={svgEl}>
    <g transform="translate({chart.transform.x},{chart.transform.y}) scale({chart.transform.k})">
      {#each segments as s (s.person.xref + ":" + s.depth + ":" + s.a0)}
        <g
          class="seg {s.side}"
          onclick={() => app.show(s.person.xref!)}
          onkeydown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            app.show(s.person.xref!);
          }}
          role="button"
          tabindex="0"
        >
          <title>{nameOf(s.person).full} {lifespanOf(s.person)}</title>
          <path class="gap" d={arcGen(s) ?? ""} />
          <path class="area" d={arcGen(s) ?? ""} fill-opacity={tint(s.depth)} />
          <text class="label" class:small={s.depth > 2} transform={labelTransform(s)}>
            <tspan x="0" dy="-2">{truncate(nameOf(s.person).full, maxChars(s))}</tspan>
            <tspan class="years" x="0" dy="13">{lifespanOf(s.person)}</tspan>
          </text>
        </g>
      {/each}

      {#if focus}
        <g
          class="center"
          onclick={() => app.show(focus.xref!)}
          onkeydown={(e) => {
            if (e.key !== "Enter" && e.key !== " ") return;
            e.preventDefault();
            app.show(focus.xref!);
          }}
          role="button"
          tabindex="0"
        >
          <title>{nameOf(focus).full} {lifespanOf(focus)}</title>
          <circle r={R0 - 6} />
          <text class="label">
            <tspan x="0" y="-2">{truncate(nameOf(focus).given, 14)}</tspan>
            <tspan x="0" y="14">{truncate(nameOf(focus).surname, 14)}</tspan>
            <tspan class="years" x="0" y="30">{lifespanOf(focus)}</tspan>
          </text>
        </g>
      {/if}
    </g>
  </svg>
</div>

{#if printing && svgEl}
  <PrintDialog
    svg={svgEl}
    defaultTitle={i18n.t.fanView.printTitle(app.focusPerson() ? nameOf(app.focusPerson()!).full : "")}
    fileName={i18n.t.fanView.fileName}
    onclose={() => (printing = false)}
  />
{/if}

<style>
  .fan {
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

  .seg,
  .center {
    cursor: pointer;
  }

  /* Untergrund in Flächenfarbe, darüber die Seitenfarbe mit Deckkraft je Generation */
  .gap {
    fill: var(--panel);
    stroke: var(--panel);
    stroke-width: 1;
  }

  .seg.f .area {
    fill: var(--male-border);
  }

  .seg.m .area {
    fill: var(--female-border);
  }

  .seg:hover .area {
    stroke: var(--text);
    stroke-width: 1.5;
  }

  /* Tastaturfokus: kräftiger Rand statt des globalen Fokusrings (wirkt in SVG nicht) */
  .seg:focus-visible,
  .center:focus-visible {
    outline: none;
  }

  .seg:focus-visible .area {
    stroke: var(--text);
    stroke-width: 3;
  }

  .label {
    text-anchor: middle;
    fill: var(--text);
    font-size: 13px;
    pointer-events: none;
  }

  .label.small {
    font-size: 11px;
  }

  .label .years {
    font-size: 10px;
    fill-opacity: 0.8;
  }

  .center circle {
    fill: var(--accent-soft);
    stroke: var(--accent-text);
    stroke-width: 2;
  }

  .center:hover circle,
  .center:focus-visible circle {
    stroke-width: 3.5;
  }

  .center .label {
    font-weight: 600;
  }

  .center .label .years {
    font-size: 11px;
    font-weight: 400;
  }
</style>
