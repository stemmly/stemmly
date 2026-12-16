<script lang="ts">
  /**
   * Durchsicht eines geöffneten Pakets (Zuordnung, Vorschau, Übernehmen):
   * Kopf mit Absender und Zahlen, Schritt 1 „Wer ist wer?“ (nur bei offenen
   * Fragen), Schritt 2 mit jeder Angabe einzeln, Fußleiste mit der Hauptaktion.
   */
  import { tick, untrack } from "svelte";
  import type { Decision, ProposalGroup } from "@stemmly/gedcom-core";
  import Check from "@lucide/svelte/icons/check";
  import CheckCheck from "@lucide/svelte/icons/check-check";
  import ChevronsDownUp from "@lucide/svelte/icons/chevrons-down-up";
  import ChevronsUpDown from "@lucide/svelte/icons/chevrons-up-down";
  import CircleCheck from "@lucide/svelte/icons/circle-check";
  import EqualNot from "@lucide/svelte/icons/equal-not";
  import Info from "@lucide/svelte/icons/info";
  import ListPlus from "@lucide/svelte/icons/list-plus";
  import ListX from "@lucide/svelte/icons/list-x";
  import OctagonX from "@lucide/svelte/icons/octagon-x";
  import PackageOpen from "@lucide/svelte/icons/package-open";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import SearchX from "@lucide/svelte/icons/search-x";
  import TriangleExclamationPoint from "@lucide/svelte/icons/triangle-exclamation-point";
  import UserPlus from "@lucide/svelte/icons/user-plus";
  import { app } from "../state.svelte";
  import { exchange } from "../exchange.svelte";
  import { i18n } from "../i18n.svelte";
  import { ask } from "../platform";
  import { errorText } from "../platform/desktop";
  import EmptyState from "./ui/EmptyState.svelte";
  import ExchangeReviewGroup from "./ExchangeReviewGroup.svelte";
  import ExchangeReviewQuestion from "./ExchangeReviewQuestion.svelte";

  type SectionId = "new" | "additions" | "conflicts";

  /** So viele Einträge je Abschnitt auf einmal (große Pakete bleiben flüssig). */
  const PAGE = 60;
  /** Bis zu so vielen vorhandenen Personen sind die Karten von selbst aufgeklappt. */
  const AUTO_OPEN = 30;
  /** Ab so vielen Personen erscheint das Filterfeld. */
  const FILTER_FROM = 15;
  /**
   * Reihenfolge der Abschnitte: zuerst, was eine Entscheidung braucht, dann die
   * Ergänzungen bei bekannten Personen, zuletzt die (oft lange) Liste der neuen.
   */
  const SECTION_ORDER: SectionId[] = ["conflicts", "additions", "new"];
  /** So viele Fragen stehen höchstens gleichzeitig da. */
  const MAX_QUESTIONS = 5;

  const uid = $props.id();
  const t = $derived(i18n.t.exchangeReceive);
  const incoming = $derived(exchange.incoming);
  const plan = $derived(incoming?.plan ?? null);
  const questions = $derived(exchange.questions);
  const sender = $derived(incoming?.pkg.manifest.sender.name.trim() ?? "");
  const message = $derived(incoming?.pkg.manifest.message?.trim() ?? "");
  const created = $derived.by(() => {
    const date = new Date(incoming?.pkg.manifest.created ?? "");
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString(i18n.intl, { dateStyle: "long" });
  });

  /** Zeile unter dem Titel: Datum und, was das Paket nicht berührt. */
  const meta = $derived([created ? t.created(created) : "", plan && plan.unchanged > 0 ? t.statUnchanged(plan.unchanged) : ""].filter(Boolean).join(" · "));

  /** Vom Nutzer geänderte Entscheidungen; alles andere gilt wie vorbelegt (`item.decision`). */
  let overrides = $state<Record<string, Decision>>({});
  /** Von Hand auf- oder zugeklappte Karten. */
  let opened = $state<Record<string, boolean>>({});
  /** „Alle aufklappen/einklappen“; null = von selbst (nach Größe des Pakets). */
  let openAll = $state<boolean | null>(null);
  let filter = $state("");
  let limits = $state<Record<SectionId, number>>({ new: PAGE, additions: PAGE, conflicts: PAGE });
  /** Beantwortete Fragen (für „Frage 3 von 5“ und die Rückfrage beim Abbrechen). */
  let answered = $state(0);
  let error = $state("");
  let root = $state<HTMLElement>();

  // Eine neue Vorschau (nach einer Antwort oder „neu berechnen“) hat neue
  // Vorschläge: Die Entscheidungen beginnen wieder bei der Vorbelegung.
  $effect.pre(() => {
    void plan;
    untrack(() => {
      overrides = {};
      opened = {};
      openAll = null;
      filter = "";
      limits = { new: PAGE, additions: PAGE, conflicts: PAGE };
      error = "";
    });
  });
  // Ein anderes Paket: auch die Fragen zählen von vorn.
  const pkg = $derived(incoming?.pkg);
  $effect.pre(() => {
    void pkg;
    untrack(() => (answered = 0));
  });

  const entries = $derived(
    (plan?.groups ?? []).map((group) => ({
      group,
      key: group.title.toLocaleLowerCase(),
      section: (group.isNew ? "new" : group.items.some((item) => item.conflict) ? "conflicts" : "additions") as SectionId,
    })),
  );
  const items = $derived(entries.flatMap((entry) => entry.group.items));
  const needle = $derived(filter.trim().toLocaleLowerCase());
  const visible = $derived(needle ? entries.filter((entry) => entry.key.includes(needle)) : entries);
  const sections = $derived(
    SECTION_ORDER.map((id) => ({ id, groups: visible.filter((entry) => entry.section === id).map((entry) => entry.group) }))
      .filter((section) => section.groups.length > 0),
  );
  const sectionText = $derived({
    new: { icon: UserPlus, title: t.sectionNew, hint: t.sectionNewHint },
    additions: { icon: ListPlus, title: t.sectionAdditions, hint: t.sectionAdditionsHint },
    conflicts: { icon: EqualNot, title: t.sectionConflicts, hint: t.sectionConflictsHint },
  });

  /** Karten vorhandener Personen (nur sie lassen sich einklappen). */
  const cards = $derived(visible.reduce((sum, entry) => sum + (entry.section === "new" ? 0 : 1), 0));
  /** Karten mit Abweichungen: von selbst offen, weil sie eine Entscheidung brauchen. */
  const conflictIds = $derived(new Set(entries.filter((entry) => entry.section === "conflicts").map((entry) => entry.group.id)));
  const isOpen = (group: ProposalGroup) => opened[group.id] ?? openAll ?? (cards <= AUTO_OPEN || conflictIds.has(group.id));

  const total = $derived(items.length);
  const selected = $derived(items.reduce((sum, item) => sum + ((overrides[item.id] ?? item.decision) !== "reject" ? 1 : 0), 0));

  /** Warum sich gerade nichts übernehmen lässt (leer = es geht). */
  const blocked = $derived(
    !app.canEdit ? i18n.t.exchangeCommon.readOnly : questions.length > 0 ? t.answerFirst : exchange.stale ? t.refreshFirst : "",
  );
  const canApply = $derived(!!plan && !blocked && selected > 0 && !exchange.busy);

  function decide(id: string, decision: Decision) {
    overrides[id] = decision;
  }

  /** Sammelaktionen gelten für das, was der Filter übrig lässt (ohne Filter: für alles). */
  function decideAll(decision: Decision, includeConflicts: boolean) {
    const next = { ...overrides };
    for (const entry of visible) {
      for (const item of entry.group.items) if (includeConflicts || !item.conflict) next[item.id] = decision;
    }
    overrides = next;
  }
  const acceptAll = () => decideAll("accept", false);
  const rejectAll = () => decideAll("reject", true);

  function toggleAll() {
    openAll = openAll !== true;
    opened = {};
  }

  async function answer(xref: string, local: string | null) {
    exchange.answer(xref, local);
    answered += 1;
    // Tastatur: weiter zur nächsten Frage bzw. zur Vorschau
    await tick();
    (root?.querySelector<HTMLElement>("[data-question]") ?? root?.querySelector<HTMLElement>("[data-focus='preview']"))?.focus();
  }

  function refresh() {
    exchange.refresh();
    answered = 0;
  }

  async function cancel() {
    const touched = answered > 0 || items.some((item) => (overrides[item.id] ?? item.decision) !== item.decision);
    if (touched && !(await ask(t.confirmClose))) return;
    exchange.close();
  }

  async function apply() {
    if (!plan || !canApply) return;
    error = "";
    const decisions: Record<string, Decision> = {};
    for (const item of items) decisions[item.id] = overrides[item.id] ?? item.decision;
    const from = sender;
    try {
      const summary = await exchange.apply(decisions);
      // Das Paket ist jetzt geschlossen: Die Bestätigung zeigt das Banner des Gerüsts.
      let text = t.done(summary.accepted, from, summary.newPersons);
      if (summary.failedMedia > 0) text += ` ${t.failedMedia(summary.failedMedia)}`;
      if (summary.firstPerson) app.show(summary.firstPerson);
      app.view = "tree";
      app.notice = text;
    } catch (e) {
      error = e instanceof Error ? e.message : errorText(e);
    }
  }
</script>

{#if incoming}
  <section class="review" data-review bind:this={root} aria-labelledby="{uid}-title">
    <header class="head">
      <div class="inner">
        <div class="top">
          <div class="title">
            <span class="mark"><PackageOpen size={22} /></span>
            <div>
              <h1 id="{uid}-title">{incoming.ai ? t.aiTitle : t.title(sender)}</h1>
              {#if meta}<p class="meta">{meta}</p>{/if}
            </div>
          </div>
          {#if plan && total > 0}
            <ul class="stats" aria-label={t.summaryLabel}>
              <li class:zero={plan.newPersons === 0}><UserPlus size={16} />{t.statNew(plan.newPersons)}</li>
              <li class:zero={plan.additions === 0}><ListPlus size={16} />{t.statAdditions(plan.additions)}</li>
              <li class:zero={plan.conflicts === 0}><EqualNot size={16} />{t.statConflicts(plan.conflicts)}</li>
            </ul>
          {/if}
        </div>

        {#if message}
          <!-- svelte-ignore a11y_no_noninteractive_tabindex — lange Nachrichten rollen; das muss auch mit der Tastatur gehen -->
          <blockquote tabindex="0" aria-label={t.messageLabel}>{message}</blockquote>
        {/if}

        {#if plan && plan.skippedPlaceholders > 0}
          <p class="note"><Info size={16} /><span>{t.placeholders(plan.skippedPlaceholders)}</span></p>
        {/if}

        {#if incoming.alreadyReceived}
          <p class="note info"><Info size={16} /><span>{t.alreadyReceived}</span></p>
        {/if}
        {#if exchange.stale}
          <div class="note warn" role="status">
            <TriangleExclamationPoint size={16} />
            <span>{i18n.t.exchangeCommon.stale}</span>
            <button data-action="exchange-refresh" onclick={refresh} disabled={exchange.busy}><RefreshCw size={16} />{t.refresh}</button>
          </div>
        {/if}
      </div>
    </header>

    {#if plan && plan.groups.length > 0 && questions.length === 0}
      <div class="tools">
        <div class="inner">
          {#if entries.length >= FILTER_FROM}
            <input type="search" class="filter" bind:value={filter} placeholder={t.filterPlaceholder} aria-label={t.filterLabel} />
          {/if}
          <button data-action="exchange-accept-all" onclick={acceptAll} disabled={exchange.busy}><CheckCheck size={16} />{t.acceptAll}</button>
          <button data-action="exchange-reject-all" onclick={rejectAll} disabled={exchange.busy}><ListX size={16} />{t.rejectAll}</button>
          {#if needle}<span class="scope" role="status">{t.filterScope(visible.length)}</span>{/if}
          {#if cards > AUTO_OPEN || openAll !== null}
            <span class="spacer"></span>
            <button class="ghost" onclick={toggleAll}>
              {#if openAll === true}<ChevronsDownUp size={16} />{t.collapseAll}{:else}<ChevronsUpDown size={16} />{t.expandAll}{/if}
            </button>
          {/if}
        </div>
      </div>
    {/if}

    <div class="body">
      <div class="inner">
        {#if questions.length > 0}
          <div class="intro">
            <p class="step">{t.step(1)}</p>
            <h2>{t.matchTitle}</h2>
            <p>{t.matchIntro}</p>
          </div>
          {#each questions.slice(0, MAX_QUESTIONS) as question, i (question.incoming)}
            <ExchangeReviewQuestion
              match={question}
              theirs={incoming.model}
              mine={incoming.base}
              index={answered + i + 1}
              total={answered + questions.length}
              disabled={exchange.busy}
              onanswer={(local) => answer(question.incoming, local)}
            />
          {/each}
          {#if questions.length > MAX_QUESTIONS}
            <p class="more-questions">{t.moreQuestions(questions.length - MAX_QUESTIONS)}</p>
          {/if}
        {:else if plan}
          {#if plan.groups.length === 0}
            <div data-focus="preview" tabindex="-1">
              <EmptyState positive icon={CircleCheck} title={t.emptyTitle} text={t.emptyText} />
            </div>
          {:else}
            <div class="intro">
              {#if answered > 0}<p class="step">{t.step(2)}</p>{/if}
              <h2 data-focus="preview" tabindex="-1">{t.previewTitle}</h2>
              <p>{t.previewIntro}</p>
            </div>
            {#each sections as section (section.id)}
              {@const text = sectionText[section.id]}
              {@const rest = section.groups.length - limits[section.id]}
              <section class="part" aria-labelledby="{uid}-{section.id}">
                <h3 id="{uid}-{section.id}">
                  <text.icon size={18} />{text.title}
                  <span class="count">{section.groups.length}</span>
                </h3>
                <p class="hint">{text.hint}</p>
                <ul class="groups" class:compact={section.id === "new"}>
                  {#each section.groups.slice(0, limits[section.id]) as group (group.id)}
                    <ExchangeReviewGroup
                      {group}
                      decisions={overrides}
                      {decide}
                      open={isOpen(group)}
                      ontoggle={() => (opened[group.id] = !isOpen(group))}
                      disabled={exchange.busy}
                    />
                  {/each}
                </ul>
                {#if rest > 0}
                  <button class="more" onclick={() => (limits[section.id] += PAGE)}>{t.showMore(Math.min(PAGE, rest), rest)}</button>
                {/if}
              </section>
            {/each}
            {#if sections.length === 0}
              <EmptyState compact icon={SearchX} title={t.noMatches} text={t.noMatchesText}>
                <button onclick={() => (filter = "")}>{t.clearFilter}</button>
              </EmptyState>
            {/if}
          {/if}
        {/if}
      </div>
    </div>

    <footer class="foot">
      <div class="inner">
        {#if error}
          <p class="error" role="alert"><OctagonX size={16} /><span>{error}</span></p>
        {/if}
        <div class="row">
          {#if total > 0 && incoming.ai}
            <p class="ai-note"><Info size={16} /><span>{t.aiProvenance}</span></p>
          {:else if total > 0}
            <label class="check">
              <input
                type="checkbox"
                checked={exchange.settings.provenance}
                disabled={!app.canEdit || exchange.busy}
                onchange={(e) => void exchange.setProvenance(e.currentTarget.checked)}
              />
              {t.provenance(sender || t.unknownSender)}
            </label>
          {/if}
          <div class="end">
            {#if blocked}<span class="why" id="{uid}-why">{blocked}</span>{/if}
            {#if total > 0}<span class="selected" aria-live="polite">{t.selected(selected, total)}</span>{/if}
            <button data-action="exchange-close" onclick={cancel} disabled={exchange.busy}>
              {plan && total === 0 ? i18n.t.common.close : i18n.t.common.cancel}
            </button>
            <button class="primary" data-action="exchange-apply" onclick={apply} disabled={!canApply} aria-describedby={blocked ? `${uid}-why` : undefined}>
              <Check size={16} />{exchange.busy ? t.applying : total > 0 ? t.apply(selected) : t.applyIdle}
            </button>
          </div>
        </div>
      </div>
    </footer>
  </section>
{/if}

<style>
  .review {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  .inner {
    max-width: 64rem;
    margin: 0 auto;
    padding: 0 var(--sp-5);
  }
  h1,
  h2,
  h3,
  p {
    margin: 0;
  }

  /* --- Kopf --- */
  .head {
    flex-shrink: 0;
    max-height: 45%;
    overflow-y: auto;
    padding: var(--sp-4) 0 var(--sp-3);
    background: var(--panel);
    border-bottom: 1px solid var(--border);
  }
  .head .inner {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-4);
    flex-wrap: wrap;
  }
  .title {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-width: 0;
  }
  .mark {
    display: inline-flex;
    padding: var(--sp-2);
    border-radius: 50%;
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  h1 {
    font-size: var(--fs-xl);
    line-height: 1.25;
    overflow-wrap: anywhere;
  }
  .meta {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  blockquote {
    margin: 0;
    padding: var(--sp-2) var(--sp-3);
    max-height: 6.2rem;
    overflow-y: auto;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    line-height: 1.45;
    background: var(--panel-2);
    border-left: 3px solid var(--border-strong);
    border-radius: 0 var(--r-md) var(--r-md) 0;
  }
  .stats {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .stats li {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-1) var(--sp-3);
    font-weight: 600;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .stats li.zero {
    font-weight: 400;
    color: var(--muted);
  }
  .note {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    flex-wrap: wrap;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .note > :global(svg) {
    flex-shrink: 0;
  }
  .note.info,
  .note.warn {
    padding: var(--sp-2) var(--sp-3);
    font-size: var(--fs-md);
    border: 1px solid var(--info-border);
    border-radius: var(--r-md);
    background: var(--info-soft);
    color: var(--info-text);
  }
  .note.warn {
    border-color: var(--warn-border);
    background: var(--warn-soft);
    color: var(--warn-text);
  }
  .note.warn span {
    flex: 1;
    min-width: 12rem;
  }

  /* --- Sammelaktionen --- */
  .tools {
    flex-shrink: 0;
    padding: var(--sp-2) 0;
    background: var(--panel);
    border-bottom: 1px solid var(--border);
  }
  .tools .inner,
  .row {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    flex-wrap: wrap;
  }
  .filter {
    width: 14rem;
    max-width: 100%;
  }
  .scope {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .spacer {
    flex: 1;
  }

  /* --- Inhalt --- */
  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: var(--sp-5) 0 var(--sp-6);
  }
  .body .inner {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .intro p {
    max-width: 44rem;
    color: var(--muted);
    line-height: 1.45;
  }
  .intro .step {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  h2 {
    align-self: flex-start;
    font-size: var(--fs-xl);
    border-radius: var(--r-sm);
  }
  .more-questions {
    color: var(--muted);
  }
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .part + .part {
    margin-top: var(--sp-3);
  }
  h3 {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-size: var(--fs-lg);
  }
  .count {
    font-size: var(--fs-sm);
    font-weight: 400;
    color: var(--muted);
  }
  .hint {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .groups {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .groups.compact {
    gap: 0;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-1);
  }
  .more {
    align-self: flex-start;
  }

  /* --- Fußleiste --- */
  .foot {
    flex-shrink: 0;
    padding: var(--sp-3) 0;
    background: var(--panel);
    border-top: 1px solid var(--border);
  }
  .foot .inner {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .check {
    flex: 1 1 16rem;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .end {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--sp-2) var(--sp-3);
    flex-wrap: wrap;
    margin-left: auto;
  }
  .why,
  .selected {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .why {
    max-width: 22rem;
    text-align: right;
  }
  .selected {
    white-space: nowrap;
  }
  .error {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    padding: var(--sp-2) var(--sp-3);
    color: var(--danger-text);
    background: var(--danger-soft);
    border: 1px solid var(--danger);
    border-radius: var(--r-md);
  }
  .error > :global(svg) {
    flex-shrink: 0;
    margin-top: 0.15rem;
  }

  /* niedrige Fenster: der Kopf gibt Platz für den Inhalt ab */
  @media (max-height: 760px) {
    .head {
      padding: var(--sp-3) 0 var(--sp-2);
    }
    .head .inner {
      gap: var(--sp-2);
    }
    blockquote {
      max-height: 3.4rem;
    }
    .body {
      padding: var(--sp-4) 0 var(--sp-5);
    }
  }

  .ai-note {
    display: flex;
    gap: 0.4rem;
    align-items: flex-start;
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--muted);
    max-width: 32rem;
  }
</style>
