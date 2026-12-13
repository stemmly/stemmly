<script lang="ts">
  /**
   * Durchsicht eines Pakets, Schritt 1: eine Frage „Ist das dieselbe Person?“ —
   * die Person aus dem Paket und der Vorschlag aus dem eigenen Stammbaum
   * nebeneinander, darunter die Gründe und die beiden Antworten.
   */
  import { eventOf, lifespanOf, nameOf, type GedcomModel, type GedcomNode, type PersonMatch } from "@stemmly/gedcom-core";
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";
  import PanelRightOpen from "@lucide/svelte/icons/panel-right-open";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";

  let {
    match,
    theirs,
    mine,
    index,
    total,
    disabled = false,
    onanswer,
  }: {
    match: PersonMatch;
    /** Inhalt des Pakets. */
    theirs: GedcomModel;
    /** Eigener Stammbaum, auf den sich die Zuordnung bezieht. */
    mine: GedcomModel;
    /** Laufende Nummer der Frage (ab 1) und Gesamtzahl. */
    index: number;
    total: number;
    disabled?: boolean;
    /** Antwort: Xref der eigenen Person (ja) oder null (nein). */
    onanswer: (local: string | null) => void;
  } = $props();

  const uid = $props.id();
  const t = $derived(i18n.t.exchangeReceive);

  /** Vom Nutzer gewählter Kandidat; sonst der beste Vorschlag. */
  let picked = $state<string | null>(null);
  const local = $derived(picked && match.candidates.some((c) => c.xref === picked) ? picked : match.local);
  const reasons = $derived(match.candidates.find((c) => c.xref === local)?.reasons ?? match.reasons ?? []);

  const fullName = (node: GedcomNode) => nameOf(node).full || i18n.t.common.unknown;

  function event(node: GedcomNode, tag: string): string {
    const e = eventOf(node, tag);
    return e ? [e.dateText, e.place].filter(Boolean).join(", ") : "";
  }

  /** Angaben einer Person für den Vergleich (leer = keine Angabe). */
  function facts(model: GedcomModel, node: GedcomNode | undefined): string[] {
    if (!node) return ["", "", "", "", ""];
    const partners = model
      .familiesAsSpouse(node)
      .map((fam) => model.spouseIn(fam, node))
      .filter((p): p is GedcomNode => !!p);
    return [fullName(node), event(node, "BIRT"), event(node, "DEAT"), model.parentsOf(node).map(fullName).join(", "), partners.map(fullName).join(", ")];
  }

  const rows = $derived.by(() => {
    const a = facts(theirs, theirs.individuals.get(match.incoming));
    const b = facts(mine, mine.individual(local));
    const labels = [i18n.t.common.name, t.born, t.died, i18n.t.common.parents, t.partner];
    return labels.map((label, i) => ({ label, theirs: a[i], mine: b[i] })).filter((r, i) => i === 0 || r.theirs || r.mine);
  });

  function candidateLabel(xref: string): string {
    const node = mine.individual(xref);
    if (!node) return xref;
    const years = lifespanOf(node);
    return years ? `${fullName(node)} (${years})` : fullName(node);
  }
</script>

{#snippet value(text: string, strong: boolean)}
  {#if text}
    {#if strong}<strong>{text}</strong>{:else}{text}{/if}
  {:else}
    <span class="none" aria-hidden="true">–</span><span class="sr-only">{t.noValue}</span>
  {/if}
{/snippet}

<!-- tabindex: Nach einer Antwort springt der Fokus auf die nächste Frage – bewusst nicht auf „Ja“, damit ein zweiter Tastendruck nichts bestätigt. -->
<article class="question" data-question={match.incoming} aria-labelledby="{uid}-title" tabindex="-1">
  <header>
    <h3 id="{uid}-title">{t.questionTitle}</h3>
    <span class="progress">{t.questionProgress(index, total)}</span>
  </header>

  <table>
    <thead>
      <tr>
        <td></td>
        <th scope="col">{t.inPackage}</th>
        <th scope="col">{t.inYourTree}</th>
      </tr>
    </thead>
    <tbody>
      {#each rows as row, i (row.label)}
        <tr class:name={i === 0}>
          <th scope="row">{row.label}</th>
          <td>{@render value(row.theirs, i === 0)}</td>
          <td>{@render value(row.mine, i === 0)}</td>
        </tr>
      {/each}
    </tbody>
  </table>

  {#if match.candidates.length > 1}
    <fieldset class="candidates">
      <legend>{t.candidates}</legend>
      {#each match.candidates as c (c.xref)}
        <label>
          <input type="radio" name="{uid}-candidate" value={c.xref} checked={c.xref === local} onchange={() => (picked = c.xref)} {disabled} />
          {candidateLabel(c.xref)}
        </label>
      {/each}
    </fieldset>
  {/if}

  {#if reasons.length > 0}
    <div class="reasons">
      <span>{t.reasons}</span>
      <ul>
        {#each reasons as reason (reason)}<li>{reason}</li>{/each}
      </ul>
    </div>
  {/if}

  <div class="actions">
    <button data-answer="yes" disabled={disabled || !local} onclick={() => local && onanswer(local)}><Check size={16} />{t.yes}</button>
    <button data-answer="no" {disabled} onclick={() => onanswer(null)}><X size={16} />{t.no}</button>
    <span class="spacer"></span>
    {#if local}
      <button class="ghost" onclick={() => app.show(local)}><PanelRightOpen size={16} />{t.showInTree}</button>
    {/if}
  </div>
</article>

<style>
  .question {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-1);
  }
  header {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-3);
    flex-wrap: wrap;
  }
  h3 {
    margin: 0;
    font-size: var(--fs-lg);
  }
  .progress {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  table {
    width: 100%;
    table-layout: fixed;
    border-collapse: collapse;
    font-size: var(--fs-md);
  }
  thead td {
    width: 6.5rem;
  }
  thead th {
    text-align: left;
    padding: 0 var(--sp-3) var(--sp-1);
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  tbody th {
    text-align: left;
    font-weight: 400;
    color: var(--muted);
    font-size: var(--fs-sm);
    padding: var(--sp-2) var(--sp-2) var(--sp-2) 0;
    vertical-align: top;
  }
  tbody td {
    padding: var(--sp-2) var(--sp-3);
    vertical-align: top;
    overflow-wrap: anywhere;
    background: var(--panel-2);
    border-top: 1px solid var(--border);
    border-left: 1px solid var(--border);
    border-right: 1px solid var(--border);
  }
  tbody tr:last-child td {
    border-bottom: 1px solid var(--border);
  }
  tr.name td {
    font-size: var(--fs-lg);
  }
  .none {
    color: var(--faint);
  }
  fieldset {
    border: none;
    margin: 0;
    padding: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  legend {
    padding: 0 0 var(--sp-1);
    font-weight: 600;
  }
  fieldset label {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .reasons {
    display: flex;
    gap: var(--sp-2);
    flex-wrap: wrap;
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .reasons ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-2);
  }
  .reasons li {
    padding: 0 var(--sp-2);
    border: 1px solid var(--border);
    border-radius: var(--r-sm);
    background: var(--panel-2);
    color: var(--text);
  }
  .actions {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  .spacer {
    flex: 1;
  }
</style>
