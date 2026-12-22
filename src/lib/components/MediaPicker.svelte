<script lang="ts">
  /** Eine schon im Stammbaum verwendete Datei auswählen (für Belege). */
  import { mediaFileName, mediaOverview, nameOf, photoKey, type MediaItem } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { normalize } from "../util";
  import Dialog from "./ui/Dialog.svelte";
  import MediaThumb from "./MediaThumb.svelte";

  let {
    prefer = [],
    exclude = [],
    onpick,
    oncancel,
  }: {
    /** Dateien, die zuerst erscheinen (etwa die übrigen Belege derselben Quelle). */
    prefer?: string[];
    /** Dateien, die dort schon hängen. */
    exclude?: string[];
    onpick: (url: string, title: string | undefined) => void;
    oncancel: () => void;
  } = $props();

  const t = $derived(i18n.t.mediaPicker);
  const LIMIT = 60;
  let query = $state("");

  const names = (i: MediaItem) => [...new Set(i.uses.filter((u) => u.record.tag === "INDI").map((u) => nameOf(u.record).full))];
  const all = $derived.by(() => {
    const first = new Set(prefer.map(photoKey));
    const skip = new Set(exclude.map(photoKey));
    const items = (app.model ? mediaOverview(app.model) : []).filter((i) => !i.remote && !skip.has(i.key));
    return items
      .map((item) => ({ item, names: names(item), rank: first.has(item.key) ? 0 : item.uses.some((u) => u.evidence || u.kind === "source") ? 1 : 2 }))
      .map((e) => ({ ...e, hay: normalize([e.item.title ?? "", e.item.url, ...e.names].join(" ")) }))
      .sort((a, b) => a.rank - b.rank || a.item.url.localeCompare(b.item.url, i18n.locale));
  });
  const matches = $derived.by(() => {
    const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
    return all.filter((e) => words.every((w) => e.hay.includes(w)));
  });
</script>

<Dialog title={t.title} subtitle={t.subtitle} size="md" onclose={oncancel}>
  <!-- svelte-ignore a11y_autofocus -->
  <input type="search" class="search" placeholder={t.search} aria-label={t.search} bind:value={query} autofocus />
  {#if matches.length === 0}
    <p class="muted">{all.length === 0 ? t.empty : t.noMatch}</p>
  {:else}
    <ul>
      {#each matches.slice(0, LIMIT) as e (e.item.key)}
        <li>
          <button class="ghost" data-media={e.item.url} onclick={() => onpick(e.item.url, e.item.title)}>
            <MediaThumb url={e.item.url} form={e.item.form} />
            <span class="text">
              <span class="name">{e.item.title ?? mediaFileName(e.item.url)}</span>
              {#if e.item.title}<span class="muted small">{mediaFileName(e.item.url)}</span>{/if}
              {#if e.names.length > 0}<span class="muted small">{e.names.slice(0, 3).join(", ")}{e.names.length > 3 ? " …" : ""}</span>{/if}
            </span>
          </button>
        </li>
      {/each}
    </ul>
    {#if matches.length > LIMIT}<p class="muted small">{t.more(matches.length - LIMIT)}</p>{/if}
  {/if}
</Dialog>

<style>
  .search {
    width: 100%;
  }

  ul {
    list-style: none;
    margin: 0.75rem 0 0;
    padding: 0;
    max-height: 50vh;
    overflow-y: auto;
  }

  li button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.25rem 0.5rem;
    text-align: left;
  }

  .text {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .name,
  .text .small {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
