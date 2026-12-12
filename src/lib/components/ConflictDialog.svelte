<script lang="ts">
  /**
   * Speicherkonflikt (Plan 4.3): Datensätze, die man selbst und jemand anderes
   * seit dem Laden verschieden geändert hat. Je Datensatz die eigene oder die
   * fremde Fassung wählen; alles andere wurde bereits automatisch übernommen.
   */
  import { nameOf, type GedcomModel, type MergeSide, type RecordChange, type RecordConflict } from "@stemmly/gedcom-core";
  import type { PendingConflict } from "../state.svelte";

  let { pending }: { pending: PendingConflict } = $props();

  // svelte-ignore state_referenced_locally -- Startwert: eigene Fassung
  let choices = $state<Record<string, MergeSide>>(Object.fromEntries(pending.conflicts.map((c) => [c.key, "mine"])));

  const KIND: Record<string, string> = { INDI: "Person", FAM: "Familie", SOUR: "Quelle", REPO: "Archiv", NOTE: "Notiz", OBJE: "Medium", HEAD: "Dateikopf" };
  const CHANGE: Record<RecordChange, string> = { unchanged: "unverändert", changed: "geändert", added: "neu angelegt", deleted: "gelöscht" };

  function labelIn(m: GedcomModel, c: RecordConflict): string | undefined {
    if (c.tag === "INDI") {
      const p = m.individuals.get(c.key);
      return p ? nameOf(p).full : undefined;
    }
    if (c.tag === "FAM") {
      const f = m.families.get(c.key);
      return f ? m.parentsIn(f).map((p) => nameOf(p).full).join(" & ") || c.key : undefined;
    }
    return undefined;
  }
  const label = (c: RecordConflict) => labelIn(pending.mine, c) ?? labelIn(pending.theirs, c) ?? c.key;

  /** Zeilen, die nur in einer Fassung vorkommen (grobe Übersicht der Unterschiede). */
  function diffLines(a: string | undefined, b: string | undefined): string[] {
    // Änderungsdatum (CHAN mit DATE/TIME) ist kein inhaltlicher Unterschied
    const lines = (t: string | undefined) => {
      const out: string[] = [];
      let inChan = false;
      for (const l of (t ?? "").split(/\r?\n/)) {
        if (/^1 /.test(l)) inChan = l.startsWith("1 CHAN");
        if (!inChan && l) out.push(l);
      }
      return out;
    };
    const other = new Set(lines(b));
    return lines(a).filter((l) => !other.has(l));
  }

  const setAll = (side: MergeSide) => {
    for (const c of pending.conflicts) choices[c.key] = side;
  };
</script>

<div class="backdrop" role="presentation">
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Speicherkonflikt">
    <h2>Gleichzeitig geändert</h2>
    <p class="hint">
      Seit du den Baum geöffnet hast, hat jemand anderes gespeichert.
      {pending.fromTheirs + pending.fromMine > 0
        ? `${pending.fromTheirs} fremde und ${pending.fromMine} eigene Änderung(en) an verschiedenen Datensätzen werden automatisch zusammengeführt.`
        : ""}
      Bei {pending.conflicts.length === 1 ? "einem Datensatz" : `${pending.conflicts.length} Datensätzen`} habt ihr beide etwas
      geändert — bitte wähle jeweils eine Fassung.
    </p>
    <div class="bulk">
      <button onclick={() => setAll("mine")}>Überall meine Fassung</button>
      <button onclick={() => setAll("theirs")}>Überall die fremde Fassung</button>
    </div>
    <ul>
      {#each pending.conflicts as c (c.key)}
        {@const onlyMine = diffLines(c.mineText, c.theirsText)}
        {@const onlyTheirs = diffLines(c.theirsText, c.mineText)}
        <li>
          <div class="what">
            <span class="kind">{KIND[c.tag] ?? c.tag}</span>
            <strong>{label(c)}</strong>
          </div>
          <div class="sides">
            <label class:chosen={choices[c.key] === "mine"}>
              <input type="radio" name={c.key} value="mine" bind:group={choices[c.key]} />
              Meine Fassung <span class="muted">({CHANGE[c.mine]})</span>
              {#if onlyMine.length}<pre>{onlyMine.slice(0, 8).join("\n")}{onlyMine.length > 8 ? "\n…" : ""}</pre>{/if}
            </label>
            <label class:chosen={choices[c.key] === "theirs"}>
              <input type="radio" name={c.key} value="theirs" bind:group={choices[c.key]} />
              Fremde Fassung <span class="muted">({CHANGE[c.theirs]})</span>
              {#if onlyTheirs.length}<pre>{onlyTheirs.slice(0, 8).join("\n")}{onlyTheirs.length > 8 ? "\n…" : ""}</pre>{/if}
            </label>
          </div>
        </li>
      {/each}
    </ul>
    <p class="hint">
      Hängen Änderungen zusammen (z. B. ein neues Kind und seine Familie), wähle für beide dieselbe Seite.
      Fehler in der Verknüpfung zeigt danach „Prüfen → Integrität“.
    </p>
    <div class="buttons">
      <button onclick={() => pending.resolve(null)}>Abbrechen</button>
      <button class="primary" onclick={() => pending.resolve($state.snapshot(choices))}>Zusammenführen und speichern</button>
    </div>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 120;
  }
  .dialog {
    width: 52rem;
    max-width: calc(100vw - 2rem);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1.5rem;
    max-height: calc(100vh - 4rem);
    overflow-y: auto;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.1rem;
  }
  .hint {
    font-size: 0.85rem;
    color: var(--muted);
    margin: 0 0 0.75rem;
  }
  .bulk {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }
  .bulk button {
    font-size: 0.8rem;
  }
  ul {
    list-style: none;
    margin: 0 0 0.75rem;
    padding: 0;
  }
  li {
    border-top: 1px solid var(--neutral);
    padding: 0.5rem 0;
  }
  .kind {
    font-size: 0.75rem;
    color: var(--muted);
    margin-right: 0.4rem;
  }
  .sides {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
    margin-top: 0.35rem;
  }
  .sides label {
    border: 1px solid var(--border);
    border-radius: 8px;
    padding: 0.4rem 0.5rem;
    font-size: 0.88rem;
    cursor: pointer;
  }
  .sides label.chosen {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  pre {
    margin: 0.35rem 0 0;
    font-size: 0.75rem;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .muted {
    color: var(--muted);
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
</style>
