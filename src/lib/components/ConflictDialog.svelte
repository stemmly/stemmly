<script lang="ts">
  /**
   * Speicherkonflikt (Plan 4.3): Datensätze, die man selbst und jemand anderes
   * seit dem Laden verschieden geändert hat. Je Datensatz die eigene oder die
   * fremde Fassung wählen; alles andere wurde bereits automatisch übernommen.
   */
  import { nameOf, type GedcomModel, type MergeSide, type RecordChange, type RecordConflict } from "@stemmly/gedcom-core";
  import type { PendingConflict } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import GitMerge from "@lucide/svelte/icons/git-merge";
  import Dialog from "./ui/Dialog.svelte";

  let { pending }: { pending: PendingConflict } = $props();

  // svelte-ignore state_referenced_locally -- Startwert: eigene Fassung
  let choices = $state<Record<string, MergeSide>>(Object.fromEntries(pending.conflicts.map((c) => [c.key, "mine"])));

  // Der Dialog liegt außerhalb des Sprach-Neuaufbaus in App.svelte → reaktiv lesen
  const tx = $derived(i18n.t.conflictDialog);
  const KIND: Record<string, string> = $derived(tx.kinds);
  const CHANGE: Record<RecordChange, string> = $derived(tx.changes);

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

<!-- Nur „Abbrechen“ bzw. der Schließen-Knopf beenden den Dialog (kein Escape, kein Klick daneben). -->
<Dialog title={tx.title} onclose={() => pending.resolve(null)} size="lg" dismissable={false}>
  <p class="intro">
    {tx.intro}
    {pending.fromTheirs + pending.fromMine > 0 ? tx.autoMerged(pending.fromTheirs, pending.fromMine) : ""}
    {tx.choose(pending.conflicts.length)}
  </p>
  <div class="bulk">
    <button onclick={() => setAll("mine")}>{tx.allMine}</button>
    <button onclick={() => setAll("theirs")}>{tx.allTheirs}</button>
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
            {tx.mine} <span class="muted">({CHANGE[c.mine]})</span>
            {#if onlyMine.length}<pre>{onlyMine.slice(0, 8).join("\n")}{onlyMine.length > 8 ? "\n…" : ""}</pre>{/if}
          </label>
          <label class:chosen={choices[c.key] === "theirs"}>
            <input type="radio" name={c.key} value="theirs" bind:group={choices[c.key]} />
            {tx.theirs} <span class="muted">({CHANGE[c.theirs]})</span>
            {#if onlyTheirs.length}<pre>{onlyTheirs.slice(0, 8).join("\n")}{onlyTheirs.length > 8 ? "\n…" : ""}</pre>{/if}
          </label>
        </div>
      </li>
    {/each}
  </ul>
  <p class="hint">{tx.hint}</p>

  {#snippet footer()}
    <button onclick={() => pending.resolve(null)}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={() => pending.resolve($state.snapshot(choices))}>
      <GitMerge size={16} />
      {tx.mergeAndSave}
    </button>
  {/snippet}
</Dialog>

<style>
  p {
    margin: 0;
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .bulk {
    display: flex;
    gap: 0.5rem;
  }
  .bulk button {
    font-size: var(--fs-sm);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    border-top: 1px solid var(--border);
    padding: 0.75rem 0;
  }
  .kind {
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    margin-right: 0.5rem;
  }
  .sides {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.5rem;
    margin-top: 0.5rem;
  }
  .sides label {
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
    cursor: pointer;
  }
  .sides label:hover {
    border-color: var(--border-strong);
  }
  .sides label.chosen {
    border-color: var(--accent-text);
    background: var(--accent-soft);
  }
  pre {
    margin: 0.5rem 0 0;
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    white-space: pre-wrap;
    word-break: break-word;
  }
</style>
