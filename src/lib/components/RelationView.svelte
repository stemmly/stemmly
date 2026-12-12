<script lang="ts">
  /**
   * Verwandtschaftsrechner: „Wie ist B mit A verwandt?" mit Diagramm über
   * den gemeinsamen Vorfahren (bzw. über den Partner oder als Kette).
   */
  import { app } from "../state.svelte";
  import { lifespanOf, nameOf, relationship, sexOf, type GedcomNode, type StepKind } from "@stemmly/gedcom-core";
  import PersonPicker from "./PersonPicker.svelte";
  import { i18n } from "../i18n.svelte";

  let picking = $state<"A" | "B" | null>(null);

  $effect(() => {
    if (!app.relationA && app.model) app.relationA = app.homeXref();
  });

  const a = $derived(app.model?.individual(app.relationA ?? undefined));
  const b = $derived(app.model?.individual(app.relationB ?? undefined));
  const rel = $derived(app.model && a && b ? relationship(app.model, a.xref!, b.xref!) : null);

  const STEP: Record<StepKind, string> = i18n.t.relationView.steps;

  function person(x: string): GedcomNode {
    return app.model!.individual(x)!;
  }

  function swap() {
    [app.relationA, app.relationB] = [app.relationB, app.relationA];
  }

  /** Spalten (von oben = Vorfahr nach unten) für das Diagramm. */
  const diagram = $derived.by(() => {
    if (!rel) return null;
    const blood = rel.blood ?? rel.via?.blood;
    if (!blood) return null;
    // Pfade enden beim Vorfahren → umdrehen und Vorfahren selbst weglassen
    const left = blood.pathA.slice(0, -1).reverse();
    const right = blood.pathB.slice(0, -1).reverse();
    return {
      ancestors: blood.ancestors,
      left,
      right,
      // Angeheiratete Person neben dem jeweiligen Spaltenende
      spouseLeft: rel.via?.spouseOf === "A" ? app.relationA : null,
      spouseRight: rel.via?.spouseOf === "B" ? app.relationB : null,
    };
  });
</script>

{#snippet card(x: string, highlight = false)}
  {@const p = person(x)}
  <button class="card {sexOf(p) === 'M' ? 'm' : sexOf(p) === 'F' ? 'f' : sexOf(p) === 'U' ? 'u' : 'n'}" class:highlight onclick={() => app.show(x)}>
    <span class="name">{nameOf(p).full}</span>
    <span class="years">{lifespanOf(p)}</span>
  </button>
{/snippet}

{#snippet column(xs: string[], spouse: string | null)}
  <div class="column">
    {#each xs as x, i (x)}
      <div class="link">│</div>
      {#if i === xs.length - 1 && spouse}
        <div class="couple">
          {@render card(x, x === app.relationA || x === app.relationB)}
          <span class="ring">∞</span>
          {@render card(spouse, true)}
        </div>
      {:else}
        {@render card(x, x === app.relationA || x === app.relationB)}
      {/if}
    {/each}
  </div>
{/snippet}

<div class="relation">
  <div class="pickers">
    <div class="pick">
      <span class="label">{i18n.t.relationView.personA}</span>
      {#if a}{@render card(a.xref!, true)}{/if}
      <button onclick={() => (picking = "A")}>{i18n.t.common.change}</button>
    </div>
    <button class="swap" onclick={swap} title={i18n.t.relationView.swap} disabled={!b}>⇄</button>
    <div class="pick">
      <span class="label">{i18n.t.relationView.personB}</span>
      {#if b}
        {@render card(b.xref!, true)}
        <button onclick={() => (picking = "B")}>{i18n.t.common.change}</button>
      {:else}
        <button class="primary" onclick={() => (picking = "B")}>{i18n.t.relationView.pickPerson}</button>
      {/if}
    </div>
  </div>

  {#if rel && a && b}
    <p class="result">
      <strong>{nameOf(b).full}</strong>
      {#if rel.kind === "path"}
        {i18n.t.relationView.resultChain(nameOf(a).full)}<br /><strong class="label-big">{rel.label}</strong>
      {:else if rel.kind === "none" || rel.kind === "self"}
        {i18n.t.relationView.resultIs} <strong class="label-big">{rel.label}</strong>
      {:else}
        {i18n.t.relationView.resultBefore(nameOf(a).full)} <strong class="label-big">{rel.label}</strong>{i18n.t.relationView.resultAfter(nameOf(a).full)}
      {/if}
    </p>
    {#if rel.kind === "social"}
      <p class="muted">
        {i18n.t.relationView.social(rel.pedigree)}
      </p>
    {/if}
    {#if rel.blood}
      <p class="muted">
        {i18n.t.relationView.commonAncestors(
          rel.blood.ancestors.length,
          rel.blood.ancestors.map((x) => nameOf(person(x)).full).join(" & "),
          rel.blood.up,
          rel.blood.down,
        )}
      </p>
    {/if}

    {#if diagram}
      <div class="diagram">
        <div class="ancestors">
          {#each diagram.ancestors as x, i (x)}
            {#if i > 0}<span class="ring">∞</span>{/if}
            {@render card(x, x === app.relationA || x === app.relationB)}
          {/each}
        </div>
        <div class="columns">
          {#if diagram.left.length > 0}{@render column(diagram.left, diagram.spouseLeft)}{/if}
          {#if diagram.right.length > 0}{@render column(diagram.right, diagram.spouseRight)}{/if}
        </div>
      </div>
    {:else if rel.kind === "path" && rel.path}
      <div class="chain">
        {#each rel.path as step, i (step.xref)}
          {#if i > 0}<span class="arrow">→ <small>{STEP[step.via!]}</small> →</span>{/if}
          {@render card(step.xref, i === 0 || i === rel.path.length - 1)}
        {/each}
      </div>
    {:else if rel.kind === "spouse"}
      <div class="chain">
        {@render card(a.xref!, true)}<span class="ring">∞</span>{@render card(b.xref!, true)}
      </div>
    {/if}
  {:else if !b}
    <p class="muted">{i18n.t.relationView.pickHint(a ? nameOf(a).full : i18n.t.relationView.personA)}</p>
  {/if}
</div>

{#if picking}
  <PersonPicker
    title={picking === "A" ? i18n.t.relationView.pickA : i18n.t.relationView.pickB}
    allowCreate={false}
    onpick={(x) => {
      if (picking === "A") app.relationA = x;
      else app.relationB = x;
      picking = null;
    }}
    oncancel={() => (picking = null)}
  />
{/if}

<style>
  .relation {
    height: 100%;
    overflow: auto;
    padding: 1rem 1.5rem;
  }
  .pickers {
    display: flex;
    align-items: center;
    gap: 1rem;
    flex-wrap: wrap;
  }
  .pick {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .label {
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
  }
  .swap {
    font-size: 1.1rem;
  }
  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .result {
    font-size: 1.15rem;
    margin: 1.25rem 0 0.25rem;
    line-height: 1.6;
  }
  .label-big {
    color: var(--accent);
    font-size: 1.3rem;
  }
  .muted {
    color: var(--muted);
    font-size: 0.9rem;
  }
  .card {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    min-width: 11rem;
    padding: 0.45rem 0.8rem;
    border-radius: 8px;
    border: 1.5px solid var(--neutral-border);
    background: var(--neutral);
  }
  .card.m {
    background: var(--male);
    border-color: var(--male-border);
  }
  .card.u {
    background: var(--unknown);
    border: 1px dashed var(--unknown-border);
  }

  .card.f {
    background: var(--female);
    border-color: var(--female-border);
  }
  .card.highlight {
    box-shadow: 0 0 0 3px var(--accent);
  }
  .card .name {
    font-weight: 600;
    font-size: 0.9rem;
  }
  .card .years {
    color: var(--muted);
    font-size: 0.8rem;
  }
  .diagram {
    margin-top: 1.5rem;
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .ancestors,
  .couple,
  .chain {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .chain {
    margin-top: 1.5rem;
  }
  .ring {
    color: var(--muted);
    font-size: 1.1rem;
  }
  .arrow {
    color: var(--muted);
    white-space: nowrap;
  }
  .columns {
    display: flex;
    gap: 3rem;
    justify-content: center;
  }
  .column {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .link {
    color: var(--neutral-border);
    line-height: 1.2;
    font-size: 1.2rem;
  }
</style>
