<script lang="ts">
  /** Kleine Vorschau einer Datei: das Bild, bei Dokumenten Symbol und Endung. */
  import { isImageMedia, mediaExtension } from "@stemmly/gedcom-core";
  import FileText from "@lucide/svelte/icons/file-text";
  import ImageOff from "@lucide/svelte/icons/image-off";
  import MediaImg from "./MediaImg.svelte";

  let { url, form, size = "3rem" }: { url: string; form?: string; /** Kantenlänge (CSS). */ size?: string } = $props();

  const image = $derived(isImageMedia(url, form));
</script>

<span class="media-thumb" style:--thumb={size}>
  {#if image}
    <MediaImg src={url} alt="" loading="lazy">
      {#snippet fallback()}<ImageOff size={18} aria-hidden="true" />{/snippet}
    </MediaImg>
  {:else}
    <FileText size={18} aria-hidden="true" />
    <span class="ext">{mediaExtension(url).toUpperCase().slice(0, 5)}</span>
  {/if}
</span>

<style>
  .media-thumb {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.1rem;
    flex-shrink: 0;
    width: var(--thumb);
    height: var(--thumb);
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--r-sm);
    background: var(--panel-2);
    color: var(--muted);
    line-height: 1;
  }

  .media-thumb :global(img) {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .ext {
    font-size: var(--fs-xs);
  }
</style>
