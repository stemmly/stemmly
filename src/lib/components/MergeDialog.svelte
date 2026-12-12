<script lang="ts">
  /**
   * Zwei Personen vergleichen und zusammenführen (Plan 2.2). Abweichende
   * Angaben lassen sich je Zeile wählen; alles Übrige wird übernommen
   * (weitere Namen, Ereignisse, Zitate, Notizen, Fotos). Ein Undo-Schritt.
   */
  import {
    eventLabels,
    citationsOf,
    conflictingEvents,
    eventOf,
    lifespanOf,
    mediaOf,
    mergeIndividuals,
    nameOf,
    sexOf,
    sexLabels,
    type EventChoice,
    type GedcomNode,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";

  let { a, b, onClose, onIgnore }: { a: string; b: string; onClose: () => void; onIgnore?: () => void } = $props();

  const model = $derived(app.model);
  const pa = $derived(model?.individual(a));
  const pb = $derived(model?.individual(b));

  /** Mehr Angaben → Vorschlag zum Behalten. */
  function weight(p: GedcomNode | undefined): number {
    if (!p || !model) return 0;
    return p.children.length + citationsOf(model, p).length + mediaOf(p).length;
  }
  // svelte-ignore state_referenced_locally -- nur Startwert
  let keepSide = $state<"a" | "b">(weight(model?.individual(b)) > weight(model?.individual(a)) ? "b" : "a");
  /** Gewählte Spalte je Zeile; null/fehlend = wie „behalten“. */
  let nameSide = $state<"a" | "b" | null>(null);
  let sexSide = $state<"a" | "b" | null>(null);
  let eventSides = $state<Record<string, "a" | "b" | "both">>({});

  const keepX = $derived(keepSide === "a" ? a : b);
  const dropX = $derived(keepSide === "a" ? b : a);
  const conflicts = $derived(model ? conflictingEvents(model, a, b) : []);
  /** Geburt und Tod immer, übrige Ereignisse nur, wenn eine der Personen sie hat. */
  const rows = $derived(
    ["BIRT", "CHR", "BAPM", "DEAT", "BURI", "CREM"].filter(
      (t) => t === "BIRT" || t === "DEAT" || (pa && eventOf(pa, t)) || (pb && eventOf(pb, t)),
    ),
  );

  function ev(p: GedcomNode | undefined, tag: string): string {
    const e = p ? eventOf(p, tag) : undefined;
    if (!e) return "—";
    return [e.dateText, e.place].filter(Boolean).join(", ") || i18n.t.mergeDialog.noDetails;
  }
  function names(p: GedcomNode | undefined, kind: "parents" | "spouses" | "children"): string {
    if (!p || !model) return "—";
    const list =
      kind === "parents"
        ? model.parentsOf(p)
        : kind === "spouses"
          ? model.familiesAsSpouse(p).map((f) => model.spouseIn(f, p)).filter((x): x is GedcomNode => !!x)
          : model.childrenOfPerson(p);
    return list.map((x) => nameOf(x).full).join(", ") || "—";
  }
  const SEX_LABELS: Record<string, string> = sexLabels();
  const sexLabel = (p: GedcomNode | undefined) => (p && SEX_LABELS[sexOf(p) ?? ""]) || "—";
  const count = (p: GedcomNode | undefined) =>
    p && model ? p.children.reduce((n, c) => n + citationsOf(model, c).length, citationsOf(model, p).length) : 0;

  /** Spalte → Auswahl relativ zur behaltenen Person. */
  const rel = (s: "a" | "b" | null): "keep" | "drop" => ((s ?? keepSide) === keepSide ? "keep" : "drop");
  const eventSide = (tag: string) => eventSides[tag] ?? keepSide;

  function merge() {
    const keep = keepX;
    const drop = dropX;
    const events: Record<string, EventChoice> = {};
    for (const [tag, s] of Object.entries(eventSides)) events[tag] = s === "both" ? "both" : rel(s);
    const choices = { name: rel(nameSide), sex: rel(sexSide), events };
    app.commit((m) => {
      mergeIndividuals(m, keep, drop, choices);
    });
    app.show(keep);
    onClose();
  }
</script>

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && onClose()}
  onkeydown={(e) => e.key === "Escape" && onClose()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-modal="true" aria-label={i18n.t.mergeDialog.title}>
    <div class="head">
      <h2>{i18n.t.mergeDialog.title}</h2>
      <button class="close" onclick={onClose} title={i18n.t.common.close}>×</button>
    </div>
    {#if pa && pb}
      <table>
        <thead>
          <tr>
            <th></th>
            {#each [["a", pa], ["b", pb]] as [s, p] (s)}
              <th>
                <label class="keep">
                  <input type="radio" name="keep" value={s} bind:group={keepSide} />
                  {keepSide === s ? i18n.t.mergeDialog.keep : i18n.t.mergeDialog.mergeIn}
                </label>
                <div class="who">{nameOf(p as GedcomNode).full}</div>
                <div class="muted small">{lifespanOf(p as GedcomNode)} · {(p as GedcomNode).xref}</div>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          <tr class:diff={nameOf(pa).full !== nameOf(pb).full}>
            <td>{i18n.t.mergeDialog.primaryName}</td>
            {#each ["a", "b"] as s (s)}
              <td>
                {#if nameOf(pa).full !== nameOf(pb).full}
                  <label><input type="radio" checked={(nameSide ?? keepSide) === s} onchange={() => (nameSide = s as "a" | "b")} />
                    {nameOf(s === "a" ? pa : pb).full}</label>
                {:else}{nameOf(pa).full}{/if}
              </td>
            {/each}
          </tr>
          <tr class:diff={sexOf(pa) && sexOf(pb) && sexOf(pa) !== sexOf(pb)}>
            <td>{i18n.t.mergeDialog.sex}</td>
            {#each ["a", "b"] as s (s)}
              <td>
                {#if sexOf(pa) && sexOf(pb) && sexOf(pa) !== sexOf(pb)}
                  <label><input type="radio" checked={(sexSide ?? keepSide) === s} onchange={() => (sexSide = s as "a" | "b")} />
                    {sexLabel(s === "a" ? pa : pb)}</label>
                {:else}{sexLabel(s === "a" ? pa : pb)}{/if}
              </td>
            {/each}
          </tr>
          {#each rows as tag (tag)}
            {@const conflict = conflicts.includes(tag)}
            <tr class:diff={conflict}>
              <td>{eventLabels()[tag]}</td>
              {#each ["a", "b"] as s (s)}
                <td>
                  {#if conflict}
                    <label>
                      <input
                        type="radio"
                        checked={eventSide(tag) === s}
                        disabled={eventSide(tag) === "both"}
                        onchange={() => (eventSides[tag] = s as "a" | "b")}
                      />
                      {ev(s === "a" ? pa : pb, tag)}
                    </label>
                  {:else}{ev(s === "a" ? pa : pb, tag)}{/if}
                </td>
              {/each}
            </tr>
            {#if conflict}
              <tr class="both">
                <td></td>
                <td colspan="2">
                  <label><input type="checkbox" checked={eventSide(tag) === "both"} onchange={(e) => (eventSides[tag] = e.currentTarget.checked ? "both" : keepSide)} />
                    {i18n.t.mergeDialog.keepBoth(eventLabels()[tag])}</label>
                </td>
              </tr>
            {/if}
          {/each}
          <tr><td>{i18n.t.common.parents}</td><td>{names(pa, "parents")}</td><td>{names(pb, "parents")}</td></tr>
          <tr><td>{i18n.t.mergeDialog.partners}</td><td>{names(pa, "spouses")}</td><td>{names(pb, "spouses")}</td></tr>
          <tr><td>{i18n.t.common.children}</td><td>{names(pa, "children")}</td><td>{names(pb, "children")}</td></tr>
          <tr><td>{i18n.t.mergeDialog.sourcesPhotos}</td><td>{count(pa)} / {mediaOf(pa).length}</td><td>{count(pb)} / {mediaOf(pb).length}</td></tr>
        </tbody>
      </table>
      <p class="hint">
        {i18n.t.mergeDialog.hint(nameOf(model!.individual(dropX)!).full, dropX, nameOf(model!.individual(keepX)!).full, keepX)}
      </p>
      <div class="buttons">
        {#if onIgnore}<button onclick={onIgnore}>{i18n.t.mergeDialog.notDuplicate}</button>{/if}
        <button onclick={onClose}>{i18n.t.common.cancel}</button>
        <button class="primary" onclick={merge}>{i18n.t.mergeDialog.merge}</button>
      </div>
    {/if}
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
    z-index: 100;
  }
  .dialog {
    width: 56rem;
    max-width: calc(100vw - 2rem);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1.5rem;
    max-height: calc(100vh - 4rem);
    overflow-y: auto;
  }
  .head {
    display: flex;
    align-items: center;
    margin-bottom: 0.5rem;
  }
  .head h2 {
    margin: 0;
    flex: 1;
    font-size: 1.1rem;
  }
  .close {
    border: none;
    background: none;
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
    color: var(--muted);
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
    table-layout: fixed;
  }
  th,
  td {
    text-align: left;
    padding: 0.35rem 0.5rem;
    border-bottom: 1px solid var(--neutral);
    vertical-align: top;
  }
  th:first-child,
  td:first-child {
    width: 9rem;
    color: var(--muted);
  }
  tr.diff td {
    background: #fff8e1;
  }
  tr.both td {
    font-size: 0.8rem;
    color: var(--muted);
    border-bottom: 1px solid var(--neutral);
    background: #fff8e1;
  }
  .keep {
    font-size: 0.78rem;
    font-weight: 400;
    color: var(--accent);
  }
  .who {
    font-weight: 600;
  }
  .hint {
    font-size: 0.82rem;
    color: var(--muted);
  }
  .buttons {
    display: flex;
    justify-content: flex-end;
    gap: 0.5rem;
  }
  .primary {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
  }
  .muted {
    color: var(--muted);
  }
  .small {
    font-size: 0.8rem;
  }
</style>
