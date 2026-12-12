<script lang="ts">
  /** GEDCOM-Export zum Weitergeben: lebende Personen schützen, Inhalte reduzieren. */
  import { app } from "../state.svelte";
  import { exportWebsite, GedcomModel, lifespanOf, livingPersons, nameOf, parseGedcom, privatize, subsetGedcom, type PrivacyOptions } from "@stemmly/gedcom-core";
  import { filters } from "../filters.svelte";
  import FilterSelect from "./FilterSelect.svelte";
  import { message, saveTextFile } from "../platform";

  let { onclose }: { onclose: () => void } = $props();

  let living = $state<PrivacyOptions["living"]>("anonymize");
  let removeNotes = $state(false);
  let removeMedia = $state(false);
  let removeSources = $state(false);
  let showList = $state(false);
  let busy = $state(false);
  /** Nur Personen eines Filters exportieren (Teilbaum); null = alle. */
  // svelte-ignore state_referenced_locally -- Vorbelegung mit dem aktiven Filter
  let filterId = $state<string | null>(filters.activeId);
  const subset = $derived(filterId ? filters.apply(filters.byId(filterId) ?? { match: "all", rules: [] }) : null);

  const nowYear = new Date().getFullYear();
  const livingSet = $derived(app.model ? livingPersons(app.model, { nowYear }) : new Set<string>());
  const livingList = $derived(
    [...livingSet]
      .map((x) => app.model!.individual(x)!)
      .sort((a, b) => nameOf(a).full.localeCompare(nameOf(b).full, "de")),
  );

  /** Statische Website: nur Verstorbene; Notizen/Quellen nach den Häkchen oben. */
  async function exportWebsiteFile() {
    if (!app.model) return;
    busy = true;
    try {
      const source = subset ? new GedcomModel(parseGedcom(subsetGedcom(app.model, subset).text)) : app.model;
      const base = (app.fileName || "stammbaum").replace(/\.ged$/i, "");
      const r = exportWebsite(source, { title: `Stammbaum ${base}`, notes: !removeNotes, sources: !removeSources, livingSet });
      await saveTextFile(`${base}.html`, r.html, "text/html");
      onclose();
    } catch (e) {
      await message(`Export fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      busy = false;
    }
  }

  async function exportFile() {
    if (!app.model) return;
    busy = true;
    try {
      // Teilbaum: erst auf die Filter-Personen beschränken, Lebende aber aus dem
      // ganzen Baum bestimmen (dort sind alle Verwandten für die Abschätzung)
      const source = subset ? new GedcomModel(parseGedcom(subsetGedcom(app.model, subset).text)) : app.model;
      const r = privatize(source, { living, removeNotes, removeMedia, removeSources, nowYear, livingSet });
      const base = (app.fileName || "stammbaum").replace(/\.ged$/i, "");
      const suffix = subset ? "-teilbaum" : living === "keep" && !removeNotes && !removeMedia && !removeSources ? "-kopie" : "-weitergabe";
      await saveTextFile(`${base}${suffix}.ged`, r.text, "text/plain");
      onclose();
    } catch (e) {
      await message(`Export fehlgeschlagen: ${e instanceof Error ? e.message : String(e)}`);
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
  <div class="dialog" role="dialog" aria-label="GEDCOM exportieren">
    <h3>GEDCOM exportieren</h3>
    <p class="muted">
      Erstellt eine Kopie zum Weitergeben (z. B. an Verwandte oder andere Programme). Die geöffnete
      Datei bleibt unverändert.
    </p>

    <fieldset>
      <legend>Personen</legend>
      <FilterSelect bind:value={filterId} allLabel="Alle Personen" />
      {#if subset}
        <p class="muted small">
          Teilbaum mit {subset.size} von {app.model?.individuals.size ?? 0} Personen; Familien, Quellen und Notizen
          ohne Bezug zu diesen Personen entfallen.
        </p>
      {/if}
    </fieldset>

    <fieldset>
      <legend>
        Lebende Personen
        <button class="link" onclick={() => (showList = !showList)}>
          {livingSet.size} erkannt {showList ? "▲" : "▼"}
        </button>
      </legend>
      {#if showList}
        <ul class="living">
          {#each livingList as p (p.xref)}
            <li>{nameOf(p).full} <span class="muted">{lifespanOf(p)}</span></li>
          {/each}
        </ul>
      {/if}
      <p class="muted small">
        Als lebend gilt, wer keinen Tod/kein Begräbnis hat und nach {nowYear - 100} geboren ist bzw.
        sein könnte (abgeschätzt über Eltern, Kinder, Partner und Heirat).
      </p>
      <label><input type="radio" bind:group={living} value="anonymize" /> anonymisieren — Name „Lebende Person“ + Nachname, keine Daten, Beziehungen bleiben (empfohlen)</label>
      <label><input type="radio" bind:group={living} value="remove" /> ganz entfernen</label>
      <label><input type="radio" bind:group={living} value="keep" /> unverändert lassen</label>
    </fieldset>

    <fieldset>
      <legend>Außerdem entfernen</legend>
      <label><input type="checkbox" bind:checked={removeNotes} /> Notizen</label>
      <label><input type="checkbox" bind:checked={removeMedia} /> Foto-Verweise</label>
      <label><input type="checkbox" bind:checked={removeSources} /> Quellen</label>
    </fieldset>

    <div class="buttons">
      <button
        onclick={exportWebsiteFile}
        disabled={busy}
        title="Eine HTML-Datei mit Namensindex und Suche zum Weitergeben oder Hochladen — immer ohne lebende Personen"
      >
        Als Website (HTML)…
      </button>
      <span class="spacer"></span>
      <button onclick={onclose} disabled={busy}>Abbrechen</button>
      <button class="primary" onclick={exportFile} disabled={busy}>Exportieren…</button>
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
    width: 34rem;
    max-height: 90vh;
    overflow-y: auto;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  h3 {
    margin: 0;
  }
  p {
    margin: 0;
  }
  fieldset {
    border: 1px solid var(--border);
    border-radius: 8px;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: 0.6rem 0.8rem;
  }
  legend {
    font-weight: 600;
    padding: 0 0.3rem;
  }
  label {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
    font-size: 0.92rem;
  }
  .living {
    max-height: 10rem;
    overflow-y: auto;
    margin: 0;
    padding-left: 1.1rem;
    font-size: 0.85rem;
  }
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: 0.82rem;
  }
  .link {
    border: none;
    background: none;
    padding: 0 0.3rem;
    color: var(--accent);
    font-weight: 400;
    font-size: 0.85rem;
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
  .spacer {
    flex: 1;
  }
</style>
