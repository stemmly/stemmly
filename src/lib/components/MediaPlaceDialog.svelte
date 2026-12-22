<script lang="ts">
  /** Neue Dateien ablegen (Plan 21A): Ordner und Name als änderbarer Vorschlag je Datei. */
  import { checkMediaPath, diskKey, mediaFileName } from "@stemmly/gedcom-core";
  import { untrack } from "svelte";
  import type { PlaceRequest } from "../media-order.svelte";
  import { i18n } from "../i18n.svelte";
  import Dialog from "./ui/Dialog.svelte";

  let { request }: { request: PlaceRequest } = $props();
  const t = $derived(i18n.t.mediaPlace);
  /** Ohne „medien/“, das steht davor. */
  let targets = $state(untrack(() => request.files.map((f) => f.target.slice("medien/".length))));

  const full = $derived(targets.map((x) => `medien/${x.trim()}`));
  const problems = $derived(
    full.map((path, i) => {
      const bad = checkMediaPath(path, request.files[i].source);
      if (bad) return t.problems[bad];
      if (request.occupied.has(diskKey(path))) return t.problems.taken;
      return full.some((p, k) => k < i && diskKey(p) === diskKey(path)) ? t.problems.twice : null;
    }),
  );
  const ready = $derived(problems.every((p) => !p));

  const done = (ok: boolean) => request.resolve(ok ? request.files.map((f, i) => ({ source: f.source, target: full[i] })) : null);
</script>

<Dialog title={t.title} onclose={() => done(false)} size="lg">
  <p class="muted">{t.intro}</p>
  <form
    id="media-place"
    onsubmit={(e) => {
      e.preventDefault();
      if (ready) done(true);
    }}
  >
    {#each request.files as f, i (f.source)}
      <label data-place={mediaFileName(f.source)}>
        <span class="source" title={f.source}>{mediaFileName(f.source)}</span>
        <span class="target">
          <span class="muted" aria-hidden="true">medien/</span>
          <input type="text" bind:value={targets[i]} aria-label={t.target(mediaFileName(f.source))} aria-invalid={!!problems[i]} spellcheck="false" autocomplete="off" />
        </span>
        {#if problems[i]}<span class="error" role="alert">{problems[i]}</span>{/if}
      </label>
    {/each}
  </form>
  {#snippet footer()}
    <button onclick={() => done(false)}>{i18n.t.common.cancel}</button>
    <button class="primary" type="submit" form="media-place" disabled={!ready} data-action="media-place">{t.add(request.files.length)}</button>
  {/snippet}
</Dialog>

<style>
  p {
    margin: 0;
  }
  form {
    display: flex;
    flex-direction: column;
    gap: 0.9rem;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .source {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .target {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }
  .target input {
    flex: 1;
    min-width: 0;
  }
  .error {
    color: var(--danger);
    font-size: var(--fs-sm);
  }
</style>
