<script lang="ts">
  import type { Snippet } from "svelte";
  import type { HTMLImgAttributes } from "svelte/elements";
  import { app } from "../state.svelte";
  import { resolveMedia } from "../media";

  let {
    src,
    alt = "",
    fallback,
    ...rest
  }: { src: string; alt?: string; /** Anzeige, wenn das Bild fehlt oder nicht lädt. */ fallback?: Snippet } & HTMLImgAttributes = $props();

  let url = $state<string | null>(null);
  let failed = $state(false);

  $effect(() => {
    void app.mediaVersion;
    const s = src;
    url = null;
    failed = false;
    resolveMedia(s).then((u) => {
      if (s === src) {
        url = u;
        if (!u) failed = true;
      }
    });
  });
</script>

{#if url && !failed}
  <img src={url} {alt} {...rest} onerror={() => (failed = true)} />
{:else if failed && fallback}
  {@render fallback()}
{/if}
