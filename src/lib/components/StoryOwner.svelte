<script lang="ts">
  /**
   * „zu Jonas Wegener“ bzw. „zur Familie Jonas Wegener und Sarah Hofmann“:
   * nennt, zu wem eine Geschichte gehört; mit `onpick` sind die Personen
   * anklickbar.
   */
  import { nameOf, storyOwnerName, type GedcomNode } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";

  let { owner, onpick }: { owner: GedcomNode; onpick?: (xref: string) => void } = $props();

  const t = $derived(i18n.t.storyDialog);
  const model = $derived(app.model);
  const partners = $derived(model && owner.tag === "FAM" ? model.parentsIn(owner) : []);
</script>

{#snippet person(p: GedcomNode)}{#if onpick}<button class="link" data-story-owner={p.xref} onclick={() => onpick(p.xref!)}>{nameOf(p).full}</button>{:else}<span class="name">{nameOf(p).full}</span>{/if}{/snippet}

<span class="story-owner">
  {#if owner.tag !== "FAM"}
    {t.aboutPerson}{" "}{@render person(owner)}
  {:else if partners.length > 0}
    {t.aboutFamily}{#each partners as p, i (p.xref)}{" "}{#if i > 0}{t.and}{" "}{/if}{@render person(p)}{/each}
  {:else if model}
    {storyOwnerName(model, owner)}
  {/if}
</span>

<style>
  .story-owner {
    color: var(--muted);
  }

  .name {
    color: var(--text);
    font-weight: 600;
  }
</style>
