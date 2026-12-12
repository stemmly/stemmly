<script lang="ts">
  /**
   * Filter-Baukasten: Regeln zusammenstellen (UND/ODER, je Regel NICHT),
   * Trefferzahl live, speichern in den Baum-Einstellungen und anwenden.
   */
  import {
    eventLabels,
    filterRuleLabels,
    qualityLabels,
    nameOf,
    type FilterItem,
    type FilterRuleType,
    type PersonFilter,
  } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { filters } from "../filters.svelte";
  import { treeSettings } from "../settings.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import { tags } from "../tags.svelte";
  import { i18n } from "../i18n.svelte";

  let {
    filterId,
    onClose,
  }: {
    /** Zu bearbeitender Filter (null = neuer Filter). */
    filterId: string | null;
    /** `applied` = Id des angewendeten Filters; undefined = abgebrochen. */
    onClose: (applied?: string | null) => void;
  } = $props();

  function blank(): PersonFilter {
    return { id: `f${Date.now().toString(36)}`, name: "", match: "all", rules: [{ type: "name", text: "" }] };
  }

  // svelte-ignore state_referenced_locally -- Startwert des Entwurfs
  let draft = $state<PersonFilter>(structuredClone($state.snapshot(filters.byId(filterId)) ?? blank()));
  // svelte-ignore state_referenced_locally
  const isNew = !filters.byId(filterId);
  let error = $state<string | null>(null);
  let picking = $state<number | null>(null);

  const count = $derived(filters.apply(draft).size);
  const total = $derived(app.model?.individuals.size ?? 0);

  const TYPES = Object.keys(filterRuleLabels()) as FilterRuleType[];

  function defaults(type: FilterRuleType): FilterItem {
    switch (type) {
      case "name":
      case "place":
        return { type, text: "" };
      case "sex":
        return { type, sex: "F" };
      case "born":
      case "died":
      case "lived":
        return { type };
      case "event":
        return { type, tag: "BIRT" };
      case "ancestorOf":
      case "descendantOf":
      case "relatedTo":
        return { type, xref: app.detailXref ?? app.focusXref ?? "" };
      case "quality":
        return { type, below: 3 };
      case "tag":
        return { type, tag: tags.defs[0]?.id ?? "" };
      case "changedSince": {
        const d = new Date(Date.now() - 30 * 86400000);
        return { type, date: d.toISOString().slice(0, 10) };
      }
      default:
        return { type } as FilterItem;
    }
  }

  function setType(i: number, type: FilterRuleType) {
    draft.rules[i] = { ...defaults(type), not: draft.rules[i].not };
  }

  const num = (v: string): number | undefined => (v.trim() === "" ? undefined : Number(v));
  const personName = (x: string) => {
    const p = app.model?.individual(x);
    return p ? nameOf(p).full : i18n.t.filterDialog.pickPerson;
  };

  async function saveAndApply() {
    if (!draft.name.trim()) {
      error = i18n.t.filterDialog.nameRequired;
      return;
    }
    draft.name = draft.name.trim();
    const ok = await filters.save($state.snapshot(draft) as PersonFilter);
    if (!ok) {
      error = treeSettings.error ?? i18n.t.filterDialog.saveFailed;
      return;
    }
    filters.activeId = draft.id;
    onClose(draft.id);
  }

  async function removeFilter() {
    await filters.remove(draft.id);
    onClose(null);
  }
</script>

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && onClose()}
  onkeydown={(e) => e.key === "Escape" && picking === null && onClose()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-modal="true" aria-label={i18n.t.filterDialog.ariaLabel}>
    <div class="head">
      <h2>{isNew ? i18n.t.filterDialog.titleNew : i18n.t.filterDialog.titleEdit}</h2>
      <button class="close" onclick={() => onClose()} title={i18n.t.common.close}>×</button>
    </div>

    <div class="row">
      <input class="fname" type="text" placeholder={i18n.t.filterDialog.namePlaceholder} bind:value={draft.name} />
      <select bind:value={draft.match} title={i18n.t.filterDialog.matchTitle}>
        <option value="all">{i18n.t.filterDialog.matchAll}</option>
        <option value="any">{i18n.t.filterDialog.matchAny}</option>
      </select>
    </div>

    <ul>
      {#each draft.rules as rule, i (i)}
        <li>
          <label class="not" title={i18n.t.filterDialog.notTitle}><input type="checkbox" bind:checked={rule.not} /> {i18n.t.filterDialog.not}</label>
          <select value={rule.type} onchange={(e) => setType(i, e.currentTarget.value as FilterRuleType)}>
            {#each TYPES as t (t)}<option value={t}>{filterRuleLabels()[t]}</option>{/each}
          </select>
          <span class="params">
            {#if rule.type === "name"}
              <input type="text" placeholder={i18n.t.common.name} bind:value={rule.text} />
              <label class="small"><input type="checkbox" bind:checked={rule.phonetic} /> {i18n.t.filterDialog.phonetic}</label>
            {:else if rule.type === "place"}
              <input type="text" placeholder={i18n.t.common.place} bind:value={rule.text} />
            {:else if rule.type === "sex"}
              <select bind:value={rule.sex}>
                <option value="F">{i18n.t.filterDialog.sexFemale}</option>
                <option value="M">{i18n.t.filterDialog.sexMale}</option>
                <option value="U">{i18n.t.filterDialog.sexUnknown}</option>
                <option value="none">{i18n.t.filterDialog.sexNone}</option>
              </select>
            {:else if rule.type === "born" || rule.type === "died" || rule.type === "lived"}
              <input class="year" type="number" placeholder={i18n.t.filterDialog.from} value={rule.from ?? ""} onchange={(e) => (rule.from = num(e.currentTarget.value))} />
              {i18n.t.filterDialog.and}
              <input class="year" type="number" placeholder={i18n.t.filterDialog.to} value={rule.to ?? ""} onchange={(e) => (rule.to = num(e.currentTarget.value))} />
            {:else if rule.type === "event"}
              <select bind:value={rule.tag}>
                {#each Object.entries(eventLabels()) as [tag, label] (tag)}<option value={tag}>{label}</option>{/each}
              </select>
            {:else if rule.type === "ancestorOf" || rule.type === "descendantOf" || rule.type === "relatedTo"}
              <button class="person" onclick={() => (picking = i)}>{personName(rule.xref)}</button>
              {#if rule.type !== "relatedTo"}
                <input
                  class="year"
                  type="number"
                  min="0"
                  placeholder={i18n.t.filterDialog.allGenerations}
                  title={i18n.t.filterDialog.generationsTitle}
                  value={rule.generations ?? ""}
                  onchange={(e) => (rule.generations = num(e.currentTarget.value) || undefined)}
                />
                <span class="small">{i18n.t.filterDialog.generationsShort}</span>
              {/if}
            {:else if rule.type === "quality"}
              <select bind:value={rule.below}>
                {#each [1, 2, 3] as q (q)}<option value={q}>{q} – {qualityLabels()[String(q)]?.label ?? ""}</option>{/each}
              </select>
            {:else if rule.type === "changedSince"}
              <input type="date" bind:value={rule.date} />
            {:else if rule.type === "tag"}
              {#if tags.defs.length}
                <select bind:value={rule.tag}>
                  {#each tags.defs as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
                </select>
              {:else}<span class="small">{i18n.t.filterDialog.noTags}</span>{/if}
            {/if}
          </span>
          <button class="x" title={i18n.t.filterDialog.removeRule} onclick={() => draft.rules.splice(i, 1)}>×</button>
        </li>
      {/each}
    </ul>
    <button onclick={() => draft.rules.push(defaults("name"))}>{i18n.t.filterDialog.addRule}</button>

    <p class="result"><strong>{count}</strong> {i18n.t.filterDialog.ofTotal(total)}</p>
    <p class="hint">
      {treeSettings.shared ? i18n.t.filterDialog.hintShared : i18n.t.filterDialog.hintOwn}
      {i18n.t.filterDialog.hintRules}
    </p>
    {#if error}<p class="error">{error}</p>{/if}

    <div class="buttons">
      {#if !isNew}<button class="danger" onclick={removeFilter}>{i18n.t.filterDialog.deleteFilter}</button>{/if}
      <span class="spacer"></span>
      <button onclick={() => onClose()}>{i18n.t.common.cancel}</button>
      <button class="primary" onclick={saveAndApply}>{i18n.t.filterDialog.saveAndApply}</button>
    </div>
  </div>
</div>

{#if picking !== null}
  {@const idx = picking}
  <PersonPicker
    title={i18n.t.filterDialog.pickPersonTitle}
    allowCreate={false}
    onpick={(x) => {
      const r = draft.rules[idx];
      if (r.type === "ancestorOf" || r.type === "descendantOf" || r.type === "relatedTo") r.xref = x;
      picking = null;
    }}
    oncancel={() => (picking = null)}
  />
{/if}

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
    width: 46rem;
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
    gap: 0.75rem;
    margin-bottom: 0.75rem;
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
  .row {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 0.75rem;
  }
  .fname {
    flex: 1;
  }
  ul {
    list-style: none;
    margin: 0 0 0.5rem;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--neutral);
  }
  .params {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 0.4rem;
    flex-wrap: wrap;
  }
  .params input[type="text"] {
    flex: 1;
    min-width: 8rem;
  }
  .year {
    width: 5.5rem;
  }
  .not,
  .small {
    font-size: 0.8rem;
    color: var(--muted);
    white-space: nowrap;
  }
  .person {
    font-size: 0.85rem;
  }
  .x {
    border: none;
    background: none;
    color: var(--muted);
    font-size: 1.1rem;
    cursor: pointer;
  }
  .x:hover {
    color: #b3261e;
  }
  .result {
    margin: 0.75rem 0 0.25rem;
  }
  .hint {
    font-size: 0.8rem;
    color: var(--muted);
    margin: 0 0 0.75rem;
  }
  .error {
    color: #9b1c15;
    font-size: 0.85rem;
  }
  .buttons {
    display: flex;
    gap: 0.5rem;
  }
  .spacer {
    flex: 1;
  }
  .danger {
    color: #9b1c15;
  }
  select {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    padding: 0.3rem;
  }
</style>
