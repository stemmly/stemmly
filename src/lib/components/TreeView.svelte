<script lang="ts">
  import ChartSwitch from "./ChartSwitch.svelte";
  import { downloadSvg } from "../svg-export";
  import PrintDialog from "./PrintDialog.svelte";
  import { onMount, untrack } from "svelte";
  import Menu, { type MenuItem } from "./ui/Menu.svelte";
  import Minus from "@lucide/svelte/icons/minus";
  import Plus from "@lucide/svelte/icons/plus";
  import LocateFixed from "@lucide/svelte/icons/locate-fixed";
  import Printer from "@lucide/svelte/icons/printer";
  import FileDown from "@lucide/svelte/icons/file-down";
  import { select } from "d3-selection";
  import { zoom, zoomIdentity, type D3ZoomEvent } from "d3-zoom";
  import { app } from "../state.svelte";
  import { lifespanOf, nameOf, sexOf, parentsHeadings } from "@stemmly/gedcom-core";
  import { CARD_H, CARD_W, layoutTree } from "../tree-layout";
  import { truncate } from "../util";
  import { i18n } from "../i18n.svelte";

  let svgEl: SVGSVGElement;
  let toolbarEl: HTMLDivElement;
  /** Breite beim letzten Zentrieren bzw. Größenwechsel (für den Ausgleich beim Öffnen des Seitenpanels). */
  let lastWidth = 0;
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

  /** Abstand des Inhalts zur Werkzeugleiste und zum Rand. */
  const PAD = 16;
  /** Kleinster Maßstab, auf den „Zentrieren“ einen hohen Baum verkleinert. */
  const MIN_FIT = 0.6;

  /**
   * Stellt den Baum so ein, dass er unter der schwebenden Werkzeugleiste
   * beginnt: die Fokusperson waagerecht in der Mitte, der Baum senkrecht
   * mittig im freien Bereich. Passt er nicht hinein, wird er verkleinert
   * (höchstens auf MIN_FIT) und beginnt direkt unter der Leiste.
   */
  function center() {
    if (!svgEl) return;
    const { width, height } = svgEl.getBoundingClientRect();
    lastWidth = width;
    const top = (toolbarEl ? toolbarEl.offsetTop + toolbarEl.offsetHeight : 0) + PAD;
    const cards = layout?.cards ?? [];
    let k = 1;
    let ty = (top + height) / 2;
    if (cards.length > 0) {
      // 10 = Platz für die runden Knöpfe am Kartenrand
      const minY = Math.min(...cards.map((c) => c.y)) - 10;
      const maxY = Math.max(...cards.map((c) => c.y)) + CARD_H + 10;
      const avail = Math.max(height - top - PAD, CARD_H);
      k = Math.min(1, Math.max(MIN_FIT, avail / (maxY - minY)));
      ty = top + Math.max(0, (avail - (maxY - minY) * k) / 2) - minY * k;
      // die Fokusperson (y = 0) bleibt in jedem Fall im Bild
      ty = Math.min(ty, height - PAD - (CARD_H / 2) * k);
    }
    select(svgEl).call(zoomBehavior.transform, zoomIdentity.translate(width / 2, ty).scale(k));
  }

  onMount(() => {
    select(svgEl).call(zoomBehavior);
    center();
    // Öffnet oder schließt sich das Seitenpanel, bleibt der Ausschnitt mittig
    const ro = new ResizeObserver(() => {
      const { width } = svgEl.getBoundingClientRect();
      if (lastWidth && width !== lastWidth) select(svgEl).call(zoomBehavior.translateBy, (width - lastWidth) / 2 / transform.k, 0);
      lastWidth = width;
    });
    ro.observe(svgEl);
    return () => ro.disconnect();
  });

  // Bei Fokuswechsel neu zentrieren
  $effect(() => {
    void app.focusXref;
    untrack(center);
  });

  const outputItems: MenuItem[] = $derived([
    { label: i18n.t.common.printPdf, icon: Printer, onselect: () => (printSvg = svgEl) },
    { label: i18n.t.common.exportSvg, icon: FileDown, onselect: () => svgEl && downloadSvg(svgEl, `${i18n.t.treeView.fileName}.svg`) },
  ]);

  /** Zeichen der runden Knöpfe an den Karten (um den Mittelpunkt gezeichnet). */
  const GLYPH_PLUS = "M-4 0H4M0-4V4";
  const GLYPH_SWITCH = "M-4.5-2H4.5M2-4.5L4.5-2L2 .5M4.5 2H-4.5M-2-.5L-4.5 2L-2 4.5";

  function cardClass(sex: "M" | "F" | "U" | undefined): string {
    return sex === "M" ? "card m" : sex === "F" ? "card f" : sex === "U" ? "card u" : "card";
  }
</script>

{#snippet stepper(label: string, value: number, min: number, max: number, set: (v: number) => void)}
  <span class="group stepper" role="group" aria-label={label}>
    <span>{label}</span>
    <button class="icon" disabled={value <= min} title={i18n.t.charts.fewer(label)} aria-label={i18n.t.charts.fewer(label)} onclick={() => set(value - 1)}>
      <Minus size={14} />
    </button>
    <span class="value" aria-live="polite">{value}</span>
    <button class="icon" disabled={value >= max} title={i18n.t.charts.more(label)} aria-label={i18n.t.charts.more(label)} onclick={() => set(value + 1)}>
      <Plus size={14} />
    </button>
  </span>
{/snippet}

<div class="tree">
  <div class="view-toolbar" bind:this={toolbarEl}>
    <ChartSwitch />
    {@render stepper(i18n.t.treeView.ancestors, upDepth, 1, 10, (v) => (upDepth = v))}
    {@render stepper(i18n.t.treeView.descendants, downDepth, 0, 10, (v) => (downDepth = v))}
    <button onclick={center}><LocateFixed size={15} />{i18n.t.treeView.center}</button>
    <Menu label={i18n.t.charts.output} items={outputItems} triggerClass="" align="start">
      {#snippet trigger()}<Printer size={15} />{i18n.t.charts.output}{/snippet}
    </Menu>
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
            onkeydown={(e) => {
              if (e.target !== e.currentTarget || (e.key !== "Enter" && e.key !== " ")) return;
              e.preventDefault();
              app.show(card.person.xref!);
            }}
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
                onkeydown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), (app.focusXref = card.person.xref!))}
              >
                <title>{i18n.t.treeView.moreAncestors}</title>
                <circle cx={CARD_W / 2} cy="0" r="9" />
                <path class="glyph" transform="translate({CARD_W / 2},0)" d={GLYPH_PLUS} />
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
                onkeydown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), app.cycleParentFamily(card.person.xref!))}
              >
                <title>{i18n.t.treeView.parentFamilies(card.parentFamilies, pf ? parentsHeadings()[pf.pedi] : "")}</title>
                <circle cx={CARD_W - 12} cy="0" r="9" />
                <path class="glyph" transform="translate({CARD_W - 12},0)" d={GLYPH_SWITCH} />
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
                onkeydown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), (app.focusXref = card.person.xref!))}
              >
                <title>{i18n.t.treeView.moreDescendants}</title>
                <circle cx={CARD_W / 2} cy={CARD_H} r="9" />
                <path class="glyph" transform="translate({CARD_W / 2},{CARD_H})" d={GLYPH_PLUS} />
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
    stroke: var(--accent-text);
    stroke-width: 3;
  }

  .card:hover rect {
    stroke-width: 2.5;
  }

  .card.focus:hover rect {
    stroke-width: 3.5;
  }

  /* Tastaturfokus: der globale Fokusring (box-shadow) wirkt in SVG nicht */
  .card:focus-visible,
  .more:focus-visible {
    outline: 2px solid var(--accent-text);
    outline-offset: 3px;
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
    stroke: var(--accent-text);
    stroke-width: 1.5;
  }

  .more:hover circle {
    fill: var(--accent-soft);
  }

  .glyph {
    fill: none;
    stroke: var(--accent-text);
    stroke-width: 1.5;
    stroke-linecap: round;
    stroke-linejoin: round;
    pointer-events: none;
  }
</style>
