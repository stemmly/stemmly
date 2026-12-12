<script lang="ts">
  import { downloadSvg } from "../svg-export";
  import PrintDialog from "./PrintDialog.svelte";
  import { onMount } from "svelte";
  import { select } from "d3-selection";
  import { zoom, zoomIdentity, type D3ZoomEvent } from "d3-zoom";
  import { app } from "../state.svelte";
  import { lifespanOf, nameOf, sexOf, parentsHeadings } from "@stemmly/gedcom-core";
  import { CARD_H, CARD_W, layoutTree } from "../tree-layout";
  import { truncate } from "../util";
  import { i18n } from "../i18n.svelte";

  let svgEl: SVGSVGElement;
  /** SVG für den Druckdialog (svgEl selbst bleibt bewusst nicht reaktiv). */
  let printSvg = $state<SVGSVGElement | null>(null);
  let upDepth = $state(3);
  let downDepth = $state(2);
  let transform = $state(zoomIdentity);

  const layout = $derived.by(() => {
    const focus = app.focusPerson();
    if (!app.model || !focus) return null;
    return layoutTree(app.model, focus, upDepth, downDepth, app.parentChoice);
  });

  const zoomBehavior = zoom<SVGSVGElement, unknown>()
    .scaleExtent([0.15, 3])
    .on("zoom", (e: D3ZoomEvent<SVGSVGElement, unknown>) => {
      transform = e.transform;
    });

  function center() {
    const { width, height } = svgEl.getBoundingClientRect();
    select(svgEl).call(zoomBehavior.transform, zoomIdentity.translate(width / 2, height / 2));
  }

  onMount(() => {
    select(svgEl).call(zoomBehavior);
    center();
  });

  // Bei Fokuswechsel neu zentrieren
  $effect(() => {
    void app.focusXref;
    if (svgEl) center();
  });

  function cardClass(sex: "M" | "F" | "U" | undefined): string {
    return sex === "M" ? "card m" : sex === "F" ? "card f" : sex === "U" ? "card u" : "card";
  }
</script>

<div class="tree">
  <div class="view-toolbar">
    <span class="group">
      {i18n.t.treeView.ancestors}
      <button onclick={() => (upDepth = Math.max(1, upDepth - 1))}>−</button>
      {upDepth}
      <button onclick={() => (upDepth = Math.min(10, upDepth + 1))}>+</button>
    </span>
    <span class="group">
      {i18n.t.treeView.descendants}
      <button onclick={() => (downDepth = Math.max(0, downDepth - 1))}>−</button>
      {downDepth}
      <button onclick={() => (downDepth = Math.min(10, downDepth + 1))}>+</button>
    </span>
    <button onclick={center}>{i18n.t.treeView.center}</button>
    <button onclick={() => svgEl && downloadSvg(svgEl, `${i18n.t.treeView.fileName}.svg`)}>{i18n.t.common.exportSvg}</button>
    <button onclick={() => (printSvg = svgEl)}>{i18n.t.common.printPdf}</button>
  </div>

  <svg bind:this={svgEl}>
    <g transform="translate({transform.x},{transform.y}) scale({transform.k})">
      {#if layout}
        {#each layout.links as link, i (i)}
          <path class="link" d={link.path} />
        {/each}
        {#each layout.cards as card (card.person.xref + ":" + card.x + ":" + card.y)}
          {@const name = nameOf(card.person)}
          <g
            class={cardClass(sexOf(card.person))}
            class:focus={card.isFocus}
            transform="translate({card.x},{card.y})"
            onclick={() => app.show(card.person.xref!)}
            onkeydown={(e) => e.key === "Enter" && app.show(card.person.xref!)}
            role="button"
            tabindex="0"
          >
            <title>{name.full} {lifespanOf(card.person)}</title>
            <rect width={CARD_W} height={CARD_H} rx="8" />
            <text class="name" x={CARD_W / 2} y="24">{truncate(name.full, 24)}</text>
            <text class="years" x={CARD_W / 2} y="44">{lifespanOf(card.person)}</text>
            {#if card.moreUp}
              <g
                class="more"
                data-no-export
                role="button"
                tabindex="0"
                onclick={(e) => {
                  e.stopPropagation();
                  app.focusXref = card.person.xref!;
                }}
                onkeydown={(e) => e.key === "Enter" && (app.focusXref = card.person.xref!)}
              >
                <title>{i18n.t.treeView.moreAncestors}</title>
                <circle cx={CARD_W / 2} cy="0" r="9" />
                <text x={CARD_W / 2} y="4">+</text>
              </g>
            {/if}
            {#if card.parentFamilies}
              {@const shown = app.model?.parentFamily(card.person, "preferred", app.parentChoice[card.person.xref!])}
              {@const pf = app.model?.parentFamiliesOf(card.person).find((p) => p.fam === shown)}
              <g
                class="more switch"
                data-no-export
                role="button"
                tabindex="0"
                onclick={(e) => {
                  e.stopPropagation();
                  app.cycleParentFamily(card.person.xref!);
                }}
                onkeydown={(e) => e.key === "Enter" && app.cycleParentFamily(card.person.xref!)}
              >
                <title>{i18n.t.treeView.parentFamilies(card.parentFamilies, pf ? parentsHeadings()[pf.pedi] : "")}</title>
                <circle cx={CARD_W - 12} cy="0" r="9" />
                <text x={CARD_W - 12} y="4">⇄</text>
              </g>
            {/if}
            {#if card.moreDown}
              <g
                class="more"
                data-no-export
                role="button"
                tabindex="0"
                onclick={(e) => {
                  e.stopPropagation();
                  app.focusXref = card.person.xref!;
                }}
                onkeydown={(e) => e.key === "Enter" && (app.focusXref = card.person.xref!)}
              >
                <title>{i18n.t.treeView.moreDescendants}</title>
                <circle cx={CARD_W / 2} cy={CARD_H} r="9" />
                <text x={CARD_W / 2} y={CARD_H + 4}>+</text>
              </g>
            {/if}
          </g>
        {/each}
      {/if}
    </g>
  </svg>
</div>

{#if printSvg}
  <PrintDialog
    svg={printSvg}
    defaultTitle={i18n.t.treeView.printTitle(app.focusPerson() ? nameOf(app.focusPerson()!).full : "")}
    fileName={i18n.t.treeView.fileName}
    onclose={() => (printSvg = null)}
  />
{/if}

<style>
  .tree {
    height: 100%;
    position: relative;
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
    stroke: var(--neutral-border);
    stroke-width: 1.5;
  }

  .card {
    cursor: pointer;
  }

  .card rect {
    fill: var(--neutral);
    stroke: var(--neutral-border);
    stroke-width: 1.5;
  }

  .card.m rect {
    fill: var(--male);
    stroke: var(--male-border);
  }

  .card.f rect {
    fill: var(--female);
    stroke: var(--female-border);
  }

  .card.u rect {
    fill: var(--unknown);
    stroke: var(--unknown-border);
    stroke-dasharray: 4 3;
  }

  .card.focus rect {
    stroke: var(--accent);
    stroke-width: 3;
  }

  .card:hover rect {
    filter: brightness(0.96);
  }

  .card text {
    text-anchor: middle;
    fill: var(--text);
    pointer-events: none;
  }

  .card .name {
    font-size: 13px;
    font-weight: 600;
  }

  .card .years {
    font-size: 11.5px;
    fill: var(--muted);
  }

  .more circle {
    fill: var(--panel);
    stroke: var(--accent);
    stroke-width: 1.5;
  }

  .more text {
    font-size: 13px;
    fill: var(--accent);
    pointer-events: none;
  }
</style>
