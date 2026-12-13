<script lang="ts">
  /**
   * Durchsicht eines Pakets, Schritt 2: die Vorschläge zu einer Person (oder
   * Familie). Neue Personen erscheinen als eine kompakte Zeile, vorhandene als
   * einklappbare Karte mit je einer Zeile pro Angabe.
   */
  import type { Decision, ProposalGroup, ProposalItem } from "@stemmly/gedcom-core";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import EqualNot from "@lucide/svelte/icons/equal-not";
  import PanelRightOpen from "@lucide/svelte/icons/panel-right-open";
  import { app } from "../state.svelte";
  import { exchange } from "../exchange.svelte";
  import { i18n } from "../i18n.svelte";

  let {
    group,
    decisions,
    decide,
    open = true,
    ontoggle,
    disabled = false,
  }: {
    group: ProposalGroup;
    /** Vom Nutzer geänderte Entscheidungen; alles andere gilt wie vorbelegt. */
    decisions: Record<string, Decision>;
    decide: (id: string, decision: Decision) => void;
    /** Ob die Angaben einer vorhandenen Person sichtbar sind. */
    open?: boolean;
    ontoggle?: () => void;
    disabled?: boolean;
  } = $props();

  const uid = $props.id();
  const t = $derived(i18n.t.exchangeReceive);
  const MAX_THUMBS = 3;

  const decisionOf = (item: ProposalItem): Decision => decisions[item.id] ?? item.decision;
  const chosen = $derived(group.items.reduce((sum, item) => sum + (decisionOf(item) !== "reject" ? 1 : 0), 0));
  const title = $derived(group.title || i18n.t.common.unknown);

  function photoAlt(item: ProposalItem): string {
    const what = item.kind === "media" ? item.theirs : item.kind === "person" ? title : `${item.label}, ${title}`;
    return t.photoAlt(what);
  }
</script>

{#snippet thumbs(item: ProposalItem)}
  {#if item.mediaFiles.length > 0}
    <span class="thumbs">
      {#each item.mediaFiles.slice(0, MAX_THUMBS) as file (file)}
        {@const src = exchange.mediaPreview(file)}
        {#if src}<img {src} alt={photoAlt(item)} loading="lazy" />{/if}
      {/each}
      {#if item.mediaFiles.length > MAX_THUMBS}
        <span class="more-thumbs" title={t.morePhotos(item.mediaFiles.length - MAX_THUMBS)}>
          <span aria-hidden="true">+{item.mediaFiles.length - MAX_THUMBS}</span>
          <span class="sr-only">{t.morePhotos(item.mediaFiles.length - MAX_THUMBS)}</span>
        </span>
      {/if}
    </span>
  {/if}
{/snippet}

{#snippet entry(item: ProposalItem)}
  {@const decision = decisionOf(item)}
  {#if item.conflict}
    <li class="item conflict" data-item={item.id}>
      <fieldset>
        <legend>
          <span class="ilabel">{item.label}</span>
          <span class="tag"><EqualNot size={13} />{t.conflictTag}</span>
        </legend>
        <div class="sides">
          <label class="side" class:on={decision === "reject"}>
            <span class="cap">{t.yours}</span>
            <span class="val">{item.mine || "–"}</span>
            <span class="choice">
              <input
                type="radio"
                name="{uid}-{item.id}"
                data-decision="reject"
                checked={decision === "reject"}
                onchange={() => decide(item.id, "reject")}
                {disabled}
              />
              {t.keepMine}
            </span>
          </label>
          <label class="side" class:on={decision === "accept"}>
            <span class="cap">{t.theirs}</span>
            <span class="val">{item.theirs || "–"}</span>
            <span class="choice">
              <input
                type="radio"
                name="{uid}-{item.id}"
                data-decision="accept"
                checked={decision === "accept"}
                onchange={() => decide(item.id, "accept")}
                {disabled}
              />
              {t.takeTheirs}
            </span>
            {@render thumbs(item)}
          </label>
        </div>
        {#if item.kind === "event"}
          <label class="both" class:on={decision === "both"}>
            <input
              type="radio"
              name="{uid}-{item.id}"
              data-decision="both"
              checked={decision === "both"}
              onchange={() => decide(item.id, "both")}
              {disabled}
            />
            {t.keepBoth}
          </label>
        {/if}
      </fieldset>
    </li>
  {:else}
    <li class="item" class:off={decision === "reject"} data-item={item.id}>
      <label class="pick" class:person={item.kind === "person"}>
        <input
          type="checkbox"
          checked={decision !== "reject"}
          onchange={(e) => decide(item.id, e.currentTarget.checked ? "accept" : "reject")}
          {disabled}
        />
        {#if item.kind === "person"}
          <span class="who">
            <strong>{title}</strong>
            <span class="sr-only">({item.label})</span>
            {#if item.theirs || group.subtitle}<span class="facts">{item.theirs || group.subtitle}</span>{/if}
            {#if group.relations.length > 0}<span class="relations">{group.relations.join(" · ")}</span>{/if}
          </span>
        {:else}
          <span class="ilabel">{item.label}</span>
          <span class="ivalue">
            {item.theirs}
            {#if item.mine}<span class="previous">{t.previously(item.mine)}</span>{/if}
          </span>
        {/if}
      </label>
      {@render thumbs(item)}
    </li>
  {/if}
{/snippet}

{#if group.isNew}
  <li class="group new" data-group={group.id}>
    <ul class="items">
      {#each group.items as item (item.id)}{@render entry(item)}{/each}
    </ul>
  </li>
{:else}
  <li class="group card" data-group={group.id}>
    <div class="ghead">
      <button class="ghost toggle" aria-expanded={open} onclick={() => ontoggle?.()}>
        {#if open}<ChevronDown size={16} />{:else}<ChevronRight size={16} />{/if}
        <span class="gname">{title}</span>
      </button>
      {#if group.subtitle}<span class="years">{group.subtitle}</span>{/if}
      {#if group.kind === "family"}<span class="tag plain">{t.familyTag}</span>{/if}
      <span class="spacer"></span>
      <span class="gcount">{t.groupSelected(chosen, group.items.length)}</span>
      {#if group.kind === "person" && group.local}
        {@const local = group.local}
        <button class="ghost show" onclick={() => app.show(local)}><PanelRightOpen size={16} />{t.showInTree}</button>
      {/if}
    </div>
    {#if open}
      <ul class="items">
        {#each group.items as item (item.id)}{@render entry(item)}{/each}
      </ul>
    {/if}
  </li>
{/if}

<style>
  .group {
    list-style: none;
  }
  .group.card {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-1);
  }
  .group.new:not(:first-child) {
    border-top: 1px solid var(--border);
  }
  .ghead {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    flex-wrap: wrap;
    padding: var(--sp-1) var(--sp-2) var(--sp-1) var(--sp-1);
  }
  .toggle {
    padding: var(--sp-1) var(--sp-2);
    min-width: 0;
  }
  .gname {
    font-weight: 600;
    font-size: var(--fs-lg);
    overflow-wrap: anywhere;
    text-align: left;
  }
  .years,
  .gcount {
    color: var(--muted);
    font-size: var(--fs-sm);
    white-space: nowrap;
  }
  .show {
    font-size: var(--fs-sm);
    padding: var(--sp-1) var(--sp-2);
  }
  .spacer {
    flex: 1;
  }
  .items {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .card .items {
    border-top: 1px solid var(--border);
  }
  .item {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-3);
    padding: var(--sp-2) var(--sp-3);
  }
  .card .item + .item {
    border-top: 1px solid var(--border);
  }
  .pick {
    flex: 1;
    min-width: 0;
    display: grid;
    grid-template-columns: auto minmax(5rem, 9rem) minmax(0, 1fr);
    gap: var(--sp-1) var(--sp-3);
    align-items: baseline;
    cursor: pointer;
  }
  .pick.person {
    grid-template-columns: auto minmax(0, 1fr);
  }
  .pick input {
    align-self: start;
    margin: 0.2rem 0 0;
  }
  .ilabel {
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .ivalue,
  .val {
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .previous {
    display: block;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .who {
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .who strong {
    font-size: var(--fs-lg);
  }
  .relations {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  /* abgewählt: zusätzlich zum leeren Kästchen zurückgenommen */
  .item.off .ivalue,
  .item.off .who,
  .item.off .thumbs {
    opacity: 0.6;
  }
  .thumbs {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    flex-shrink: 0;
  }
  .thumbs img {
    width: 3rem;
    height: 3rem;
    object-fit: cover;
    border-radius: var(--r-sm);
    border: 1px solid var(--border);
    background: var(--panel-2);
  }
  .more-thumbs {
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  /* Abweichung: beide Angaben nebeneinander, die Wahl steht an der jeweiligen Seite */
  .conflict {
    background: var(--warn-soft);
  }
  .card .conflict:last-child {
    border-radius: 0 0 var(--r-lg) var(--r-lg);
  }
  fieldset {
    flex: 1;
    min-width: 0;
    border: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  legend {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    padding: 0 0 var(--sp-2);
  }
  .conflict .ilabel {
    color: var(--text);
    font-weight: 600;
  }
  .tag {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    padding: 0 var(--sp-2);
    font-size: var(--fs-xs);
    font-weight: 600;
    color: var(--warn-text);
    border: 1px solid var(--warn-border);
    border-radius: var(--r-sm);
    background: var(--panel);
    white-space: nowrap;
  }
  .tag.plain {
    color: var(--muted);
    border-color: var(--border);
    background: var(--panel-2);
    font-weight: 400;
  }
  .sides {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--sp-2);
  }
  .side {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-2) var(--sp-3);
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    cursor: pointer;
  }
  .side.on,
  .both.on {
    border-color: var(--accent-text);
    box-shadow: inset 0 0 0 1px var(--accent-text);
  }
  .cap {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .val {
    flex: 1;
    font-size: var(--fs-lg);
  }
  .choice,
  .both {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .choice {
    margin-top: var(--sp-1);
    padding-top: var(--sp-2);
    border-top: 1px solid var(--border);
  }
  .both {
    align-self: flex-start;
    padding: var(--sp-1) var(--sp-3);
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    cursor: pointer;
  }
  .choice input,
  .both input {
    margin: 0;
  }
</style>
