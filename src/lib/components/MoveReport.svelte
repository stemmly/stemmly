<script lang="ts">
  /**
   * Umzugsbericht der Umzugshilfe: was in der heruntergeladenen Datei steckt
   * und was beim Umzug damit geschieht — in einfacher Sprache.
   */
  import CalendarX from "@lucide/svelte/icons/calendar-x";
  import FileCheck from "@lucide/svelte/icons/file-check";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Globe from "@lucide/svelte/icons/globe";
  import ImageDown from "@lucide/svelte/icons/image-down";
  import ImageOff from "@lucide/svelte/icons/image-off";
  import Languages from "@lucide/svelte/icons/languages";
  import LockKeyhole from "@lucide/svelte/icons/lock-keyhole";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import Unplug from "@lucide/svelte/icons/unplug";
  import { i18n } from "../i18n.svelte";
  import type { MoveAnalysis, MoveOrigin } from "../migration";

  let { analysis, chosen }: { analysis: MoveAnalysis; chosen: MoveOrigin | null } = $props();
  const t = $derived(i18n.t.moveWizard);
  const uid = $props.id();

  const a = $derived(analysis);
  const detected = $derived(a.origin);

  /** Herkunft laut Datei: bekannter Anbieter, sonst der Programmname aus dem Dateikopf. */
  const originLine = $derived(
    detected !== "other" ? t.reportOrigin(t.origins[detected]) : a.sourceSystem ? t.reportCreatedWith(a.sourceSystem) : null,
  );
  /** Dezenter Hinweis, wenn die Datei nicht zur Wahl im ersten Schritt passt. */
  const originHint = $derived(
    !chosen || chosen === "other" || chosen === detected
      ? null
      : detected !== "other"
        ? t.originMismatch(t.origins[detected], t.origins[chosen])
        : t.originNotRecognized(t.origins[chosen]),
  );
  const fromAncestry = $derived(detected === "ancestry" || (detected === "other" && chosen === "ancestry"));
  const noPhotos = $derived(a.mediaWithoutFile > 0 && a.remotePhotos + a.localPhotos === 0);
  const vendorExample = $derived.by(() => {
    const tag = a.vendorTags[0]?.[0];
    if (!tag) return "";
    return detected !== "other" ? t.vendorExampleFrom(t.origins[detected], tag) : t.vendorExample(tag);
  });
</script>

<section class="report" data-report aria-labelledby="{uid}-title">
  <header>
    <span class="badge"><FileCheck size={20} strokeWidth={1.75} /></span>
    <div class="head-text">
      <h4 id="{uid}-title">{t.reportTitle}</h4>
      <p class="file" title={a.fileName}>{a.fileName}</p>
    </div>
  </header>

  <p class="counts" data-report-counts>{t.reportCounts(a.individuals, a.families, a.sources)}</p>

  <ul>
    {#if a.individuals === 0}
      <li class="warn" data-report-line="empty"><Unplug size={16} /><span>{t.reportEmpty}</span></li>
    {/if}
    {#if originLine}
      <li data-report-line="origin">
        <Globe size={16} />
        <span>
          {originLine}
          {#if originHint}<span class="hint" data-report-line="origin-hint">{originHint}</span>{/if}
        </span>
      </li>
    {:else if originHint}
      <li data-report-line="origin"><Globe size={16} /><span class="hint" data-report-line="origin-hint">{originHint}</span></li>
    {/if}
    {#if a.fromGrampsXml}
      <li data-report-line="converted"><Languages size={16} /><span>{t.convertedGramps}</span></li>
    {:else if a.convertedFrom?.startsWith("GEDCOM 7")}
      <li data-report-line="converted"><Languages size={16} /><span>{t.convertedGedcom7(a.convertedFrom)}</span></li>
    {:else if a.convertedFrom === "UTF-8"}
      <li data-report-line="converted"><Languages size={16} /><span>{t.repaired}</span></li>
    {:else if a.convertedFrom}
      <li data-report-line="converted"><Languages size={16} /><span>{t.converted(a.convertedFrom)}</span></li>
    {/if}
    {#if a.remotePhotos > 0}
      <li data-report-line="remote-photos"><ImageDown size={16} /><span>{t.remotePhotos(a.remotePhotos)}</span></li>
    {/if}
    {#if noPhotos}
      <li data-report-line="no-photos">
        <ImageOff size={16} />
        <span>
          {t.noPhotos(a.mediaWithoutFile)}
          {#if fromAncestry}<span class="hint">{t.noPhotosAncestry}</span>{/if}
        </span>
      </li>
    {:else if a.mediaWithoutFile > 0}
      <li data-report-line="no-file"><ImageOff size={16} /><span>{t.entriesWithoutFile(a.mediaWithoutFile)}</span></li>
    {/if}
    {#if a.localPhotos > 0}
      <li data-report-line="local-photos"><FolderOpen size={16} /><span>{t.localPhotos(a.localPhotos)}</span></li>
    {/if}
    {#if a.invalidDates > 0}
      <li data-report-line="invalid-dates"><CalendarX size={16} /><span>{t.invalidDates(a.invalidDates)}</span></li>
    {/if}
    {#if a.linkProblems > 0}
      <li data-report-line="link-problems"><Unplug size={16} /><span>{t.linkProblems(a.linkProblems)}</span></li>
    {/if}
    {#if a.living > 0}
      <li data-report-line="living"><LockKeyhole size={16} /><span>{t.living(a.living)}</span></li>
    {/if}
    {#if !a.fromGrampsXml}
      <li data-report-line="vendor"><ShieldCheck size={16} /><span>{t.vendorKept(vendorExample)}</span></li>
    {/if}
  </ul>
</section>

<style>
  .report {
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    background: var(--panel-2);
    padding: 1rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  header {
    display: flex;
    align-items: center;
    gap: 0.75rem;
  }
  .badge {
    display: inline-flex;
    padding: 0.5rem;
    border-radius: var(--r-md);
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  .head-text {
    min-width: 0;
  }
  h4 {
    margin: 0;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  p {
    margin: 0;
  }
  .file {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .counts {
    font-size: var(--fs-xl);
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  li {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    line-height: 1.45;
  }
  li :global(svg) {
    flex: none;
    margin-top: 0.15rem;
    color: var(--muted);
  }
  li.warn,
  li.warn :global(svg) {
    color: var(--warn-text);
  }
  .hint {
    display: block;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
</style>
