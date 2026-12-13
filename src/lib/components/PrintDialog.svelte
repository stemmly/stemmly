<script lang="ts">
  /** „Drucken / PDF": Diagramm als Vektor-PDF in A4–A0 oder als A4-Poster. */
  import { app } from "../state.svelte";
  import { message, saveBinaryFile } from "../platform";
  import { PAPER_MM, pdfLayout, svgToPdf, type Orientation, type Paper } from "../pdf-export";
  import { exportableSvg } from "../svg-export";
  import { i18n } from "../i18n.svelte";
  import Download from "@lucide/svelte/icons/download";
  import Dialog from "./ui/Dialog.svelte";

  const t = i18n.t.printDialog;
  const tc = i18n.t.dialogsCommon;

  let {
    svg,
    defaultTitle,
    fileName,
    onclose,
  }: {
    svg: SVGSVGElement;
    defaultTitle: string;
    /** Dateiname ohne Endung. */
    fileName: string;
    onclose: () => void;
  } = $props();

  let paper = $state<Paper>("A3");
  let orientation = $state<Orientation>("auto");
  let tileA4 = $state(false);
  // svelte-ignore state_referenced_locally -- Startwert des Formulars
  let title = $state(defaultTitle);
  let withFooter = $state(true);
  let busy = $state(false);

  const size = $derived(exportableSvg(svg));
  const footer = $derived(
    withFooter
      ? t.footer(new Date().toLocaleDateString(i18n.intl), app.fileName)
      : undefined,
  );
  const layout = $derived(
    pdfLayout(size.width, size.height, { paper, orientation, tileA4, title: title || undefined, footer }),
  );
  const pages = $derived(layout.cols * layout.rows);
  /** Schriftgröße der Namen auf dem Papier in pt (13 px im Diagramm; 1 mm = 2,835 pt). */
  const fontPt = $derived(((13 * layout.w) / size.width) * 2.835);

  async function create() {
    busy = true;
    try {
      const bytes = await svgToPdf(svg, { paper, orientation, tileA4, title: title || undefined, footer });
      const suffix = tileA4 && paper !== "A4" ? `-${paper}-poster` : `-${paper}`;
      await saveBinaryFile(`${fileName}${suffix}.pdf`, bytes, "application/pdf", "PDF");
      onclose();
    } catch (e) {
      await message(tc.pdfFailed(e instanceof Error ? e.message : String(e)));
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={t.title} {onclose} size="md">
  <label class="field">
    {t.titleField}
    <input type="text" bind:value={title} />
  </label>

  <div class="row">
    <label class="field">
      {t.paper}
      <select bind:value={paper}>
        {#each Object.keys(PAPER_MM) as p (p)}
          <option value={p}>{p} ({PAPER_MM[p as Paper][0]} × {PAPER_MM[p as Paper][1]} mm)</option>
        {/each}
      </select>
    </label>
    <label class="field">
      {t.orientation}
      <select bind:value={orientation}>
        <option value="auto">{t.auto}</option>
        <option value="portrait">{t.portrait}</option>
        <option value="landscape">{t.landscape}</option>
      </select>
    </label>
  </div>

  <label class="check">
    <input type="checkbox" bind:checked={tileA4} disabled={paper === "A4"} />
    {t.tile}
  </label>
  <label class="check">
    <input type="checkbox" bind:checked={withFooter} />
    {t.withFooter}
  </label>

  <p class="info" class:warn={fontPt < 6}>
    {#if tileA4 && paper !== "A4"}
      {t.posterInfo(pages, layout.cols, layout.rows, paper)}
    {:else}
      {t.sheetInfo(paper, layout.pageW > layout.pageH)}
    {/if}
    {t.nameSize(fontPt.toFixed(1), fontPt < 6)}
  </p>

  {#snippet footer()}
    <button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={create} disabled={busy}>
      <Download size={16} />
      {busy ? tc.creatingPdf : tc.savePdf}
    </button>
  {/snippet}
</Dialog>

<style>
  .row {
    display: flex;
    gap: 0.75rem;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--fs-sm);
    color: var(--muted);
    flex: 1;
    min-width: 0;
  }
  .check {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
  }
  .check input {
    margin-top: 0.2rem;
  }
  .info {
    margin: 0.25rem 0 0;
    font-size: var(--fs-sm);
    color: var(--muted);
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  .info.warn {
    color: var(--warn-text);
    background: var(--warn-soft);
    border-color: var(--warn-border);
  }
</style>
