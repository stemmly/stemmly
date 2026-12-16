<script lang="ts">
  /**
   * Personen auf einem Foto markieren: Rahmen um ein Gesicht ziehen und eine
   * Person zuordnen, Rahmen verschieben und in der Größe ändern (Maus oder
   * Tastatur), Namen auf dem Foto einblenden. Gespeichert wird je Person als
   * Ausschnitt (`_CROP`) an ihrem Foto-Verweis; der Ausschnitt dient als
   * Porträt.
   */
  import { onDestroy } from "svelte";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import {
    clampCrop,
    lifespanOf,
    nameOf,
    photoSuggestions,
    setCrop,
    sharedPhoto,
    tagPerson,
    untagPerson,
    usePhotoAsPortrait,
    type Crop,
  } from "@stemmly/gedcom-core";
  import Dialog from "./ui/Dialog.svelte";
  import MediaImg from "./MediaImg.svelte";
  import CroppedImg from "./CroppedImg.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import SquarePlus from "@lucide/svelte/icons/square-plus";
  import Star from "@lucide/svelte/icons/star";
  import Trash from "@lucide/svelte/icons/trash";
  import ScanFace from "@lucide/svelte/icons/scan-face";

  let { url, focusXref, onclose }: { url: string; focusXref?: string; onclose: () => void } = $props();

  const t = $derived(i18n.t.photoTagger);
  const photo = $derived(app.model ? sharedPhoto(app.model, url) : undefined);
  const canEdit = $derived(app.canEdit);

  let natural = $state<{ w: number; h: number } | null>(null);
  let stage = $state<{ w: number; h: number }>({ w: 1, h: 1 });
  let svgEl = $state<SVGSVGElement>();
  let showNames = $state(true);
  // svelte-ignore state_referenced_locally -- Startwert: Person, von der aus geöffnet wurde
  let selected = $state<string | null>(focusXref ?? null);
  /** Ausschnitt während Ziehen bzw. Tastatur, noch nicht im Baum. */
  let draft = $state<{ xref: string | null; crop: Crop } | null>(null);
  /** Neuer Rahmen wartet auf die Person. */
  let pending = $state<Crop | null>(null);

  type Drag =
    | { kind: "draw"; x0: number; y0: number }
    | { kind: "move"; xref: string; start: Crop; x0: number; y0: number }
    | { kind: "resize"; xref: string; start: Crop; corner: Corner };
  type Corner = "nw" | "ne" | "sw" | "se";
  let drag: Drag | null = null;

  const W = $derived(natural?.w ?? 1);
  const H = $derived(natural?.h ?? 1);
  /** Bildeinheiten je Bildschirmpixel, waagerecht und senkrecht (für Griffe und Mindestgröße). */
  const unit = $derived(W / Math.max(1, stage.w));
  const unitY = $derived(H / Math.max(1, stage.h));

  const people = $derived(photo?.tags ?? []);
  /** Partner und Kinder der Familien, an denen das Foto hängt. */
  const suggestions = $derived(app.model && photo ? photoSuggestions(app.model, photo) : []);
  const regions = $derived(
    people
      .map((tag) => ({
        xref: tag.person.xref!,
        name: nameOf(tag.person).full,
        crop: draft && draft.xref === tag.person.xref ? draft.crop : tag.crop,
      }))
      .filter((r): r is { xref: string; name: string; crop: Crop } => !!r.crop),
  );

  function toImage(e: PointerEvent): { x: number; y: number } {
    const r = svgEl!.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H };
  }

  function startDraw(e: PointerEvent) {
    if (!canEdit || e.button !== 0) return;
    const p = toImage(e);
    drag = { kind: "draw", x0: p.x, y0: p.y };
    draft = { xref: null, crop: { left: p.x, top: p.y, width: 0, height: 0 } };
    selected = null;
    svgEl!.setPointerCapture(e.pointerId);
  }

  function startMove(e: PointerEvent, xref: string, crop: Crop) {
    selected = xref;
    if (!canEdit || e.button !== 0) return;
    e.stopPropagation();
    const p = toImage(e);
    drag = { kind: "move", xref, start: crop, x0: p.x, y0: p.y };
    svgEl!.setPointerCapture(e.pointerId);
  }

  function startResize(e: PointerEvent, xref: string, crop: Crop, corner: Corner) {
    if (!canEdit || e.button !== 0) return;
    e.stopPropagation();
    drag = { kind: "resize", xref, start: crop, corner };
    svgEl!.setPointerCapture(e.pointerId);
  }

  function onMove(e: PointerEvent) {
    if (!drag) return;
    const p = toImage(e);
    if (drag.kind === "draw") {
      const left = Math.min(drag.x0, p.x);
      const top = Math.min(drag.y0, p.y);
      draft = { xref: null, crop: { left, top, width: Math.abs(p.x - drag.x0), height: Math.abs(p.y - drag.y0) } };
    } else if (drag.kind === "move") {
      const c = { ...drag.start, left: drag.start.left + p.x - drag.x0, top: drag.start.top + p.y - drag.y0 };
      draft = { xref: drag.xref, crop: clampCrop(c, W, H, minSize()) };
    } else {
      const s = drag.start;
      let x1 = s.left;
      let y1 = s.top;
      let x2 = s.left + s.width;
      let y2 = s.top + s.height;
      if (drag.corner.includes("w")) x1 = Math.min(p.x, x2 - minSize());
      else x2 = Math.max(p.x, x1 + minSize());
      if (drag.corner.includes("n")) y1 = Math.min(p.y, y2 - minSize());
      else y2 = Math.max(p.y, y1 + minSize());
      x1 = Math.max(0, x1);
      y1 = Math.max(0, y1);
      x2 = Math.min(W, x2);
      y2 = Math.min(H, y2);
      draft = { xref: drag.xref, crop: { left: x1, top: y1, width: x2 - x1, height: y2 - y1 } };
    }
  }

  function onUp() {
    const d = drag;
    drag = null;
    if (!d || !draft) return;
    if (d.kind === "draw") {
      const c = draft.crop;
      draft = null;
      // ein Klick ohne Ziehen hebt nur die Auswahl auf
      if (c.width >= minSize() && c.height >= minSize()) pending = clampCrop(c, W, H, minSize());
    } else {
      commitCrop(d.xref, draft.crop);
    }
  }

  const minSize = () => Math.max(8, 16 * unit);

  function commitCrop(xref: string, crop: Crop) {
    app.commit((m) => tagPerson(m, url, xref, crop));
    draft = null;
  }

  function assign(xref: string) {
    const crop = pending;
    pending = null;
    if (!crop) return;
    app.commit((m) => tagPerson(m, url, xref, crop));
    selected = xref;
  }

  /** Rahmen in der Bildmitte (für Tastatur und „Markieren“ in der Liste). */
  function defaultCrop(): Crop {
    const size = Math.round(Math.min(W, H) / 4);
    return { left: Math.round((W - size) / 2), top: Math.round((H - size) / 3), width: size, height: size };
  }

  function markPerson(xref: string) {
    if (!natural) return;
    commitCrop(xref, defaultCrop());
    selected = xref;
    focusRegion(xref);
  }

  function clearMark(xref: string) {
    app.commit((m) => {
      const person = m.individual(xref);
      const link = person && sharedPhoto(m, url)?.tags.find((x) => x.person === person)?.link;
      if (link) setCrop(link, undefined);
    });
  }

  function removePerson(xref: string) {
    app.commit((m) => untagPerson(m, url, xref));
    if (selected === xref) selected = null;
  }

  function portrait(xref: string) {
    app.commit((m) => usePhotoAsPortrait(m, url, xref));
  }

  // --- Tastatur: Pfeile verschieben, mit Alt die Größe; Entf entfernt die Markierung ---
  let keyTimer: ReturnType<typeof setTimeout> | undefined;

  function flushKeys() {
    clearTimeout(keyTimer);
    keyTimer = undefined;
    if (draft?.xref) commitCrop(draft.xref, draft.crop);
  }

  function onRegionKey(e: KeyboardEvent, xref: string, crop: Crop) {
    if (!canEdit) return;
    if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      flushKeys();
      clearMark(xref);
      return;
    }
    const dirs: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const dir = dirs[e.key];
    if (!dir) return;
    e.preventDefault();
    const step = Math.max(1, Math.round((Math.min(W, H) / 100) * (e.shiftKey ? 5 : 1)));
    const c = draft?.xref === xref ? draft.crop : crop;
    const next = e.altKey
      ? { ...c, width: c.width + dir[0] * step, height: c.height + dir[1] * step }
      : { ...c, left: c.left + dir[0] * step, top: c.top + dir[1] * step };
    draft = { xref, crop: clampCrop(next, W, H, minSize()) };
    clearTimeout(keyTimer);
    keyTimer = setTimeout(flushKeys, 600);
  }

  function focusRegion(xref: string) {
    queueMicrotask(() => svgEl?.querySelector<SVGGElement>(`[data-xref="${xref}"]`)?.focus());
  }

  function close() {
    flushKeys();
    onclose();
  }

  onDestroy(() => clearTimeout(keyTimer));

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;
  const corners: Corner[] = ["nw", "ne", "sw", "se"];
  const cornerX = (c: Crop, k: Corner) => (k.includes("w") ? c.left : c.left + c.width);
  const cornerY = (c: Crop, k: Corner) => (k.includes("n") ? c.top : c.top + c.height);
</script>

<Dialog title={photo?.title || t.title} subtitle={canEdit ? t.hint : undefined} size="xl" onclose={close}>
  <div class="layout">
    <div class="stage">
     <div class="canvas" bind:clientWidth={stage.w} bind:clientHeight={stage.h}>
      <MediaImg
        src={url}
        alt={photo?.title ?? ""}
        class="photo"
        onload={(e: Event) => {
          const img = e.currentTarget as HTMLImageElement;
          natural = { w: img.naturalWidth, h: img.naturalHeight };
        }}
      />
      {#if natural}
        <svg
          bind:this={svgEl}
          class="overlay"
          class:editable={canEdit}
          viewBox="0 0 {W} {H}"
          preserveAspectRatio="none"
          role="group"
          aria-label={t.markings}
          onpointerdown={startDraw}
          onpointermove={onMove}
          onpointerup={onUp}
          onpointercancel={() => {
            drag = null;
            draft = null;
          }}
        >
          {#each regions as r (r.xref)}
            <g
              class="region"
              class:selected={selected === r.xref}
              data-xref={r.xref}
              role="button"
              tabindex="0"
              aria-label={t.regionLabel(r.name)}
              aria-pressed={selected === r.xref}
              onpointerdown={(e) => startMove(e, r.xref, r.crop)}
              onfocus={() => (selected = r.xref)}
              onkeydown={(e) => onRegionKey(e, r.xref, r.crop)}
              ondblclick={() => app.show(r.xref)}
            >
              <title>{r.name}</title>
              <rect class="frame" x={r.crop.left} y={r.crop.top} width={r.crop.width} height={r.crop.height} vector-effect="non-scaling-stroke" />
              {#if canEdit && selected === r.xref}
                {#each corners as k (k)}
                  <rect
                    class="handle {k}"
                    x={cornerX(r.crop, k) - 6 * unit}
                    y={cornerY(r.crop, k) - 6 * unitY}
                    width={12 * unit}
                    height={12 * unitY}
                    vector-effect="non-scaling-stroke"
                    role="presentation"
                    aria-hidden="true"
                    onpointerdown={(e) => startResize(e, r.xref, r.crop, k)}
                  />
                {/each}
              {/if}
            </g>
          {/each}
          {#if draft && draft.xref === null}
            <rect class="frame draft" x={draft.crop.left} y={draft.crop.top} width={draft.crop.width} height={draft.crop.height} vector-effect="non-scaling-stroke" />
          {/if}
          {#if pending}
            <rect class="frame draft" x={pending.left} y={pending.top} width={pending.width} height={pending.height} vector-effect="non-scaling-stroke" />
          {/if}
        </svg>
        {#if showNames}
          {#each regions as r (r.xref)}
            <span class="name" class:selected={selected === r.xref} style="left:{pct(r.crop.left + r.crop.width / 2, W)};top:{pct(r.crop.top + r.crop.height, H)}" aria-hidden="true">{r.name}</span>
          {/each}
        {/if}
      {/if}
     </div>
    </div>

    <section class="people" aria-label={t.people}>
      <h3>{t.people}</h3>
      {#if people.length === 0}
        <p class="muted small">{t.nobody}</p>
      {/if}
      <ul>
        {#each people as p (p.person.xref)}
          {@const xref = p.person.xref!}
          <li class:selected={selected === xref}>
            <span class="thumb">
              {#if p.crop}
                <CroppedImg src={url} crop={p.crop} class="face" />
              {:else}
                <span class="face empty"><ScanFace size={16} /></span>
              {/if}
            </span>
            <span class="who">
              <button class="link name-btn" onclick={() => (p.crop ? focusRegion(xref) : app.show(xref))}>{nameOf(p.person).full}</button>
              <span class="muted small">
                {lifespanOf(p.person)}
                {#if p.primary}· <Star size={11} fill="currentColor" /> {t.isPortrait}{/if}
                {#if !p.crop}· {t.notMarked}{/if}
              </span>
            </span>
            {#if canEdit}
              <span class="row-actions">
                {#if !p.crop}
                  <button class="ghost icon" title={t.mark} aria-label={t.markPerson(nameOf(p.person).full)} onclick={() => markPerson(xref)} disabled={!natural}>
                    <SquarePlus size={16} />
                  </button>
                {/if}
                {#if !p.primary}
                  <button class="ghost icon" title={t.usePortrait} aria-label={t.usePortraitFor(nameOf(p.person).full)} onclick={() => portrait(xref)}>
                    <Star size={16} />
                  </button>
                {/if}
                <button class="ghost icon" title={t.remove} aria-label={t.removePerson(nameOf(p.person).full)} onclick={() => removePerson(xref)}>
                  <Trash size={16} />
                </button>
              </span>
            {/if}
          </li>
        {/each}
      </ul>
      {#if canEdit && suggestions.length > 0}
        <h3>{t.suggestions}</h3>
        <ul>
          {#each suggestions as s (s.xref)}
            <li>
              <span class="thumb"><span class="face empty"><ScanFace size={16} /></span></span>
              <span class="who">
                <span class="name-text">{nameOf(s).full}</span>
                <span class="muted small">{lifespanOf(s)}</span>
              </span>
              <span class="row-actions">
                <button class="ghost icon" title={t.mark} aria-label={t.markPerson(nameOf(s).full)} onclick={() => markPerson(s.xref!)} disabled={!natural}>
                  <SquarePlus size={16} />
                </button>
              </span>
            </li>
          {/each}
        </ul>
      {/if}
      {#if canEdit}
        <button onclick={() => natural && (pending = defaultCrop())} disabled={!natural}><SquarePlus size={16} />{t.addMarking}</button>
        <p class="muted small keys">{t.keys}</p>
      {/if}
    </section>
  </div>

  {#snippet footer()}
    <label class="toggle">
      <input type="checkbox" bind:checked={showNames} />
      {t.showNames}
    </label>
    <span class="spacer"></span>
    <button class="primary" onclick={close}>{i18n.t.common.close}</button>
  {/snippet}
</Dialog>

{#if pending}
  <PersonPicker title={t.whoIsThis} onpick={assign} oncancel={() => (pending = null)} />
{/if}

<style>
  .layout {
    display: flex;
    gap: 1rem;
    align-items: flex-start;
  }

  .stage {
    flex: 1 1 auto;
    min-width: 0;
    text-align: center;
    user-select: none;
  }

  /* genau so groß wie das Foto, damit Rahmen und Namen darauf passen */
  .canvas {
    position: relative;
    display: inline-block;
    max-width: 100%;
    line-height: 0;
    vertical-align: top;
  }

  /* kleine Fotos (alte Scans, Vorschaubilder) zum Markieren vergrößern */
  .canvas :global(img.photo) {
    display: block;
    max-width: 100%;
    max-height: 68vh;
    min-height: min(26rem, 68vh);
    border-radius: var(--r-md);
  }

  .overlay {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    touch-action: none;
  }

  .overlay.editable {
    cursor: crosshair;
  }

  .region {
    cursor: pointer;
    outline: none;
  }

  .overlay.editable .region {
    cursor: move;
  }

  .frame {
    fill: transparent;
    stroke: #fff;
    stroke-width: 2;
    filter: drop-shadow(0 0 1.5px rgb(0 0 0 / 0.9));
  }

  .region:hover .frame,
  .region.selected .frame {
    stroke: var(--accent);
    stroke-width: 3;
  }

  .region:focus-visible .frame {
    stroke: var(--focus);
    stroke-width: 4;
  }

  .frame.draft {
    stroke: var(--accent);
    stroke-dasharray: 6 4;
  }

  .handle {
    fill: var(--accent);
    stroke: #fff;
    stroke-width: 1.5;
  }

  .handle.nw,
  .handle.se {
    cursor: nwse-resize;
  }

  .handle.ne,
  .handle.sw {
    cursor: nesw-resize;
  }

  /* Namen unter dem Rahmen, als HTML (SVG-Text würde mit dem Bild verzerrt) */
  .name {
    position: absolute;
    transform: translate(-50%, 4px);
    background: rgb(0 0 0 / 0.68);
    color: #fff;
    font-size: var(--fs-xs);
    line-height: 1.3;
    padding: 0.1rem 0.4rem;
    border-radius: var(--r-sm);
    white-space: nowrap;
    pointer-events: none;
  }

  .name.selected {
    background: var(--accent);
    color: var(--on-accent);
  }

  .people {
    flex: 0 0 17rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .people h3 {
    margin: 0.25rem 0 0;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }

  .people ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .people li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem;
    border-radius: var(--r-md);
  }

  .people li.selected {
    background: var(--accent-soft);
  }

  .thumb :global(.face) {
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 50%;
    border: 1px solid var(--border);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
    background: var(--panel-2);
  }

  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    line-height: 1.25;
  }

  .name-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }

  .name-btn {
    text-align: left;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-weight: 600;
  }

  .row-actions {
    display: flex;
    flex-shrink: 0;
  }

  .small {
    font-size: var(--fs-sm);
  }

  .keys {
    margin: 0;
  }

  .toggle {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    cursor: pointer;
  }

  .spacer {
    flex: 1;
  }

  @media (max-width: 900px) {
    .layout {
      flex-direction: column;
    }

    .people {
      flex-basis: auto;
      width: 100%;
    }
  }
</style>
