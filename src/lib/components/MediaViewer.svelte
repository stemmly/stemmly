<script lang="ts" module>
  export interface ViewerItem {
    url: string;
    form?: string;
    title?: string;
    /** Wozu der Beleg gehört, z. B. „Geburt“. */
    context?: string;
    source?: string;
    page?: string;
    quality?: string;
    date?: string;
    text?: string;
    note?: string;
    /** Ob zum Beleg ein Zitat gehört (dann wird auf fehlenden Text hingewiesen). */
    cited?: boolean;
  }
</script>

<script lang="ts">
  /**
   * Belege groß ansehen: Bild mit Zoom und Verschieben, daneben Fundstelle
   * und Text aus der Quelle – so lässt sich eine Abschrift am Scan prüfen.
   * PDF-Dokumente öffnet das Standardprogramm.
   */
  import { formatDate, isImageMedia, isRemoteMedia, mediaFileName, parseGedcomDate, qualityLabels } from "@stemmly/gedcom-core";
  import ChevronLeft from "@lucide/svelte/icons/chevron-left";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import FileText from "@lucide/svelte/icons/file-text";
  import ImageOff from "@lucide/svelte/icons/image-off";
  import Maximize from "@lucide/svelte/icons/maximize";
  import ZoomIn from "@lucide/svelte/icons/zoom-in";
  import ZoomOut from "@lucide/svelte/icons/zoom-out";
  import { i18n } from "../i18n.svelte";
  import { openMedia } from "../media";
  import { IS_DESKTOP, message } from "../platform";
  import { errorText } from "../platform/desktop";
  import Dialog from "./ui/Dialog.svelte";
  import MediaImg from "./MediaImg.svelte";

  let { items, start = 0, onclose }: { items: ViewerItem[]; start?: number; onclose: () => void } = $props();

  const t = $derived(i18n.t.mediaViewer);
  // svelte-ignore state_referenced_locally -- Startwert
  let index = $state(start);
  const item = $derived(items[Math.min(index, items.length - 1)]);
  const image = $derived(isImageMedia(item.url, item.form));
  const name = $derived(item.title || mediaFileName(item.url));
  const quality = $derived(item.quality ? qualityLabels()[item.quality] : undefined);

  // --- Ausschnitt: Verschiebung in Pixeln, Maßstab gegenüber der Originalgröße ---
  let stage = $state<HTMLDivElement>();
  let natural = $state<{ w: number; h: number } | null>(null);
  let view = $state({ x: 0, y: 0, k: 1 });
  let fitted = 1;

  $effect(() => {
    void item.url;
    natural = null;
  });

  function fit() {
    if (!stage || !natural) return;
    const { clientWidth: w, clientHeight: h } = stage;
    fitted = Math.min(w / natural.w, h / natural.h, 1);
    view = { k: fitted, x: (w - natural.w * fitted) / 2, y: (h - natural.h * fitted) / 2 };
  }

  function zoomBy(factor: number, px?: number, py?: number) {
    if (!stage || !natural) return;
    const cx = px ?? stage.clientWidth / 2;
    const cy = py ?? stage.clientHeight / 2;
    const k = Math.min(Math.max(view.k * factor, fitted * 0.5), Math.max(8, fitted * 8));
    const r = k / view.k;
    view = keepVisible({ k, x: cx - (cx - view.x) * r, y: cy - (cy - view.y) * r });
  }

  /** Ein Rest des Bildes bleibt immer sichtbar. */
  function keepVisible(v: { x: number; y: number; k: number }) {
    if (!stage || !natural) return v;
    const rest = 60;
    return {
      k: v.k,
      x: Math.min(stage.clientWidth - rest, Math.max(rest - natural.w * v.k, v.x)),
      y: Math.min(stage.clientHeight - rest, Math.max(rest - natural.h * v.k, v.y)),
    };
  }

  const pan = (dx: number, dy: number) => (view = keepVisible({ ...view, x: view.x + dx, y: view.y + dy }));

  // Mausrad: passiver Listener würde die Seite mitscrollen
  $effect(() => {
    const el = stage;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomBy(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.002)), e.clientX - r.left, e.clientY - r.top);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  });

  let drag: { x: number; y: number } | null = null;
  let dragging = $state(false);

  function onKey(e: KeyboardEvent) {
    const step = 60;
    const actions: Record<string, () => void> = {
      ArrowLeft: () => pan(step, 0),
      ArrowRight: () => pan(-step, 0),
      ArrowUp: () => pan(0, step),
      ArrowDown: () => pan(0, -step),
      "+": () => zoomBy(1.25),
      "=": () => zoomBy(1.25),
      "-": () => zoomBy(0.8),
      "0": fit,
    };
    const action = actions[e.key];
    if (!action || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    action();
  }

  async function open() {
    try {
      await openMedia(item.url);
    } catch (e) {
      await message(t.openFailed(errorText(e)));
    }
  }
</script>

{#snippet openButton(primary: boolean)}
  <button class:primary onclick={open} data-action="media-open">
    <ExternalLink size={16} />
    {IS_DESKTOP && !isRemoteMedia(item.url) ? t.openExternal : t.openTab}
  </button>
{/snippet}

<Dialog title={name} subtitle={item.context} size="xl" {onclose}>
  <div class="viewer">
    <div class="left">
      {#if image}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
        <div
          class="stage"
          class:dragging
          bind:this={stage}
          role="group"
          tabindex="0"
          aria-label={t.stage}
          data-scale={view.k.toFixed(3)}
          onkeydown={onKey}
          onpointerdown={(e) => {
            if (e.button !== 0) return;
            drag = { x: e.clientX, y: e.clientY };
            dragging = true;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onpointermove={(e) => {
            if (!drag) return;
            pan(e.clientX - drag.x, e.clientY - drag.y);
            drag = { x: e.clientX, y: e.clientY };
          }}
          onpointerup={() => ((drag = null), (dragging = false))}
          onpointercancel={() => ((drag = null), (dragging = false))}
        >
          <MediaImg
            src={item.url}
            alt={name}
            draggable="false"
            style="transform: translate({view.x}px, {view.y}px) scale({view.k}); visibility: {natural ? 'visible' : 'hidden'}"
            onload={(e: Event) => {
              const img = e.currentTarget as HTMLImageElement;
              natural = { w: img.naturalWidth || 1, h: img.naturalHeight || 1 };
              fit();
            }}
          >
            {#snippet fallback()}
              <div class="placeholder"><ImageOff size={40} aria-hidden="true" /><p>{t.notShown}</p></div>
            {/snippet}
          </MediaImg>
        </div>
        <div class="tools">
          <button class="ghost icon" onclick={() => zoomBy(0.8)} title={t.zoomOut} aria-label={t.zoomOut} disabled={!natural}><ZoomOut size={18} /></button>
          <button class="ghost icon" onclick={() => zoomBy(1.25)} title={t.zoomIn} aria-label={t.zoomIn} disabled={!natural}><ZoomIn size={18} /></button>
          <button class="ghost" onclick={fit} disabled={!natural}><Maximize size={16} />{t.fit}</button>
        </div>
      {:else}
        <div class="stage document">
          <div class="placeholder">
            <FileText size={48} aria-hidden="true" />
            <p>{t.documentHint}</p>
            {@render openButton(true)}
          </div>
        </div>
      {/if}
    </div>

    <section class="info" aria-label={t.transcription}>
      {#if item.source}<h3>{item.source}</h3>{/if}
      {#if item.page}<p>{item.page}</p>{/if}
      {#if quality || item.date}
        <p class="muted small">
          {[quality?.label, item.date ? i18n.t.personDetail.entryDate(formatDate(parseGedcomDate(item.date))) : ""].filter(Boolean).join(" · ")}
        </p>
      {/if}
      {#if item.text}
        <h4>{t.transcription}</h4>
        <p class="text">{item.text}</p>
      {:else if item.cited}
        <p class="muted small">{t.noTranscription}</p>
      {/if}
      {#if item.note}
        <h4>{t.note}</h4>
        <p class="text">{item.note}</p>
      {/if}
      <p class="muted small file">{item.url}</p>
    </section>
  </div>

  {#snippet footer()}
    {#if items.length > 1}
      <button class="icon" onclick={() => (index = (index - 1 + items.length) % items.length)} title={t.previous} aria-label={t.previous}><ChevronLeft size={16} /></button>
      <span class="muted small">{t.position(index + 1, items.length)}</span>
      <button class="icon" onclick={() => (index = (index + 1) % items.length)} title={t.next} aria-label={t.next}><ChevronRight size={16} /></button>
    {/if}
    {#if image}{@render openButton(false)}{/if}
    <span class="spacer"></span>
    <button class:primary={image} onclick={onclose}>{i18n.t.common.close}</button>
  {/snippet}
</Dialog>

<style>
  .viewer {
    display: flex;
    gap: 1rem;
    align-items: stretch;
  }

  .left {
    flex: 1 1 auto;
    min-width: 0;
  }

  .stage {
    position: relative;
    height: min(60vh, 38rem);
    overflow: hidden;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    cursor: grab;
    touch-action: none;
    user-select: none;
  }

  .stage.dragging {
    cursor: grabbing;
  }

  .stage.document {
    cursor: default;
  }

  .stage :global(img) {
    position: absolute;
    top: 0;
    left: 0;
    max-width: none;
    transform-origin: 0 0;
  }

  .placeholder {
    height: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.5rem;
    padding: 1rem;
    text-align: center;
    color: var(--muted);
  }

  .tools {
    display: flex;
    gap: 0.25rem;
    margin-top: 0.5rem;
  }

  .info {
    flex: 0 0 17rem;
    max-height: min(64vh, 41rem);
    overflow-y: auto;
    font-size: var(--fs-sm);
  }

  .info h3 {
    margin: 0 0 0.25rem;
    font-size: var(--fs-md);
    overflow-wrap: anywhere;
  }

  .info h4 {
    margin: 1rem 0 0.25rem;
    font-size: var(--fs-sm);
  }

  .info p {
    margin: 0 0 0.25rem;
    overflow-wrap: anywhere;
  }

  .text {
    white-space: pre-wrap;
    user-select: text;
  }

  .file {
    margin-top: 1rem !important;
  }

  .spacer {
    flex: 1;
  }

  @media (max-width: 800px) {
    .viewer {
      flex-direction: column;
    }

    .info {
      flex-basis: auto;
    }
  }
</style>
