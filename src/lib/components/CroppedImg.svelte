<script lang="ts">
  /**
   * Foto im Rahmen des Aufrufers (Größe und Form über `class`), auf Wunsch
   * nur der Ausschnitt einer Person (`crop`, Pixel des Originals). Der
   * Ausschnitt wird auf das Seitenverhältnis des Rahmens erweitert, damit
   * nichts verzerrt; ohne Ausschnitt füllt das ganze Foto den Rahmen.
   */
  import { fitCrop, type Crop } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { resolveMedia } from "../media";

  let {
    src,
    crop,
    alt = "",
    title,
    class: cls = "",
  }: { src: string; crop?: Crop; alt?: string; title?: string; class?: string } = $props();

  let url = $state<string | null>(null);
  let failed = $state(false);
  let natural = $state<{ w: number; h: number } | null>(null);
  let box = $state<{ w: number; h: number }>({ w: 1, h: 1 });

  $effect(() => {
    void app.mediaVersion;
    const s = src;
    url = null;
    failed = false;
    natural = null;
    resolveMedia(s).then((u) => {
      if (s !== src) return;
      url = u;
      if (!u) failed = true;
    });
  });

  /** Lage des Bildes im Rahmen (Prozent), sobald die Bildgröße bekannt ist. */
  const placement = $derived.by(() => {
    if (!crop || !natural || box.w <= 0 || box.h <= 0) return null;
    const f = fitCrop(crop, natural.w, natural.h, box.w / box.h);
    return {
      width: (natural.w / f.width) * 100,
      height: (natural.h / f.height) * 100,
      left: (-f.left / f.width) * 100,
      top: (-f.top / f.height) * 100,
    };
  });
</script>

{#if url && !failed}
  <span class="cropped {cls}" {title} bind:clientWidth={box.w} bind:clientHeight={box.h}>
    <img
      src={url}
      {alt}
      class:placed={!!placement}
      class:waiting={!!crop && !placement}
      style={placement
        ? `width:${placement.width}%;height:${placement.height}%;left:${placement.left}%;top:${placement.top}%`
        : undefined}
      onload={(e) => {
        const img = e.currentTarget as HTMLImageElement;
        natural = { w: img.naturalWidth, h: img.naturalHeight };
      }}
      onerror={() => (failed = true)}
    />
  </span>
{/if}

<style>
  .cropped {
    position: relative;
    display: inline-block;
    overflow: hidden;
  }

  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  img.placed {
    position: absolute;
    max-width: none;
    object-fit: fill;
  }

  /* bis die Bildgröße bekannt ist, nicht kurz das ganze Foto zeigen */
  img.waiting {
    visibility: hidden;
  }
</style>
