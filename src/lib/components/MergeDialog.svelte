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
  import Info from "@lucide/svelte/icons/info";
  import Merge from "@lucide/svelte/icons/merge";
  import Dialog from "./ui/Dialog.svelte";

  let { a, b, onClose, onIgnore }: { a: string; b: string; onClose: () => void; onIgnore?: () => void } = $props();

  const model = $derived(app.model);
  const pa = $derived(model?.individual(a));
  const pb = $derived(model?.individual(b));

  /** Mehr Angaben → Vorschlag zum Behalten. */
  function weight(p: GedcomNode | undefined): number {
    if (!p || !model) return 0;
    return p.children.length + citationsOf(model, p).length + mediaOf(p, model).length;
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
    }, true);
    app.show(keep);
    onClose();
  }
</script>

<Dialog title={i18n.t.mergeDialog.title} subtitle={i18n.t.mergeDialog.intro} onclose={onClose} size="lg">
  {#if pa && pb}
    {@const nameDiff = nameOf(pa).full !== nameOf(pb).full}
    {@const sexDiff = !!sexOf(pa) && !!sexOf(pb) && sexOf(pa) !== sexOf(pb)}
    <table>
      <thead>
        <tr>
          <td></td>
          {#each [["a", pa], ["b", pb]] as [s, p] (s)}
            <th scope="col" class:kept={keepSide === s}>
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
        <tr class:diff={nameDiff}>
          <th scope="row">{i18n.t.mergeDialog.primaryName}</th>
          {#each ["a", "b"] as s (s)}
            <td>
              {#if nameDiff}
                <label><input type="radio" checked={(nameSide ?? keepSide) === s} onchange={() => (nameSide = s as "a" | "b")} />
                  {nameOf(s === "a" ? pa : pb).full}</label>
              {:else}{nameOf(pa).full}{/if}
            </td>
          {/each}
        </tr>
        <tr class:diff={sexDiff}>
          <th scope="row">{i18n.t.mergeDialog.sex}</th>
          {#each ["a", "b"] as s (s)}
            <td>
              {#if sexDiff}
                <label><input type="radio" checked={(sexSide ?? keepSide) === s} onchange={() => (sexSide = s as "a" | "b")} />
                  {sexLabel(s === "a" ? pa : pb)}</label>
              {:else}{sexLabel(s === "a" ? pa : pb)}{/if}
            </td>
          {/each}
        </tr>
        {#each rows as tag (tag)}
          {@const conflict = conflicts.includes(tag)}
          <tr class:diff={conflict}>
            <th scope="row">{eventLabels()[tag]}</th>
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
        <tr><th scope="row">{i18n.t.common.parents}</th><td>{names(pa, "parents")}</td><td>{names(pb, "parents")}</td></tr>
        <tr><th scope="row">{i18n.t.mergeDialog.partners}</th><td>{names(pa, "spouses")}</td><td>{names(pb, "spouses")}</td></tr>
        <tr><th scope="row">{i18n.t.common.children}</th><td>{names(pa, "children")}</td><td>{names(pb, "children")}</td></tr>
        <tr><th scope="row">{i18n.t.mergeDialog.sourcesPhotos}</th><td>{count(pa)} / {mediaOf(pa, model ?? undefined).length}</td><td>{count(pb)} / {mediaOf(pb, model ?? undefined).length}</td></tr>
      </tbody>
    </table>
    <p class="hint">
      <Info size={16} />
      <span>{i18n.t.mergeDialog.hint(nameOf(model!.individual(dropX)!).full, dropX, nameOf(model!.individual(keepX)!).full, keepX)}</span>
    </p>
  {/if}

  {#snippet footer()}
    {#if onIgnore}
      <button onclick={onIgnore}>{i18n.t.mergeDialog.notDuplicate}</button>
      <span class="spacer"></span>
    {/if}
    <button onclick={onClose}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={merge} disabled={!pa || !pb}>
      <Merge size={16} />
      {i18n.t.mergeDialog.merge}
    </button>
  {/snippet}
</Dialog>

<style>
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }

  th,
  td {
    text-align: left;
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
    overflow-wrap: anywhere;
  }

  thead td,
  tbody th {
    width: 9rem;
    color: var(--muted);
    font-weight: 400;
  }

  thead th {
    font-weight: 400;
    border-bottom-color: var(--border-strong);
  }

  /* Abweichungen: Hintergrund und zusätzlich die Auswahlknöpfe in der Zeile */
  tr.diff > *,
  tr.both > * {
    background: var(--warn-soft);
  }

  tr.diff:has(+ tr.both) > * {
    border-bottom-color: transparent;
    padding-bottom: 0.25rem;
  }

  tr.both td {
    padding-top: 0;
    font-size: var(--fs-sm);
    color: var(--muted);
  }

  label {
    display: inline-flex;
    align-items: baseline;
    gap: 0.4rem;
  }

  .keep {
    font-size: var(--fs-sm);
    color: var(--muted);
  }

  .kept .keep {
    color: var(--accent-text);
    font-weight: 600;
  }

  .who {
    font-weight: 600;
    font-size: var(--fs-lg);
  }

  .small {
    font-size: var(--fs-sm);
  }

  .hint {
    display: flex;
    gap: 0.5rem;
    margin: 0;
    padding: 0.5rem 0.75rem;
    border: 1px solid var(--info-border);
    border-radius: var(--r-md);
    background: var(--info-soft);
    color: var(--text);
    font-size: var(--fs-sm);
  }

  .hint :global(svg) {
    flex-shrink: 0;
    margin-top: 0.1rem;
    color: var(--info-text);
  }
</style>
