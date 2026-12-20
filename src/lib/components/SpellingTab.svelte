<script lang="ts">
  /**
   * Reiter „Schreibweisen“ in „Prüfen“ (Plan 14): Werte je Art (Beruf, Titel,
   * Religion …) mit Häufigkeit, Vorschläge für ähnliche Schreibweisen und
   * Umbenennen mehrerer Werte auf einmal – ein rückgängig machbarer Schritt.
   */
  import {
    SPELLING_KINDS,
    childValue,
    collectValues,
    lifespanOf,
    nameOf,
    renameValues,
    spellingSuggestions,
    type SpellingKind,
    type SpellingSuggestion,
    type ValueInfo,
    type GedcomNode,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { analysis } from "../analysis.svelte";
  import { ui } from "../ui.svelte";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import SpellCheck from "@lucide/svelte/icons/spell-check";
  import SearchX from "@lucide/svelte/icons/search-x";
  import Replace from "@lucide/svelte/icons/replace";

  let { filter = "", onClearFilter }: { filter?: string; onClearFilter?: () => void } = $props();
  const t = $derived(i18n.t.spellingTab);

  let kind = $state<SpellingKind>("OCCU");
  let selected = $state(new Set<string>());
  let target = $state("");
  /** Ziel selbst eingetippt: dann nicht mehr automatisch vorbelegen. */
  let targetTyped = $state(false);
  let openValue = $state<string | null>(null);
  let showDismissed = $state(false);
  let status = $state("");

  const byKind = $derived(
    new Map(SPELLING_KINDS.map((k) => [k, app.model ? collectValues(app.model, k) : new Map<string, ValueInfo>()])),
  );
  const values = $derived(byKind.get(kind)!);
  const sorted = $derived([...values.values()].sort((a, b) => b.uses.length - a.uses.length || a.value.localeCompare(b.value, "de")));
  const rows = $derived.by(() => {
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    return sorted.filter((v) => terms.every((w) => normalize(v.value).includes(w)));
  });
  const suggestions = $derived(spellingSuggestions(values, kind));
  const open = $derived(suggestions.filter((s) => !analysis.checked.has(s.key)));
  const dismissed = $derived(suggestions.filter((s) => analysis.checked.has(s.key)));

  // Beim Wechsel der Art oder nach Änderungen: Auswahl auf vorhandene Werte beschränken
  $effect(() => {
    const keep = [...selected].filter((v) => values.has(v));
    if (keep.length !== selected.size) selected = new Set(keep);
  });

  function choose(k: SpellingKind) {
    kind = k;
    selected = new Set();
    target = "";
    targetTyped = false;
    openValue = null;
    status = "";
  }

  function toggle(value: string, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(value);
    else next.delete(value);
    selected = next;
    // Vorgabe: die häufigste der ausgewählten Schreibweisen
    if (!targetTyped || !target.trim()) {
      target = sorted.find((v) => next.has(v.value))?.value ?? "";
      targetTyped = false;
    }
  }

  function rename(from: string[], to: string) {
    const name = to.replace(/\s+/g, " ").trim();
    if (!name || !app.canEdit) return;
    let count = 0;
    app.commit((m) => {
      count = renameValues(m, kind, new Map(from.filter((v) => v !== name).map((v) => [v, name])));
    }, true);
    status = t.renamed(count, name);
    selected = new Set();
    target = "";
    targetTyped = false;
  }

  /** Person zum Anklicken: die Person selbst bzw. ein Partner der Familie. */
  const personOf = (r: GedcomNode) => (r.tag === "INDI" ? r.xref : (childValue(r, "HUSB") ?? childValue(r, "WIFE")));
  function recordName(r: GedcomNode): string {
    if (r.tag === "INDI") return nameOf(r).full;
    const names = ["HUSB", "WIFE"]
      .map((tag) => app.model?.individual(childValue(r, tag)))
      .filter((p): p is GedcomNode => !!p)
      .map((p) => nameOf(p).full);
    return i18n.t.replaceDialog.record.family(names.join(" & ") || (r.xref ?? ""));
  }

  const merge = (s: SpellingSuggestion) => rename(s.variants, s.target);
  const usesOf = (s: SpellingSuggestion) => s.variants.reduce((n, v) => n + (values.get(v)?.uses.length ?? 0), 0);
  const PEOPLE = 12;
</script>

<p class="intro">{t.hint}</p>
<div class="kinds" role="group" aria-label={t.kindsLabel}>
  {#each SPELLING_KINDS as k (k)}
    <button class="compact" class:active={kind === k} aria-pressed={kind === k} data-kind={k} onclick={() => choose(k)}>
      {t.kinds[k]} <span class="count">{byKind.get(k)!.size}</span>
    </button>
  {/each}
  <button class="link replace" onclick={() => ui.open("replace")}><Replace size={15} />{t.openReplace}</button>
</div>
<p class="status" role="status">{status}</p>

<div class="scroll">
  {#if values.size === 0}
    <EmptyState icon={SpellCheck} title={t.emptyTitle} text={t.emptyText} />
  {:else}
    {#if open.length > 0 || dismissed.length > 0}
      <section class="suggestions" data-section="spelling-suggestions" aria-labelledby="spelling-suggestions">
        <h3 id="spelling-suggestions">{t.suggestions} <span class="count">{open.length}</span></h3>
        {#if open.length > 0}<p class="hint">{t.suggestionsHint}</p>{/if}
        <ul>
          {#each showDismissed ? [...open, ...dismissed] : open as s (s.key)}
            {@const hidden = analysis.checked.has(s.key)}
            <li data-suggestion={s.target} class:hidden>
              <span class="variants">
                {#each s.variants as v, i (v)}{#if i > 0}{", "}{/if}<span class="from">„{v}“ <span class="n">{values.get(v)?.uses.length}</span></span>{/each}
                <span class="arrow" aria-hidden="true">→</span>
                <strong>„{s.target}“</strong> <span class="n">{values.get(s.target)?.uses.length}</span>
              </span>
              <span class="acts">
                {#if hidden}
                  <button class="compact" onclick={() => analysis.setKeyChecked(s.key, false)}>{t.undismiss}</button>
                {:else}
                  {#if app.canEdit}
                    <button class="compact" data-action="spelling-merge" title={t.mergeTitle(s.target, usesOf(s))} onclick={() => merge(s)}>{t.merge}</button>
                  {/if}
                  <button class="compact ghost" title={t.dismissTitle} onclick={() => analysis.setKeyChecked(s.key, true)}>{t.dismiss}</button>
                {/if}
              </span>
            </li>
          {/each}
        </ul>
        {#if dismissed.length > 0}
          <label class="check"><input type="checkbox" bind:checked={showDismissed} /> {t.showDismissed(dismissed.length)}</label>
        {/if}
      </section>
    {/if}

    <section aria-labelledby="spelling-values">
      <h3 id="spelling-values">{t.values} <span class="count">{values.size}</span></h3>
      {#if app.canEdit && selected.size > 0}
        <form
          class="rename"
          onsubmit={(e) => {
            e.preventDefault();
            rename([...selected], target);
          }}
        >
          <span class="muted">{t.selected(selected.size)}</span>
          <label>
            {t.renameTo}
            <input bind:value={target} oninput={() => (targetTyped = true)} list="spelling-values-list" data-field="spelling-target" />
          </label>
          <datalist id="spelling-values-list">
            {#each sorted as v (v.value)}<option value={v.value}></option>{/each}
          </datalist>
          <button class="primary compact" type="submit" disabled={!target.trim()}>{t.rename}</button>
        </form>
      {/if}
      {#if rows.length === 0}
        <EmptyState icon={SearchX} title={i18n.t.researchView.noMatches} text={i18n.t.researchView.noMatchesText}>
          {#if onClearFilter}<button onclick={onClearFilter}>{i18n.t.researchView.clearFilter}</button>{/if}
        </EmptyState>
      {:else}
        <table>
          <thead>
            <tr>
              <th class="chk"><span class="sr-only">{t.selected(selected.size)}</span></th>
              <th>{t.colValue}</th>
              <th class="num">{t.colCount}</th>
            </tr>
          </thead>
          <tbody>
            {#each rows as v (v.value)}
              <tr data-value={v.value}>
                <td class="chk">
                  {#if app.canEdit}
                    <input
                      type="checkbox"
                      checked={selected.has(v.value)}
                      aria-label={t.selectValue(v.value)}
                      onchange={(e) => toggle(v.value, e.currentTarget.checked)}
                    />
                  {/if}
                </td>
                <td class="value">
                  {v.value}
                  {#if openValue === v.value}
                    <ul class="people" aria-label={t.peopleTitle(v.value)}>
                      {#each v.uses.slice(0, PEOPLE) as u, i (i)}
                        <li>
                          {#if personOf(u.record)}
                            <button class="person" onclick={() => app.show(personOf(u.record)!)}>{recordName(u.record)}</button>
                          {:else}
                            {recordName(u.record)}
                          {/if}
                          {#if u.record.tag === "INDI"}<span class="years">{lifespanOf(u.record)}</span>{/if}
                        </li>
                      {/each}
                      {#if v.uses.length > PEOPLE}<li class="muted">{t.morePeople(v.uses.length - PEOPLE)}</li>{/if}
                    </ul>
                  {/if}
                </td>
                <td class="num">
                  <button
                    class="link"
                    aria-expanded={openValue === v.value}
                    title={t.showPeople(v.uses.length)}
                    onclick={() => (openValue = openValue === v.value ? null : v.value)}>{v.uses.length}</button
                  >
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    </section>
  {/if}
</div>

<style>
  .intro {
    margin: 0;
    max-width: 52rem;
    color: var(--muted);
  }
  .kinds {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }
  .kinds .replace {
    margin-left: auto;
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
  }
  .count {
    display: inline-block;
    min-width: 1.5em;
    padding: 0 0.4em;
    margin-left: 0.15em;
    border-radius: 999px;
    background: var(--hover);
    color: var(--muted);
    font-size: var(--fs-xs);
    text-align: center;
  }
  button.active .count {
    background: color-mix(in srgb, var(--on-accent) 22%, transparent);
    color: var(--on-accent);
  }
  .status {
    margin: 0;
    min-height: 0;
    color: var(--accent-text);
    font-size: var(--fs-sm);
  }
  .status:empty {
    display: none;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 1rem;
  }
  section {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: 0.75rem 0;
  }
  h3 {
    margin: 0 0 0.25rem;
    padding: 0 0.75rem;
    font-size: var(--fs-sm);
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
  }
  .hint {
    margin: 0 0 0.5rem;
    padding: 0 0.75rem;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .suggestions ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .suggestions li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.45rem 0.75rem;
    border-top: 1px solid var(--border);
  }
  .suggestions li.hidden .variants {
    color: var(--muted);
  }
  .arrow {
    margin: 0 0.35rem;
    color: var(--muted);
  }
  .n {
    color: var(--muted);
    font-size: var(--fs-xs);
    font-variant-numeric: tabular-nums;
  }
  .acts {
    display: flex;
    gap: 0.4rem;
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    margin: 0.5rem 0.75rem 0;
    font-size: var(--fs-sm);
  }
  .rename {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.6rem;
    margin: 0.25rem 0 0.5rem;
    padding: 0.5rem 0.75rem;
    background: var(--accent-soft);
  }
  .rename label {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .rename input {
    min-width: 14rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    text-align: left;
    font-size: var(--fs-xs);
    color: var(--muted);
    font-weight: 600;
    padding: 0.25rem 0.75rem;
  }
  td {
    padding: 0.4rem 0.75rem;
    border-top: 1px solid var(--border);
    vertical-align: top;
  }
  tr:hover {
    background: var(--hover);
  }
  .chk {
    width: 1%;
    padding-right: 0;
  }
  .num {
    width: 1%;
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .people {
    list-style: none;
    margin: 0.35rem 0 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 0.9rem;
    font-size: var(--fs-sm);
  }
  /* Personenname als Knopf: sieht aus wie Text, ist aber per Tastatur erreichbar */
  .person {
    border: none;
    background: none;
    padding: 0;
    text-align: left;
    color: var(--text);
  }
  .person:hover:not(:disabled) {
    background: none;
    color: var(--accent-text);
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .years {
    margin-left: 0.3rem;
    color: var(--muted);
    font-size: var(--fs-xs);
  }
</style>
