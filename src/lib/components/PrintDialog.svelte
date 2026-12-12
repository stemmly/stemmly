<script lang="ts">
  /** „Drucken / PDF": Diagramm als Vektor-PDF in A4–A0 oder als A4-Poster. */
  import { app } from "../state.svelte";
  import { message, saveBinaryFile } from "../platform";
  import { PAPER_MM, pdfLayout, svgToPdf, type Orientation, type Paper } from "../pdf-export";
  import { exportableSvg } from "../svg-export";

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
      ? `Stand ${new Date().toLocaleDateString("de-DE")} · ${app.fileName} · erstellt mit Stemmly`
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
      await message(`PDF konnte nicht erstellt werden: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      busy = false;
    }
  }
</script>

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && onclose()}
  onkeydown={(e) => e.key === "Escape" && onclose()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-label="Drucken / PDF">
    <h3>Drucken / PDF</h3>

    <label class="field">
      Titel
      <input type="text" bind:value={title} />
    </label>

    <div class="row">
      <label class="field">
        Papierformat
        <select bind:value={paper}>
          {#each Object.keys(PAPER_MM) as p (p)}
            <option value={p}>{p} ({PAPER_MM[p as Paper][0]} × {PAPER_MM[p as Paper][1]} mm)</option>
          {/each}
        </select>
      </label>
      <label class="field">
        Ausrichtung
        <select bind:value={orientation}>
          <option value="auto">automatisch</option>
          <option value="portrait">Hochformat</option>
          <option value="landscape">Querformat</option>
        </select>
      </label>
    </div>

    <label class="check">
      <input type="checkbox" bind:checked={tileA4} disabled={paper === "A4"} />
      Als Poster auf A4-Seiten aufteilen (mit Schnittmarken zum Zusammenkleben)
    </label>
    <label class="check">
      <input type="checkbox" bind:checked={withFooter} />
      Fußzeile mit Datum und Dateiname
    </label>

    <p class="info">
      {#if tileA4 && paper !== "A4"}
        {pages} A4-Seiten ({layout.cols} × {layout.rows}) ergeben ein {paper}-Poster.
      {:else}
        Ein Blatt {paper}{layout.pageW > layout.pageH ? " quer" : ""}.
      {/if}
      Namen erscheinen etwa {fontPt.toFixed(1)} pt groß{fontPt < 6 ? " — eher klein, größeres Format wählen" : ""}.
    </p>

    <div class="buttons">
      <button onclick={onclose} disabled={busy}>Abbrechen</button>
      <button class="primary" onclick={create} disabled={busy}>{busy ? "Erstelle PDF…" : "PDF speichern"}</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 200;
  }
  .dialog {
    background: var(--panel);
    border-radius: 10px;
    padding: 1.2rem 1.4rem;
    width: 30rem;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  h3 {
    margin: 0;
  }
  .row {
    display: flex;
    gap: 0.75rem;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: 0.85rem;
    color: var(--muted);
    flex: 1;
  }
  .field input,
  .field select {
    font: inherit;
    color: var(--text);
    padding: 0.35rem 0.5rem;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
  }
  .check {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    font-size: 0.9rem;
  }
  .info {
    margin: 0;
    font-size: 0.85rem;
    color: var(--muted);
    background: var(--neutral);
    border-radius: 6px;
    padding: 0.5rem 0.75rem;
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
</style>
