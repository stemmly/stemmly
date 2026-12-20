<script lang="ts">
  /**
   * Suchen und Ersetzen im ganzen Stammbaum (Plan 14): Vorschau aller
   * Fundstellen je Feld, Auswahl je Treffer, Ersetzen in einem Schritt, der
   * sich rückgängig machen lässt. Vor dem Speichern sichert das Archiv die
   * Datei (riskante Aktion).
   */
  import {
    applyReplace,
    childValue,
    eventLabels,
    findReplaceHits,
    lifespanOf,
    nameOf,
    replacePattern,
    type GedcomNode,
    type ReplaceHit,
    type ReplaceScope,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import SearchX from "@lucide/svelte/icons/search-x";
  import TextSearch from "@lucide/svelte/icons/text-search";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.replaceDialog);
  const SCOPES: ReplaceScope[] = ["all", "names", "places", "facts", "notes", "sources"];
  /** Höchstens so viele Felder in der Vorschau (der Rest wird mitgezählt). */
  const LIMIT = 200;

  let find = $state("");
  let replace = $state("");
  let caseSensitive = $state(false);
  let wholeWord = $state(false);
  let scope = $state<ReplaceScope>("all");
  /** Abgewählte Felder (Vorgabe: alle ausgewählt). */
  let excluded = $state(new Set<string>());

  const opts = $derived({ find, replace, caseSensitive, wholeWord, scope });
  const re = $derived(replacePattern(opts));
  const hits: ReplaceHit[] = $derived(app.model && re ? findReplaceHits(app.model, opts) : []);
  const total = $derived(hits.reduce((n, h) => n + h.count, 0));
  const chosen = $derived(hits.filter((h) => !excluded.has(h.id)));
  const chosenCount = $derived(chosen.reduce((n, h) => n + h.count, 0));

  // Neue Suche: wieder alles ausgewählt
  $effect(() => {
    void [find, caseSensitive, wholeWord, scope];
    excluded = new Set();
  });

  function toggle(id: string, on: boolean) {
    const next = new Set(excluded);
    if (on) next.delete(id);
    else next.add(id);
    excluded = next;
  }

  function recordLabel(r: GedcomNode): string {
    const T = t.record;
    if (r.tag === "INDI") return [nameOf(r).full, lifespanOf(r)].filter(Boolean).join(" ");
    if (r.tag === "FAM") {
      const names = ["HUSB", "WIFE"]
        .map((tag) => app.model?.individual(childValue(r, tag)))
        .filter((p): p is GedcomNode => !!p)
        .map((p) => nameOf(p).full);
      return T.family(names.join(" & ") || (r.xref ?? ""));
    }
    if (r.tag === "SOUR") return T.source(childValue(r, "TITL") ?? childValue(r, "ABBR") ?? r.xref ?? "");
    if (r.tag === "REPO") return T.repository(childValue(r, "NAME") ?? r.xref ?? "");
    if (r.tag === "NOTE") return T.note;
    if (r.tag === "OBJE") return T.media(childValue(r, "TITL") ?? r.xref ?? "");
    return r.xref ?? r.tag;
  }

  function fieldLabel(h: ReplaceHit): string {
    if (h.path.length === 0) return t.fields.TEXT;
    const events = eventLabels();
    return h.path.map((tag) => t.fields[tag] ?? events[tag] ?? tag).join(" · ");
  }

  interface Part {
    text: string;
    hit: boolean;
  }

  /** Ausschnitt um die erste Fundstelle, mit markierten Treffern (bzw. Ersatz). */
  function preview(text: string, withReplacement: boolean): Part[] {
    if (!re) return [{ text, hit: false }];
    const first = new RegExp(re.source, re.flags).exec(text);
    const start = first ? Math.max(0, first.index - 50) : 0;
    const end = first ? Math.min(text.length, first.index + first[0].length + 90) : text.length;
    const slice = text.slice(start, end);
    const out: Part[] = [];
    if (start > 0) out.push({ text: "…", hit: false });
    let last = 0;
    for (const m of slice.matchAll(new RegExp(re.source, re.flags))) {
      if (m.index > last) out.push({ text: slice.slice(last, m.index), hit: false });
      out.push({ text: withReplacement ? replace : m[0], hit: true });
      last = m.index + m[0].length;
    }
    if (last < slice.length) out.push({ text: slice.slice(last), hit: false });
    if (end < text.length) out.push({ text: "…", hit: false });
    return out.map((p) => ({ ...p, text: p.text.replace(/\n/g, " ⏎ ") }));
  }

  function apply() {
    if (!app.canEdit || chosen.length === 0) return;
    const ids = chosen.map((h) => h.id);
    const o = { ...opts };
    let count = 0;
    app.commit((m) => {
      count = applyReplace(m, o, ids);
    }, true);
    app.notice = t.done(count);
    onclose();
  }
</script>

<Dialog title={t.title} {onclose} size="lg">
  <form
    class="form"
    onsubmit={(e) => {
      e.preventDefault();
      apply();
    }}
  >
    <label class="field">
      <span>{t.find}</span>
      <input type="search" bind:value={find} data-field="find" autocomplete="off" spellcheck="false" />
    </label>
    <label class="field">
      <span>{t.replace}</span>
      <input type="text" bind:value={replace} data-field="replace" autocomplete="off" spellcheck="false" disabled={!app.canEdit} />
    </label>
    <div class="options">
      <label class="check"><input type="checkbox" bind:checked={caseSensitive} data-option="case" /> {t.caseSensitive}</label>
      <label class="check"><input type="checkbox" bind:checked={wholeWord} data-option="word" /> {t.wholeWord}</label>
      <label class="check">
        {t.scope}
        <select bind:value={scope} data-option="scope">
          {#each SCOPES as s (s)}<option value={s}>{t.scopes[s]}</option>{/each}
        </select>
      </label>
    </div>
  </form>
  <p class="hint">{app.canEdit ? t.hint : t.readOnly}</p>

  <div class="results" aria-live="polite">
    {#if !re}
      <EmptyState icon={TextSearch} title={t.typeToSearch} />
    {:else if hits.length === 0}
      <EmptyState icon={SearchX} title={t.none} text={t.noneText} />
    {:else}
      <div class="summary">
        <strong data-summary>{t.summary(total, hits.length)}</strong>
        {#if app.canEdit}
          <span class="sel">
            <button type="button" class="link" onclick={() => (excluded = new Set())}>{t.selectAll}</button>
            <button type="button" class="link" onclick={() => (excluded = new Set(hits.map((h) => h.id)))}>{t.selectNone}</button>
          </span>
        {/if}
      </div>
      <ul class="hits">
        {#each hits.slice(0, LIMIT) as h (h.id)}
          {@const where = recordLabel(h.record)}
          {@const field = fieldLabel(h)}
          <li data-hit={h.id}>
            {#if app.canEdit}
              <input type="checkbox" checked={!excluded.has(h.id)} aria-label={t.selectHit(where, field)} onchange={(e) => toggle(h.id, e.currentTarget.checked)} />
            {/if}
            <div class="hit">
              <div class="where"><strong>{where}</strong> · {field}{#if h.count > 1}{" "}<span class="n">×{h.count}</span>{/if}</div>
              <div class="before">{#each preview(h.before, false) as p, i (i)}{#if p.hit}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}</div>
              {#if app.canEdit}
                <div class="after" class:off={excluded.has(h.id)}>
                  <span class="arrow" aria-hidden="true">→</span>
                  {#each preview(h.before, true) as p, i (i)}{#if p.hit}<ins>{p.text}</ins>{:else}{p.text}{/if}{/each}
                </div>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
      {#if hits.length > LIMIT}<p class="hint">{t.more(hits.length - LIMIT)}</p>{/if}
    {/if}
  </div>

  {#snippet footer()}
    <button onclick={onclose}>{i18n.t.common.cancel}</button>
    {#if app.canEdit}
      <button class="primary" data-action="replace-apply" onclick={apply} disabled={chosenCount === 0}>{t.apply(chosenCount)}</button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .form {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.6rem 1rem;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    font-size: var(--fs-sm);
  }
  .options {
    grid-column: 1 / -1;
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.25rem;
    align-items: center;
    font-size: var(--fs-sm);
  }
  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .hint {
    margin: 0.6rem 0 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .results {
    margin-top: 0.75rem;
  }
  .summary {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 1rem;
    margin-bottom: 0.4rem;
  }
  .sel {
    display: flex;
    gap: 0.75rem;
  }
  .hits {
    list-style: none;
    margin: 0;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    max-height: 50vh;
    overflow-y: auto;
  }
  .hits li {
    display: flex;
    gap: 0.6rem;
    align-items: flex-start;
    padding: 0.5rem 0.75rem;
    border-top: 1px solid var(--border);
  }
  .hits li:first-child {
    border-top: none;
  }
  .hits input {
    margin-top: 0.2rem;
  }
  .hit {
    min-width: 0;
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }
  .where {
    font-size: var(--fs-sm);
  }
  .n {
    color: var(--muted);
    font-size: var(--fs-xs);
  }
  .before,
  .after {
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .before {
    color: var(--muted);
  }
  .after.off {
    opacity: 0.45;
    text-decoration: line-through;
  }
  .arrow {
    color: var(--muted);
    margin-right: 0.3rem;
  }
  mark {
    background: var(--warn-soft);
    color: inherit;
    border-radius: 2px;
  }
  ins {
    text-decoration: none;
    background: var(--accent-soft);
    color: var(--accent-text);
    border-radius: 2px;
    font-weight: 600;
  }
  @media (max-width: 40rem) {
    .form {
      grid-template-columns: 1fr;
    }
  }
</style>
