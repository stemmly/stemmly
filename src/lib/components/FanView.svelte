<script lang="ts">
  import { arc } from "d3-shape";
  import { app } from "../state.svelte";
  import { lifespanOf, nameOf } from "@stemmly/gedcom-core";
  import type { GedcomNode } from "@stemmly/gedcom-core";
  import { ancestorHierarchy, type AncestorTreeNode } from "../tree-layout";
  import { downloadSvg } from "../svg-export";
  import PrintDialog from "./PrintDialog.svelte";
  import { truncate } from "../util";
  import { i18n } from "../i18n.svelte";

  const R0 = 80; // Radius des Zentrums
  const RING = 88; // Dicke eines Generationenrings

  let svgEl = $state<SVGSVGElement>();
  let printing = $state(false);
  let generations = $state(5);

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

  function fillFor(s: Segment): string {
    const hue = s.side === "f" ? 215 : 335;
    const light = Math.min(92, 70 + s.depth * 4);
    return `hsl(${hue}, 52%, ${light}%)`;
  }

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
  const viewBox = $derived(`${-R - 20} ${-R - 20} ${2 * R + 40} ${R + R0 + 60}`);
</script>

<div class="fan">
  <div class="view-toolbar">
    <span class="group">
      {i18n.t.common.generations}
      <button onclick={() => (generations = Math.max(3, generations - 1))}>−</button>
      {generations}
      <button onclick={() => (generations = Math.min(7, generations + 1))}>+</button>
    </span>
    <button onclick={() => svgEl && downloadSvg(svgEl, `${i18n.t.fanView.fileName}.svg`)}>{i18n.t.common.exportSvg}</button>
    <button onclick={() => (printing = true)} disabled={!svgEl}>{i18n.t.common.printPdf}</button>
  </div>

  <div class="scroll">
    <svg bind:this={svgEl} {viewBox} width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
      {#each segments as s (s.person.xref + ":" + s.depth + ":" + s.a0)}
        <g
          onclick={() => app.show(s.person.xref!)}
          onkeydown={(e) => e.key === "Enter" && app.show(s.person.xref!)}
          role="button"
          tabindex="0"
          style="cursor:pointer"
        >
          <title>{nameOf(s.person).full} {lifespanOf(s.person)}</title>
          <path d={arcGen(s) ?? ""} fill={fillFor(s)} stroke="#ffffff" stroke-width="1" />
          <text
            transform={labelTransform(s)}
            text-anchor="middle"
            fill="#2b2a26"
            font-size={s.depth <= 2 ? 13 : 11}
            style="pointer-events:none"
          >
            <tspan x="0" dy="-2">{truncate(nameOf(s.person).full, maxChars(s))}</tspan>
            <tspan x="0" dy="13" fill="#5d584d" font-size="10">{lifespanOf(s.person)}</tspan>
          </text>
        </g>
      {/each}

      {#if focus}
        <circle r={R0 - 6} fill="#e3efe8" stroke="#2f6f4f" stroke-width="2" />
        <text text-anchor="middle" fill="#2b2a26" font-size="13" font-weight="600">
          <tspan x="0" y="-2">{truncate(nameOf(focus).given, 14)}</tspan>
          <tspan x="0" y="14">{truncate(nameOf(focus).surname, 14)}</tspan>
          <tspan x="0" y="30" fill="#5d584d" font-size="11">{lifespanOf(focus)}</tspan>
        </text>
      {/if}
    </svg>
  </div>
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

  .scroll {
    height: 100%;
    overflow: auto;
    padding: 0.5rem;
  }

  svg {
    display: block;
  }
</style>
