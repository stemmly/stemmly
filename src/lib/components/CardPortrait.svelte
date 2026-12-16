<svelte:options namespace="svg" />

<script lang="ts">
  /**
   * Rundes Porträt auf einer Karte in Stammbaum und Ahnentafel (SVG). Ohne
   * Foto stehen die Initialen im Kreis, damit alle Karten gleich aufgebaut sind.
   */
  import type { GedcomNode } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { initialsOf, personPortrait } from "../portraits.svelte";

  let { person, cx, cy, r }: { person: GedcomNode; cx: number; cy: number; r: number } = $props();

  const uid = $props.id();
  const href = $derived(app.model ? personPortrait(app.model, person) : null);
</script>

<g class="portrait" aria-hidden="true">
  {#if href}
    <clipPath id="clip-{uid}">
      <circle {cx} {cy} {r} />
    </clipPath>
    <image {href} x={cx - r} y={cy - r} width={r * 2} height={r * 2} clip-path="url(#clip-{uid})" preserveAspectRatio="xMidYMid slice" />
    <circle class="ring" {cx} {cy} {r} />
  {:else}
    <circle class="placeholder" {cx} {cy} {r} />
    <text class="initials" x={cx} y={cy} dy="0.35em">{initialsOf(person)}</text>
  {/if}
</g>

<style>
  .ring {
    fill: none;
    stroke: var(--panel);
    stroke-width: 1.5;
  }

  .placeholder {
    fill: var(--panel);
    fill-opacity: 0.7;
    stroke: var(--border);
    stroke-width: 1;
  }

  /* überschreibt die Textregeln der Karte (Name, Lebensdaten) */
  .portrait .initials {
    font-size: 12px;
    font-weight: 600;
    fill: var(--muted);
    text-anchor: middle;
  }
</style>
