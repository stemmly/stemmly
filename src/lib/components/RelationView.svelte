<script lang="ts">
  /**
   * Verwandtschaftsrechner: „Wie ist B mit A verwandt?" mit Diagramm über
   * den gemeinsamen Vorfahren (bzw. über den Partner oder als Kette).
   */
  import { app } from "../state.svelte";
  import { lifespanOf, nameOf, relationship, sexOf, type GedcomNode, type StepKind } from "@stemmly/gedcom-core";
  import PersonPicker from "./PersonPicker.svelte";
  import { i18n } from "../i18n.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import ArrowLeftRight from "@lucide/svelte/icons/arrow-left-right";
  import ArrowRight from "@lucide/svelte/icons/arrow-right";
  import Waypoints from "@lucide/svelte/icons/waypoints";

  let picking = $state<"A" | "B" | null>(null);

  $effect(() => {
    if (app.relationA || !app.model) return;
    // Bezugsperson vorbelegen – außer sie ist schon Person B
    const home = app.homeXref();
    if (home !== app.relationB) app.relationA = home;
  });

  const a = $derived(app.model?.individual(app.relationA ?? undefined));
  const b = $derived(app.model?.individual(app.relationB ?? undefined));
  const rel = $derived(app.model && a && b ? relationship(app.model, a.xref!, b.xref!) : null);

  const STEP: Record<StepKind, string> = $derived(i18n.t.relationView.steps);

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
      <div class="link" aria-hidden="true"></div>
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

{#snippet pick(which: "A" | "B", p: GedcomNode | undefined, primary: boolean)}
  <div class="pick">
    <span class="label">{which === "A" ? i18n.t.relationView.personA : i18n.t.relationView.personB}</span>
    {#if p}
      {@render card(p.xref!, true)}
      <button class="ghost" onclick={() => (picking = which)}>{i18n.t.common.change}</button>
    {:else}
      <button class:primary onclick={() => (picking = which)}>{i18n.t.relationView.pickPerson}</button>
    {/if}
  </div>
{/snippet}

<div class="relation">
  <div class="pickers">
    {@render pick("A", a, !a)}
    <button class="ghost icon swap" onclick={swap} title={i18n.t.relationView.swap} aria-label={i18n.t.relationView.swap} disabled={!a || !b}>
      <ArrowLeftRight size={18} />
    </button>
    {@render pick("B", b, !!a && !b)}
  </div>

  {#if rel && a && b}
    <section class="outcome">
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
        <p class="note">
          {i18n.t.relationView.social(rel.pedigree)}
        </p>
      {/if}
      {#if rel.blood}
        <p class="note">
          {i18n.t.relationView.commonAncestors(
            rel.blood.ancestors.length,
            rel.blood.ancestors.map((x) => nameOf(person(x)).full).join(" & "),
            rel.blood.up,
            rel.blood.down,
          )}
        </p>
      {/if}
    </section>

    {#if diagram}
      <div class="diagram">
        <div class="ancestors">
          {#each diagram.ancestors as x, i (x)}
            {#if i > 0}<span class="ring">∞</span>{/if}
            {@render card(x, x === app.relationA || x === app.relationB)}
          {/each}
        </div>
        {#if diagram.left.length > 0 && diagram.right.length > 0}
          <div class="link" aria-hidden="true"></div>
        {/if}
        <div class="columns" class:two={diagram.left.length > 0 && diagram.right.length > 0}>
          {#if diagram.left.length > 0}{@render column(diagram.left, diagram.spouseLeft)}{/if}
          {#if diagram.right.length > 0}{@render column(diagram.right, diagram.spouseRight)}{/if}
        </div>
      </div>
    {:else if rel.kind === "path" && rel.path}
      <div class="chain">
        {#each rel.path as step, i (step.xref)}
          {#if i > 0}
            <span class="arrow">
              <small>{STEP[step.via!]}</small>
              <ArrowRight size={16} />
            </span>
          {/if}
          {@render card(step.xref, i === 0 || i === rel.path.length - 1)}
        {/each}
      </div>
    {:else if rel.kind === "spouse"}
      <div class="chain">
        {@render card(a.xref!, true)}<span class="ring">∞</span>{@render card(b.xref!, true)}
      </div>
    {/if}
  {:else}
    <EmptyState
      icon={Waypoints}
      title={i18n.t.relationView.emptyTitle}
      text={a && !b ? i18n.t.relationView.pickHint(nameOf(a).full) : i18n.t.relationView.emptyText}
    />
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
    padding: 1rem 1.5rem 1.5rem;
  }
  .pickers {
    display: flex;
    align-items: center;
    gap: 0.75rem 1rem;
    flex-wrap: wrap;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    padding: 0.75rem 1rem;
  }
  .pick {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .label {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .outcome {
    margin-top: 1.5rem;
  }
  .result {
    font-size: var(--fs-lg);
    margin: 0 0 0.25rem;
    line-height: 1.6;
  }
  .label-big {
    color: var(--accent-text);
    font-size: var(--fs-xl);
  }
  .note {
    margin: 0.25rem 0 0;
    color: var(--muted);
  }
  .card {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    gap: 0;
    min-width: 11rem;
    padding: 0.5rem 0.75rem;
    border-radius: var(--r-md);
    border: 1.5px solid var(--neutral-border);
    background: var(--neutral);
  }
  .card:hover:not(:disabled) {
    background: var(--neutral);
    border-color: var(--border-strong);
    box-shadow: var(--shadow-1);
  }
  .card.m,
  .card.m:hover:not(:disabled) {
    background: var(--male);
    border-color: var(--male-border);
  }
  .card.f,
  .card.f:hover:not(:disabled) {
    background: var(--female);
    border-color: var(--female-border);
  }
  .card.u,
  .card.u:hover:not(:disabled) {
    background: var(--unknown);
    border: 1.5px dashed var(--unknown-border);
  }
  .card.highlight,
  .card.highlight:hover:not(:disabled) {
    box-shadow: 0 0 0 3px var(--accent-text);
  }
  .card .name {
    font-weight: 600;
  }
  .card .years {
    color: var(--muted);
    font-size: var(--fs-sm);
    min-height: 1.2em;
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
    font-size: var(--fs-lg);
  }
  .arrow {
    display: inline-flex;
    flex-direction: column;
    align-items: center;
    color: var(--muted);
    white-space: nowrap;
  }
  .arrow small {
    font-size: var(--fs-xs);
  }
  /* zwei Linien: gleich breite Spalten, oben durch einen Querbalken verbunden */
  .columns {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 3rem;
    justify-content: center;
    position: relative;
  }
  .columns.two::before {
    content: "";
    position: absolute;
    top: 0;
    left: calc((100% - 3rem) / 4);
    right: calc((100% - 3rem) / 4);
    border-top: 1.5px solid var(--line);
  }
  .column {
    display: flex;
    flex-direction: column;
    align-items: center;
  }
  .link {
    width: 0;
    height: 1.25rem;
    border-left: 1.5px solid var(--line);
  }
</style>
