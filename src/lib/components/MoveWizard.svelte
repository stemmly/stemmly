<script lang="ts">
  /**
   * Umzugshilfe: führt Schritt für Schritt von MyHeritage, Ancestry, Gramps
   * oder einem anderen Programm zu Stemmly — Stammbaum dort herunterladen,
   * Datei prüfen (Umzugsbericht), als eigene Datei ablegen, Fotos sichern.
   * Die heruntergeladene Datei wird nur gelesen; gearbeitet wird mit einer Kopie.
   */
  import { tick } from "svelte";
  import Check from "@lucide/svelte/icons/check";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import CircleCheck from "@lucide/svelte/icons/circle-check";
  import ClipboardCheck from "@lucide/svelte/icons/clipboard-check";
  import Cloud from "@lucide/svelte/icons/cloud";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import FileCheck from "@lucide/svelte/icons/file-check";
  import FileText from "@lucide/svelte/icons/file-text";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import ImagePlus from "@lucide/svelte/icons/image-plus";
  import Images from "@lucide/svelte/icons/images";
  import Info from "@lucide/svelte/icons/info";
  import Laptop from "@lucide/svelte/icons/laptop";
  import MapPin from "@lucide/svelte/icons/map-pin";
  import Network from "@lucide/svelte/icons/network";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import Save from "@lucide/svelte/icons/save";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { desktop, errorText, isCmdError, type LocalFile } from "../platform/desktop";
  import { openLocalPath, remoteFileNodes, rescueRemoteMedia } from "../local-file";
  import { ANCESTRY_EXPORT_HELP_URL, MYHERITAGE_EXPORT_HELP_URL, openExternal } from "../links";
  import { analyzeMove, MOVE_ORIGINS, NotGedcomError, samePath, type MoveAnalysis, type MoveOrigin } from "../migration";
  import Dialog from "./ui/Dialog.svelte";
  import MoveReport from "./MoveReport.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.moveWizard);

  type StepId = "origin" | "download" | "file" | "save" | "photos" | "done";

  const ORIGIN_ICONS = { myheritage: Cloud, ancestry: Cloud, gramps: Laptop, other: FileText } as const;
  const GUIDE_URLS: Partial<Record<MoveOrigin, string>> = {
    myheritage: MYHERITAGE_EXPORT_HELP_URL,
    ancestry: ANCESTRY_EXPORT_HELP_URL,
  };

  let origin = $state<MoveOrigin | null>(null);
  let stepId = $state<StepId>("origin");
  /** Die heruntergeladene Datei (nur gelesen) und ihre Auswertung. */
  let file = $state.raw<LocalFile | null>(null);
  let analysis = $state.raw<MoveAnalysis | null>(null);
  let reading = $state(false);
  let error = $state<string | null>(null);
  let busy = $state(false);
  /** Der Stammbaum liegt als neue Datei vor und ist geöffnet — ab hier gibt es kein Zurück. */
  let created = $state(false);
  let savedName = $state("");
  /** Fotos sichern: Ablauf, Fortschritt und Ergebnis. */
  let phase = $state<"idle" | "running" | "done">("idle");
  let progress = $state({ done: 0, total: 0 });
  let rescued = $state(0);
  let failed = $state<string[]>([]);
  let saveError = $state<string | null>(null);
  let heading = $state<HTMLHeadingElement>();

  /** Den Foto-Schritt gibt es nur, wenn Fotos im Internet liegen (vor dem Lesen: bei MyHeritage zu erwarten). */
  const hasPhotoStep = $derived(analysis ? analysis.remotePhotos > 0 : origin === "myheritage");
  const steps = $derived<StepId[]>(["origin", "download", "file", "save", ...(hasPhotoStep ? (["photos"] as const) : []), "done"]);
  const index = $derived(steps.indexOf(stepId));
  const titles = $derived<Record<StepId, string>>({
    origin: t.originTitle,
    download: t.downloadTitle,
    file: t.fileTitle,
    save: t.saveTitle,
    photos: t.photosTitle,
    done: t.doneTitle,
  });
  const canNext = $derived(stepId === "origin" ? origin !== null : stepId === "file" ? analysis !== null : true);
  /** Herkunft für die Hinweise am Ende: was die Datei verrät, sonst die Wahl im ersten Schritt. */
  const effectiveOrigin = $derived(analysis && analysis.origin !== "other" ? analysis.origin : origin);
  /** Fotos, die im geöffneten Stammbaum noch als Internetadresse stehen. */
  const remaining = $derived(created && app.model ? new Set(remoteFileNodes(app.model.file.records).map((n) => n.value)).size : 0);

  /** Wechselt den Schritt und setzt den Fokus auf dessen Überschrift (Tastatur, Screenreader). */
  async function go(id: StepId) {
    error = null;
    stepId = id;
    await tick();
    heading?.focus();
  }
  const next = () => go(steps[index + 1]);
  const back = () => go(steps[index - 1]);

  async function openGuide() {
    const url = origin ? GUIDE_URLS[origin] : undefined;
    if (!url) return;
    error = (await openExternal(url)) ? null : t.openGuideFailed(url);
  }

  /** Schritt 3: Datei wählen, lesen (ohne sie zu öffnen) und auswerten. */
  async function pickFile() {
    error = null;
    busy = true;
    try {
      const path = await desktop.pickGedcom();
      if (!path) return;
      reading = true;
      file = null;
      analysis = null;
      const read = await desktop.openGedcom(path);
      analysis = analyzeMove(read);
      file = read;
    } catch (e) {
      file = null;
      analysis = null;
      // Meldungen der Desktop-Schicht sagen schon selbst, dass die Datei nicht gelesen werden konnte
      error = e instanceof NotGedcomError ? t.notGedcom : isCmdError(e) ? errorText(e) : t.readFailed(errorText(e));
    } finally {
      reading = false;
      busy = false;
    }
  }

  /** Schritt 4: Kopie als neue Datei ablegen und öffnen. */
  async function save() {
    if (!file || !analysis) return;
    error = null;
    busy = true;
    try {
      const path = await desktop.pickNewGedcom(analysis.suggestedName);
      if (!path) return;
      if (samePath(path, file.path)) {
        error = t.saveSamePath;
        return;
      }
      await desktop.saveGedcom(path, file.text, null, false);
      const openFailed = await openLocalPath(path);
      if (openFailed) {
        error = t.saveFailed(openFailed);
        return;
      }
      if (!app.localPath || !samePath(app.localPath, path)) return;
      // Der Umzugsbericht hat schon gezeigt, was der Importbericht der Kopfzeile wiederholen würde.
      app.importReport = null;
      app.view = "tree";
      savedName = app.fileName;
      created = true;
      await go(hasPhotoStep ? "photos" : "done");
    } catch (e) {
      error = t.saveFailed(errorText(e));
    } finally {
      busy = false;
    }
  }

  /** Schritt 5: Fotos herunterladen, Verweise umstellen und gleich speichern. */
  async function rescuePhotos() {
    error = null;
    saveError = null;
    busy = true;
    phase = "running";
    progress = { done: 0, total: remaining };
    try {
      const result = await rescueRemoteMedia((done, total) => (progress = { done, total }));
      rescued += result.ok;
      failed = result.failed;
      if (app.dirty) saveError = await app.save();
      phase = "done";
    } catch (e) {
      error = t.photosError(errorText(e));
      phase = "idle";
    } finally {
      busy = false;
    }
  }

  /** Schritt 6: Dialog schließen und zum gewählten nächsten Schritt führen. */
  function finish(target: "tree" | "check" | "places") {
    if (target === "tree") {
      app.view = "tree";
    } else if (target === "check") {
      app.view = "research";
      app.researchTab = "integrity";
    } else {
      app.view = "map";
      // „Orte bereinigen“ ist der zweite Reiter der Kartenansicht; dessen Auswahl
      // liegt in der Ansicht selbst, deshalb wird der Reiter hier angeklickt.
      void tick().then(() => document.querySelector<HTMLElement>('main [role="tablist"] [role="tab"]:nth-of-type(2)')?.click());
    }
    onclose();
  }
</script>

{#snippet foot()}
  {#if index > 0 && !created}<button onclick={back} disabled={busy}>{t.back}</button>{/if}
  <span class="spacer"></span>
  {#if !created}<button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>{/if}
  {#if stepId === "save"}
    <button class="primary" onclick={save} disabled={busy} data-action="move-save">{t.saveAction}</button>
  {:else if stepId === "photos"}
    {#if phase === "done"}
      {#if failed.length > 0}
        <button onclick={rescuePhotos} data-action="move-retry"><RefreshCw size={16} /> {t.photosRetry}</button>
      {/if}
      <button class="primary" onclick={() => go("done")} data-action="move-next">{t.next}</button>
    {:else}
      <button onclick={() => go("done")} disabled={busy} data-action="move-later">{t.photosLater}</button>
      <button class="primary" onclick={rescuePhotos} disabled={busy} data-action="move-rescue">{t.photosStart}</button>
    {/if}
  {:else if stepId === "done"}
    <button class="primary" onclick={() => finish("tree")} data-next="tree"><Network size={16} /> {t.nextTree}</button>
  {:else}
    <button class:primary={stepId !== "file" || analysis !== null} onclick={next} disabled={!canNext || busy} data-action="move-next">
      {t.next}
    </button>
  {/if}
{/snippet}

<Dialog title={t.title} subtitle={t.stepOf(index + 1, steps.length)} {onclose} size="lg" dismissable={false} footer={foot}>
  <ol class="steps" aria-hidden="true">
    {#each steps as s, i (s)}
      <li class:done={i < index} class:current={i === index}>
        <span class="dot">{#if i < index}<Check size={13} />{:else}{i + 1}{/if}</span>
        {t.steps[s]}
      </li>
    {/each}
  </ol>

  <div class="step" data-step={stepId}>
    <h3 tabindex="-1" bind:this={heading}>
      {#if stepId === "done"}<span class="done-icon"><CircleCheck size={22} /></span>{/if}
      {titles[stepId]}
    </h3>

    {#if stepId === "origin"}
      <p class="lead">{t.originText}</p>
      <div class="origins" role="group" aria-label={t.originGroup}>
        {#each MOVE_ORIGINS as o (o)}
          {@const Icon = ORIGIN_ICONS[o]}
          <button class="origin" class:selected={origin === o} aria-pressed={origin === o} onclick={() => (origin = o)} data-origin={o}>
            <span class="icon"><Icon size={24} strokeWidth={1.75} /></span>
            <span class="name">{t.origins[o]}</span>
            <span class="sub">{t.originHints[o]}</span>
            {#if origin === o}<span class="mark"><Check size={14} /></span>{/if}
          </button>
        {/each}
      </div>
      <p class="assure"><ShieldCheck size={18} /> <span>{t.originSafe}</span></p>
    {:else if stepId === "download" && origin}
      <p class="lead">{t.downloadText[origin]}</p>
      <ol class="guide" data-guide={origin}>
        {#each t.guide[origin] as line, i (i)}
          <li>{line}</li>
        {/each}
      </ol>
      {#if origin === "ancestry"}<p class="aside">{t.ancestryOwner}</p>{/if}
      {#if origin === "myheritage"}
        <p class="note warn" data-note><Info size={18} /> <span><strong>{t.noteLabel}</strong> {t.myheritageNote}</span></p>
      {:else if origin === "ancestry"}
        <p class="note warn" data-note><Info size={18} /> <span><strong>{t.noteLabel}</strong> {t.ancestryNote}</span></p>
      {:else if origin === "gramps"}
        <p class="note" data-note><Info size={18} /> <span>{t.grampsNote}</span></p>
      {/if}
      {#if origin !== "other"}
        <div class="guide-foot">
          {#if GUIDE_URLS[origin]}
            <button onclick={openGuide} data-action="move-guide"><ExternalLink size={16} /> {t.openGuide}</button>
          {/if}
          <span class="as-of">{t.asOf}</span>
        </div>
      {/if}
    {:else if stepId === "file"}
      <p class="lead">{t.fileText}</p>
      <div class="pick">
        <button class:primary={analysis === null} onclick={pickFile} disabled={busy} data-action="move-pick">
          <FolderOpen size={16} />
          {analysis ? t.pickOther : t.pick}
        </button>
        {#if reading}<span class="muted" role="status">{t.reading}</span>{/if}
      </div>
      {#if analysis}<MoveReport {analysis} chosen={origin} />{/if}
    {:else if stepId === "save" && analysis}
      <p class="lead">{t.saveText}</p>
      <ul class="facts">
        <li><Images size={18} /> <span>{t.saveFacts.media}</span></li>
        <li><Save size={18} /> <span>{t.saveFacts.backup}</span></li>
        <li><FileCheck size={18} /> <span>{t.saveFacts.original(analysis.fileName)}</span></li>
      </ul>
    {:else if stepId === "photos" && analysis}
      {#if phase !== "done"}<p class="lead">{t.photosText(phase === "idle" ? analysis.remotePhotos : progress.total)}</p>{/if}
      {#if phase === "idle"}
        <p class="aside">{t.photosLaterHint}</p>
      {:else}
        <div class="progress">
          <div
            class="bar"
            role="progressbar"
            aria-label={t.photosProgressLabel}
            aria-valuemin="0"
            aria-valuemax={progress.total}
            aria-valuenow={progress.done}
            aria-valuetext={t.photosProgress(progress.done, progress.total)}
          >
            <span style:width="{progress.total ? (progress.done / progress.total) * 100 : 0}%"></span>
          </div>
          <span class="count" data-progress>{t.photosProgress(progress.done, progress.total)}</span>
        </div>
        {#if phase === "running"}<p class="aside" role="status">{t.photosRunning}</p>{/if}
      {/if}
      {#if phase === "done"}
        {#if rescued > 0}
          <p class="result" role="status" data-rescued={rescued}>
            <CircleCheck size={18} />
            <span><strong>{t.photosDone(rescued)}</strong>{#if !saveError}. {t.photosSaved}{/if}</span>
          </p>
        {/if}
        {#if saveError}<p class="error" role="alert">{t.photosSaveFailed(saveError)}</p>{/if}
        {#if failed.length > 0}
          <div class="failed" data-failed={failed.length}>
            <p><strong>{t.photosFailed(failed.length)}</strong></p>
            <ul>
              {#each failed as f, i (i)}<li>{f}</li>{/each}
            </ul>
            <p>{t.photosFailedHint}</p>
          </div>
        {/if}
      {/if}
    {:else if stepId === "done" && analysis}
      <div class="summary" data-done>
        <p class="lead strong">{t.doneText(app.model?.individuals.size ?? analysis.individuals, savedName)}</p>
        {#if rescued > 0}<p>{t.donePhotos(rescued)}</p>{/if}
        {#if remaining > 0}
          <p class="note warn" data-note="photos-open"><Info size={18} /> <span>{t.donePhotosOpen(remaining)}</span></p>
        {/if}
        {#if effectiveOrigin === "ancestry"}
          <p class="note" data-note="ancestry-photos"><ImagePlus size={18} /> <span>{t.doneAncestryPhotos}</span></p>
        {/if}
      </div>
      <h4>{t.nextTitle}</h4>
      <div class="next">
        <button onclick={() => finish("check")} data-next="check">
          <span class="icon"><ClipboardCheck size={20} strokeWidth={1.75} /></span>
          <span class="next-text"><span class="name">{t.nextCheck}</span><span class="sub">{t.nextCheckText}</span></span>
          <ChevronRight size={18} />
        </button>
        <button onclick={() => finish("places")} data-next="places">
          <span class="icon"><MapPin size={20} strokeWidth={1.75} /></span>
          <span class="next-text"><span class="name">{t.nextPlaces}</span><span class="sub">{t.nextPlacesText}</span></span>
          <ChevronRight size={18} />
        </button>
      </div>
    {/if}

    {#if error}<p class="error" role="alert">{error}</p>{/if}
  </div>
</Dialog>

<style>
  .steps {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.25rem;
    margin: 0;
    padding: 0 0 0.75rem;
    border-bottom: 1px solid var(--border);
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .steps li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .dot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.4rem;
    height: 1.4rem;
    border-radius: 50%;
    border: 1px solid var(--border-strong);
    font-size: var(--fs-xs);
    font-weight: 600;
  }
  .steps .current {
    color: var(--text);
    font-weight: 600;
  }
  .steps .current .dot,
  .steps .done .dot {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--on-accent);
  }
  .step {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-height: 19rem;
  }
  h3 {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin: 0.35rem 0 0;
    font-size: var(--fs-xl);
  }
  /* Die Überschrift bekommt den Fokus nur per Programm (Schrittwechsel), sie ist kein Bedienelement. */
  h3:focus-visible {
    box-shadow: none;
  }
  .done-icon {
    display: inline-flex;
    color: var(--accent-text);
  }
  h4 {
    margin: 0.5rem 0 0;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  p {
    margin: 0;
    line-height: 1.45;
  }
  .lead {
    color: var(--muted);
  }
  .lead.strong {
    color: var(--text);
    font-size: var(--fs-lg);
  }
  .aside {
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  /* Schritt 1: Herkunft */
  .origins {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.75rem;
  }
  .origin {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    gap: 0.25rem;
    padding: 1rem;
    border-radius: var(--r-lg);
  }
  .origin:hover:not(:disabled) {
    background: var(--panel);
    border-color: var(--accent-text);
  }
  .origin.selected,
  .origin.selected:hover:not(:disabled) {
    background: var(--accent-soft);
    border-color: var(--accent-text);
  }
  .icon {
    display: inline-flex;
    padding: 0.5rem;
    border-radius: var(--r-md);
    background: var(--hover);
    color: var(--muted);
  }
  .origin .icon {
    margin-bottom: 0.25rem;
  }
  .origin.selected .icon {
    background: var(--panel);
    color: var(--accent-text);
  }
  .name {
    font-weight: 600;
    font-size: var(--fs-lg);
  }
  .sub {
    color: var(--muted);
    font-size: var(--fs-sm);
    line-height: 1.4;
  }
  .mark {
    position: absolute;
    top: 0.75rem;
    right: 0.75rem;
    display: inline-flex;
    padding: 0.2rem;
    border-radius: 50%;
    background: var(--accent);
    color: var(--on-accent);
  }
  .assure {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    margin-top: 0.25rem;
    color: var(--muted);
  }
  .assure :global(svg) {
    flex: none;
    color: var(--accent-text);
  }

  /* Schritt 2: Anleitung */
  .guide {
    list-style: none;
    counter-reset: guide;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .guide li {
    counter-increment: guide;
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    line-height: 1.5;
  }
  .guide li::before {
    content: counter(guide);
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.5rem;
    height: 1.5rem;
    border-radius: 50%;
    background: var(--accent-soft);
    color: var(--accent-text);
    font-size: var(--fs-sm);
    font-weight: 600;
  }
  .note {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    padding: 0.75rem;
    border: 1px solid var(--info-border);
    border-radius: var(--r-md);
    background: var(--info-soft);
  }
  .note :global(svg) {
    flex: none;
    margin-top: 0.1rem;
    color: var(--info-text);
  }
  .note.warn {
    border-color: var(--warn-border);
    background: var(--warn-soft);
  }
  .note.warn :global(svg),
  .note.warn strong {
    color: var(--warn-text);
  }
  .guide-foot {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    margin-top: 0.25rem;
  }
  .as-of {
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  /* Schritt 3: Datei */
  .pick {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.75rem;
  }

  /* Schritt 4: Speicherort */
  .facts {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .facts li {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    line-height: 1.45;
  }
  .facts :global(svg) {
    flex: none;
    margin-top: 0.1rem;
    color: var(--accent-text);
  }

  /* Schritt 5: Fotos */
  .progress {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .bar {
    flex: 1;
    height: 0.5rem;
    border-radius: 0.25rem;
    background: var(--hover);
    border: 1px solid var(--border);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent-text);
    transition: width 0.2s ease;
  }
  .count {
    font-variant-numeric: tabular-nums;
    font-weight: 600;
    white-space: nowrap;
  }
  .result {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }
  .result :global(svg) {
    flex: none;
    margin-top: 0.1rem;
    color: var(--accent-text);
  }
  .failed {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem;
    border: 1px solid var(--warn-border);
    border-radius: var(--r-md);
    background: var(--warn-soft);
  }
  .failed ul {
    margin: 0;
    padding-left: 1.25rem;
    max-height: 8rem;
    overflow-y: auto;
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }

  /* Schritt 6: Geschafft */
  .summary {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .next {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .next button {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    width: 100%;
    padding: 0.75rem;
    text-align: left;
    border-radius: var(--r-lg);
  }
  .next button:hover:not(:disabled) {
    background: var(--panel);
    border-color: var(--accent-text);
  }
  .next-text {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .next .name {
    font-size: var(--fs-md);
  }
  .next button > :global(svg) {
    color: var(--muted);
  }

  .error {
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  @media (max-width: 760px) {
    .origins {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
