<script lang="ts">
  /**
   * Formatierter Text einer Geschichte: Absätze, Zwischenüberschriften,
   * Listen, Zitate und Bilder. Der Text kann aus fremden Dateien stammen —
   * er wird deshalb nie als HTML eingesetzt, sondern Block für Block als
   * eigene Elemente aufgebaut.
   */
  import { parseStoryBody, type StoryInline } from "@stemmly/gedcom-core";
  import ImageOff from "@lucide/svelte/icons/image-off";
  import MediaImg from "./MediaImg.svelte";
  import { i18n } from "../i18n.svelte";

  let { body }: { body: string } = $props();

  const blocks = $derived(parseStoryBody(body));
</script>

{#snippet inline(parts: StoryInline[])}{#each parts as part, i (i)}{#if part.type === "boldItalic"}<strong><em>{part.text}</em></strong>{:else if part.type === "bold"}<strong>{part.text}</strong>{:else if part.type === "italic"}<em>{part.text}</em>{:else}{part.text}{/if}{/each}{/snippet}

{#snippet lines(all: StoryInline[][])}{#each all as line, i (i)}{#if i > 0}<br />{/if}{@render inline(line)}{/each}{/snippet}

<div class="story-content">
  {#each blocks as block, i (i)}
    {#if block.type === "paragraph"}
      <p>{@render lines(block.lines)}</p>
    {:else if block.type === "heading"}
      <h3>{@render inline(block.inlines)}</h3>
    {:else if block.type === "list"}
      <ul>
        {#each block.items as item, j (j)}
          <li>{@render inline(item)}</li>
        {/each}
      </ul>
    {:else if block.type === "quote"}
      <blockquote>{@render lines(block.lines)}</blockquote>
    {:else}
      <figure>
        <!-- nur eigene Dateien: Bilder von Internetadressen werden nicht geladen (der Text kann aus einem fremden Paket stammen) -->
        {#if !/^[a-z][a-z0-9+.-]*:/i.test(block.path)}<MediaImg src={block.path} alt={block.caption} />{/if}
        <!-- nur sichtbar, solange kein Bild da ist (Datei fehlt) -->
        <span class="missing"><ImageOff size={16} />{i18n.t.storyDialog.photoMissing}</span>
        {#if block.caption}<figcaption>{block.caption}</figcaption>{/if}
      </figure>
    {/if}
  {/each}
</div>

<style>
  /* Lesetext: etwas größer als die Oberfläche, kurze Zeilen, luftiger Abstand */
  .story-content {
    max-width: 62ch;
    font-size: var(--fs-lg);
    line-height: 1.65;
    overflow-wrap: anywhere;
  }

  .story-content > :first-child {
    margin-top: 0;
  }

  .story-content > :last-child {
    margin-bottom: 0;
  }

  p,
  ul,
  blockquote,
  figure {
    margin: 0 0 1em;
  }

  h3 {
    font-size: 1.15em;
    line-height: 1.3;
    margin: 1.6em 0 0.5em;
  }

  ul {
    padding-left: 1.4em;
  }

  li + li {
    margin-top: 0.25em;
  }

  blockquote {
    padding: 0.1em 0 0.1em 1em;
    border-left: 3px solid var(--accent-text);
    color: var(--muted);
    font-style: italic;
  }

  figure {
    margin-top: 1.4em;
    margin-bottom: 1.4em;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.5em;
  }

  figure :global(img) {
    display: block;
    max-width: 100%;
    max-height: 26rem;
    border-radius: var(--r-md);
    border: 1px solid var(--border);
  }

  figcaption {
    font-size: var(--fs-sm);
    line-height: 1.4;
    color: var(--muted);
    text-align: center;
  }

  .missing {
    display: none;
    align-items: center;
    gap: 0.4rem;
    padding: 0.5rem 0.75rem;
    border: 1px dashed var(--border-strong);
    border-radius: var(--r-md);
    color: var(--muted);
    font-size: var(--fs-sm);
    line-height: 1.4;
  }

  figure:not(:has(:global(img))) .missing {
    display: inline-flex;
  }
</style>
