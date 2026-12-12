<script lang="ts">
  import { hierarchy, tree } from "d3-hierarchy";
  import { app } from "../state.svelte";
  import { lifespanOf, nameOf, sexOf } from "@stemmly/gedcom-core";
  import { ancestorHierarchy, type AncestorTreeNode } from "../tree-layout";
  import { downloadSvg } from "../svg-export";
  import PrintDialog from "./PrintDialog.svelte";
  import { truncate } from "../util";
  import { i18n } from "../i18n.svelte";

  const W = 175;
  const H = 50;

  let svgEl = $state<SVGSVGElement>();
  let printing = $state(false);
  let generations = $state(5);

  interface PlacedNode {
    x: number;
    y: number;
    person: NonNullable<AncestorTreeNode["person"]>;
    multiParents?: boolean;
    parentX?: number;
    parentY?: number;
  }

  const nodes: PlacedNode[] = $derived.by(() => {
    const focus = app.focusPerson();
    if (!app.model || !focus) return [];
    const root = hierarchy(ancestorHierarchy(app.model, focus, generations - 1, false, app.parentChoice));
    tree<AncestorTreeNode>().nodeSize([H + 14, W + 70])(root);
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

  const viewBox = $derived.by(() => {
    if (nodes.length === 0) return "0 0 100 100";
    const pad = 20;
    const minX = Math.min(...nodes.map((n) => n.x)) - pad;
    const minY = Math.min(...nodes.map((n) => n.y)) - H / 2 - pad;
    const maxX = Math.max(...nodes.map((n) => n.x)) + W + pad;
    const maxY = Math.max(...nodes.map((n) => n.y)) + H / 2 + pad;
    return `${minX} ${minY} ${maxX - minX} ${maxY - minY}`;
  });

  function fillFor(p: PlacedNode["person"]): string {
    const s = sexOf(p);
    return s === "M" ? "#dbeafe" : s === "F" ? "#fce7f3" : "#f1f0ec";
  }

  function strokeFor(p: PlacedNode["person"]): string {
    const s = sexOf(p);
    return s === "M" ? "#60a5fa" : s === "F" ? "#f472b6" : s === "U" ? "#8f8a7c" : "#b9b4a7";
  }

  function linkPath(n: PlacedNode): string {
    // Vom rechten Rand des Kindes (parent im d3-Sinn) zum linken Rand des Vorfahren
    const x1 = n.parentX! + W;
    const y1 = n.parentY!;
    const midX = (x1 + n.x) / 2;
    return `M ${x1} ${y1} H ${midX} V ${n.y} H ${n.x}`;
  }
</script>

<div class="pedigree">
  <div class="view-toolbar">
    <span class="group">
      {i18n.t.common.generations}
      <button onclick={() => (generations = Math.max(2, generations - 1))}>−</button>
      {generations}
      <button onclick={() => (generations = Math.min(8, generations + 1))}>+</button>
    </span>
    <button onclick={() => svgEl && downloadSvg(svgEl, `${i18n.t.pedigreeView.fileName}.svg`)}>{i18n.t.common.exportSvg}</button>
    <button onclick={() => (printing = true)} disabled={!svgEl}>{i18n.t.common.printPdf}</button>
  </div>

  <div class="scroll">
    <svg bind:this={svgEl} {viewBox} width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
      {#each nodes as n, i (i)}
        {#if n.parentX !== undefined}
          <path d={linkPath(n)} fill="none" stroke="#b9b4a7" stroke-width="1.5" />
        {/if}
      {/each}
      {#each nodes as n, i (i)}
        <g
          transform="translate({n.x},{n.y - H / 2})"
          onclick={() => app.show(n.person.xref!)}
          onkeydown={(e) => e.key === "Enter" && app.show(n.person.xref!)}
          role="button"
          tabindex="0"
          style="cursor:pointer"
        >
          <title>{nameOf(n.person).full} {lifespanOf(n.person)}</title>
          <rect width={W} height={H} rx="7" fill={fillFor(n.person)} stroke={strokeFor(n.person)} stroke-width="1.5" stroke-dasharray={sexOf(n.person) === "U" ? "4 3" : undefined} />
          <text x={W / 2} y="20" text-anchor="middle" font-size="12" font-weight="600" fill="#2b2a26">
            {truncate(nameOf(n.person).full, 25)}
          </text>
          <text x={W / 2} y="38" text-anchor="middle" font-size="11" fill="#7c776b">
            {lifespanOf(n.person)}
          </text>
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
              onkeydown={(e) => e.key === "Enter" && app.cycleParentFamily(n.person.xref!)}
            >
              <title>{i18n.t.pedigreeView.switchParents}</title>
              <circle cx={W - 2} cy={H / 2} r="8" fill="#fffdf6" stroke="#8f8a7c" />
              <text x={W - 2} y={H / 2 + 4} text-anchor="middle" font-size="10" fill="#5d584d">⇄</text>
            </g>
          {/if}
        </g>
      {/each}
    </svg>
  </div>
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

  .scroll {
    height: 100%;
    overflow: auto;
    padding: 0.5rem;
  }

  svg {
    display: block;
  }
</style>
