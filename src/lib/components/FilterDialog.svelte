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
  import Dialog from "./ui/Dialog.svelte";
  import Plus from "@lucide/svelte/icons/plus";
  import X from "@lucide/svelte/icons/x";
  import Trash from "@lucide/svelte/icons/trash";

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

  const uid = $props.id();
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

<Dialog title={isNew ? i18n.t.filterDialog.titleNew : i18n.t.filterDialog.titleEdit} size="lg" onclose={() => onClose()}>
  <div class="row">
    <div class="field grow">
      <label for="{uid}-name">{i18n.t.filterDialog.nameLabel}</label>
      <input id="{uid}-name" class="fname" type="text" placeholder={i18n.t.filterDialog.namePlaceholder} bind:value={draft.name} />
    </div>
    <div class="field">
      <label for="{uid}-match">{i18n.t.filterDialog.matchLabel}</label>
      <select id="{uid}-match" bind:value={draft.match} title={i18n.t.filterDialog.matchTitle}>
        <option value="all">{i18n.t.filterDialog.matchAll}</option>
        <option value="any">{i18n.t.filterDialog.matchAny}</option>
      </select>
    </div>
  </div>

  <div class="rules">
    <h3>{i18n.t.filterDialog.rulesLabel}</h3>
    <ul>
      {#each draft.rules as rule, i (i)}
        <li>
          <label class="not" title={i18n.t.filterDialog.notTitle}><input type="checkbox" bind:checked={rule.not} /> {i18n.t.filterDialog.not}</label>
          <select class="type" value={rule.type} aria-label={i18n.t.filterDialog.ruleType} onchange={(e) => setType(i, e.currentTarget.value as FilterRuleType)}>
            {#each TYPES as t (t)}<option value={t}>{filterRuleLabels()[t]}</option>{/each}
          </select>
          <span class="params">
            {#if rule.type === "name"}
              <input type="text" placeholder={i18n.t.common.name} aria-label={i18n.t.common.name} bind:value={rule.text} />
              <label class="small"><input type="checkbox" bind:checked={rule.phonetic} /> {i18n.t.filterDialog.phonetic}</label>
            {:else if rule.type === "place"}
              <input type="text" placeholder={i18n.t.common.place} aria-label={i18n.t.common.place} bind:value={rule.text} />
            {:else if rule.type === "sex"}
              <select bind:value={rule.sex} aria-label={filterRuleLabels()[rule.type]}>
                <option value="F">{i18n.t.filterDialog.sexFemale}</option>
                <option value="M">{i18n.t.filterDialog.sexMale}</option>
                <option value="U">{i18n.t.filterDialog.sexUnknown}</option>
                <option value="none">{i18n.t.filterDialog.sexNone}</option>
              </select>
            {:else if rule.type === "born" || rule.type === "died" || rule.type === "lived"}
              <input
                class="year"
                type="number"
                placeholder={i18n.t.filterDialog.from}
                aria-label={i18n.t.filterDialog.fromYear}
                value={rule.from ?? ""}
                onchange={(e) => (rule.from = num(e.currentTarget.value))}
              />
              <span class="small">{i18n.t.filterDialog.and}</span>
              <input
                class="year"
                type="number"
                placeholder={i18n.t.filterDialog.to}
                aria-label={i18n.t.filterDialog.toYear}
                value={rule.to ?? ""}
                onchange={(e) => (rule.to = num(e.currentTarget.value))}
              />
            {:else if rule.type === "event"}
              <select bind:value={rule.tag} aria-label={filterRuleLabels()[rule.type]}>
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
                  aria-label={i18n.t.filterDialog.generationsTitle}
                  value={rule.generations ?? ""}
                  onchange={(e) => (rule.generations = num(e.currentTarget.value) || undefined)}
                />
                <span class="small">{i18n.t.filterDialog.generationsShort}</span>
              {/if}
            {:else if rule.type === "quality"}
              <select bind:value={rule.below} aria-label={filterRuleLabels()[rule.type]}>
                {#each [1, 2, 3] as q (q)}<option value={q}>{q} – {qualityLabels()[String(q)]?.label ?? ""}</option>{/each}
              </select>
            {:else if rule.type === "changedSince"}
              <input type="date" bind:value={rule.date} aria-label={filterRuleLabels()[rule.type]} />
            {:else if rule.type === "tag"}
              {#if tags.defs.length}
                <select bind:value={rule.tag} aria-label={filterRuleLabels()[rule.type]}>
                  {#each tags.defs as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
                </select>
              {:else}<span class="small">{i18n.t.filterDialog.noTags}</span>{/if}
            {/if}
          </span>
          <button
            class="ghost icon"
            title={i18n.t.filterDialog.removeRule}
            aria-label={i18n.t.filterDialog.removeRule}
            onclick={() => draft.rules.splice(i, 1)}
          >
            <X size={16} />
          </button>
        </li>
      {/each}
    </ul>
    <button class="add" onclick={() => draft.rules.push(defaults("name"))}><Plus size={16} />{i18n.t.filterDialog.addRule}</button>
  </div>

  <div class="summary">
    <p class="result" aria-live="polite"><strong>{count}</strong> {i18n.t.filterDialog.ofTotal(total)}</p>
    <p class="hint">
      {treeSettings.shared ? i18n.t.filterDialog.hintShared : i18n.t.filterDialog.hintOwn}
      {i18n.t.filterDialog.hintRules}
    </p>
  </div>
  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#snippet footer()}
    {#if !isNew}<button class="danger" onclick={removeFilter}><Trash size={16} />{i18n.t.filterDialog.deleteFilter}</button>{/if}
    <span class="spacer"></span>
    <button onclick={() => onClose()}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={saveAndApply}>{i18n.t.filterDialog.saveAndApply}</button>
  {/snippet}
</Dialog>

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
  .row {
    display: flex;
    gap: 0.75rem;
    align-items: flex-end;
    flex-wrap: wrap;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .field.grow {
    flex: 1;
    min-width: 14rem;
  }
  .field label {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  h3 {
    margin: 0;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  ul {
    list-style: none;
    margin: 0.25rem 0 0.5rem;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--border);
  }
  .type {
    width: 13rem;
    flex-shrink: 0;
  }
  .params {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.5rem;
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
    font-size: var(--fs-sm);
    color: var(--muted);
    white-space: nowrap;
  }
  .summary {
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  .result {
    margin: 0;
  }
  .result strong {
    font-size: var(--fs-lg);
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--muted);
    margin: 0.25rem 0 0;
  }
  .error {
    margin: 0;
    color: var(--danger-text);
    font-size: var(--fs-sm);
  }
</style>
