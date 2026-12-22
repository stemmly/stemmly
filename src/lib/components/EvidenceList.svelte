<script lang="ts">
  /**
   * Belege an einem Zitat oder einer Quelle: Vorschau mit Öffnen und
   * Entfernen, dazu „Beleg hinzufügen…“ (neue oder schon vorhandene Datei).
   */
  import { mediaFileName, type GedcomNode, type MediaInfo } from "@stemmly/gedcom-core";
  import FilePlus from "@lucide/svelte/icons/file-plus";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Paperclip from "@lucide/svelte/icons/paperclip";
  import X from "@lucide/svelte/icons/x";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { addMediaFiles } from "../media-add";
  import Menu from "./ui/Menu.svelte";
  import MediaPicker from "./MediaPicker.svelte";
  import MediaThumb from "./MediaThumb.svelte";
  import MediaViewer, { type ViewerItem } from "./MediaViewer.svelte";

  let {
    media,
    prefer,
    at,
    describe = {},
    onadd,
    onremove,
  }: {
    media: MediaInfo[];
    /** Dateien, die die Auswahl zuerst anbietet. */
    prefer?: () => string[];
    /** Zitat oder Quelle, an die neue Dateien kommen (für den Ablagevorschlag). */
    at?: () => GedcomNode | undefined;
    /** Angaben des Zitats für die große Ansicht. */
    describe?: Partial<ViewerItem>;
    onadd: (files: { url: string; title?: string }[]) => void;
    onremove: (m: MediaInfo) => void;
  } = $props();

  const t = $derived(i18n.t.evidence);
  let picking = $state(false);
  let viewing = $state<number | null>(null);
  const items: ViewerItem[] = $derived(media.map((m) => ({ ...describe, url: m.url, form: m.form, title: m.title })));
  const nameOfFile = (m: MediaInfo) => m.title ?? mediaFileName(m.url);

  async function addNew() {
    const paths = await addMediaFiles({ documents: true, at: at?.() });
    if (paths.length > 0) onadd(paths.map((url) => ({ url })));
  }
</script>

<div class="evidence" data-evidence>
  {#if media.length > 0}
    <ul aria-label={t.label}>
      {#each media as m, i (m.node)}
        <li>
          <button class="ghost open" onclick={() => (viewing = i)} title={m.url} aria-label={t.open(nameOfFile(m))}>
            <MediaThumb url={m.url} form={m.form} size="2.5rem" />
            <span class="name">{nameOfFile(m)}</span>
          </button>
          {#if app.canEdit}
            <button
              class="ghost icon quiet"
              title={t.remove}
              aria-label={t.removeNamed(nameOfFile(m))}
              onclick={() => {
                onremove(m);
                app.notice = t.removed(nameOfFile(m));
              }}
            >
              <X size={15} />
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
  {#if app.canEdit}
    <Menu
      label={t.add}
      align="start"
      triggerClass="ghost add-evidence"
      items={[
        { label: t.addNew, icon: FilePlus, onselect: () => void addNew() },
        { label: t.addExisting, icon: FolderOpen, onselect: () => (picking = true) },
      ]}
    >
      {#snippet trigger()}<Paperclip size={14} />{t.add}{/snippet}
    </Menu>
  {/if}
</div>

{#if picking}
  <MediaPicker
    prefer={prefer?.() ?? []}
    exclude={media.map((m) => m.url)}
    onpick={(url, title) => {
      picking = false;
      onadd([{ url, title }]);
    }}
    oncancel={() => (picking = false)}
  />
{/if}
{#if viewing !== null && items.length > 0}
  <MediaViewer {items} start={viewing} onclose={() => (viewing = null)} />
{/if}

<style>
  .evidence {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.25rem;
  }

  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;
  }

  li {
    display: flex;
    align-items: center;
    gap: 0.25rem;
  }

  .open {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem;
    text-align: left;
  }

  .name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-sm);
  }

  .quiet {
    color: var(--muted);
  }

  .quiet:hover:not(:disabled) {
    color: var(--danger-text);
  }

  .evidence :global(.add-evidence) {
    font-size: var(--fs-sm);
    color: var(--muted);
    padding: 0.25rem 0.5rem;
    margin-left: -0.5rem;
  }
</style>
