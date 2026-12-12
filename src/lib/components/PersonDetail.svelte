<script lang="ts">
  import { app } from "../state.svelte";
  import {
    citationsOf,
    qualityLabels,
    formatDate,
    parentsHeadings,
    associationsOf,
    associationsTo,
    associationLabel,
    inverseAssociationLabel,
    namesOf,
    nameTypeLabel,
    gregorianEquivalent,
    parseGedcomDate,
    eventsOf,
    eventOf,
    lifespanOf,
    mediaOf,
    nameOf,
    notesOf,
    primaryPhotoOf,
    sexOf,
    type CitationInfo,
  } from "@stemmly/gedcom-core";
  import type { GedcomNode } from "@stemmly/gedcom-core";
  import MediaImg from "./MediaImg.svelte";
  import NameText from "./NameText.svelte";
  import PersonTags from "./PersonTags.svelte";
  import PersonTasks from "./PersonTasks.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import MergeDialog from "./MergeDialog.svelte";
  import { analysis, issueKey } from "../analysis.svelte";
  import { i18n } from "../i18n.svelte";

  const model = $derived(app.model);
  const person = $derived(model?.individual(app.detailXref ?? undefined));

  const families = $derived(person && model ? model.familiesAsSpouse(person) : []);
  /** Ereignisse je Partnerfamilie (hängt über `model` von jedem Commit ab). */
  const familyEvents = $derived(new Map(model ? families.map((f) => [f.xref!, eventsOf(f)]) : []));

  // Auch von `model` abhängen: Commits mutieren den Baum in-place, `person`
  // bleibt dieselbe Referenz — erst der Modellwechsel löst Re-Rendering aus.
  const name = $derived(model && person ? nameOf(person) : null);
  /** Weitere Namen (ohne Hauptname). */
  const otherNames = $derived(model && person ? namesOf(person).slice(1) : []);
  const lifespan = $derived(model && person ? lifespanOf(person) : "");
  const events = $derived(model && person ? eventsOf(person) : []);
  const media = $derived(model && person ? mediaOf(person) : []);
  const primaryPhoto = $derived(model && person ? primaryPhotoOf(person) : undefined);
  const notes = $derived(model && person ? notesOf(person, model) : []);
  const parentFams = $derived(model && person ? model.parentFamiliesOf(person) : []);
  const preferredFam = $derived(model && person ? model.parentFamily(person) : undefined);
  /** In den Baumansichten gezeigte Elternfamilie (Umschalter). */
  const shownFam = $derived(model && person ? model.parentFamily(person, "preferred", app.parentChoice[person.xref!]) : undefined);
  const siblings = $derived(model && person ? model.siblingsOf(person) : []);
  const associations = $derived(model && person ? associationsOf(model, person) : []);
  const incoming = $derived(model && person ? associationsTo(model, person.xref!) : []);
  const issues = $derived(
    person ? (analysis.issuesByXref.get(person.xref!) ?? []).filter((i) => !analysis.checked.has(issueKey(i))) : [],
  );

  interface LabeledCitation extends CitationInfo {
    context: string;
  }

  const citations: LabeledCitation[] = $derived.by(() => {
    if (!person || !model) return [];
    const result: LabeledCitation[] = [];
    for (const c of citationsOf(model, person)) result.push({ ...c, context: i18n.t.personDetail.personContext });
    for (const ev of events) {
      for (const c of citationsOf(model, ev.node)) result.push({ ...c, context: ev.label });
    }
    return result;
  });

  function showInTree() {
    if (!person) return;
    app.focusXref = person.xref!;
    app.view = "tree";
  }

  let pickMerge = $state(false);
  let mergeWith = $state<string | null>(null);
</script>

{#snippet chip(p: GedcomNode, role?: string)}
  <button class="person-chip" onclick={() => app.show(p.xref!)}>
    {#if role}<span class="role">{role}</span>{/if}
    {nameOf(p).full}
    {#if lifespanOf(p)}<span class="years">{lifespanOf(p)}</span>{/if}
  </button>
{/snippet}

{#if person && model}
  <aside>
    <div class="head">
      {#if primaryPhoto}
        <MediaImg class="photo" src={primaryPhoto.url} alt="" />
      {/if}
      <div>
        <h2>
          {#if name}<NameText {name} />{/if}
          {#if sexOf(person) === "M"}<span class="sex m">♂</span>
          {:else if sexOf(person) === "F"}<span class="sex f">♀</span>
          {:else if sexOf(person) === "U"}<span class="sex u" title={i18n.t.personDetail.sexUnknown}>?</span>{/if}
        </h2>
        {#if name?.type && name.type.toLowerCase() !== "birth"}
          <div class="muted">{nameTypeLabel(name.type)}</div>
        {/if}
        {#if name?.nickname}
          <div class="muted">{i18n.t.personDetail.called(name.nickname)}</div>
        {/if}
        {#if name?.marriedName}
          <div class="muted">{i18n.t.personDetail.marriedName(name.marriedName)}</div>
        {/if}
        {#each otherNames as n (n.node)}
          <div class="muted other-name">{n.type ? nameTypeLabel(n.type) : i18n.t.personDetail.otherName}: <NameText name={n} />{#if n.nickname}{" "}{i18n.t.personDetail.nicknameInParens(n.nickname)}{/if}</div>
        {/each}
        <div class="muted">{lifespan}</div>
      </div>
      <button class="close" onclick={() => (app.detailXref = null)} title={i18n.t.common.close}>×</button>
    </div>

    <PersonTags xref={person.xref!} />

    <div class="actions">
      <button onclick={showInTree}>{i18n.t.personDetail.showInTree}</button>
      {#if app.canEdit}
        <button onclick={() => (app.editing = true)}>{i18n.t.personDetail.edit}</button>
      {/if}
      <button onclick={() => app.showRelation(person!.xref!)} title={i18n.t.personDetail.relationTitle}>
        {i18n.t.personDetail.relation}
      </button>
      {#if app.canEdit}
        <button onclick={() => (pickMerge = true)} title={i18n.t.personDetail.mergeTitle}>
          {i18n.t.personDetail.merge}
        </button>
      {/if}
    </div>

    {#if issues.length > 0}
      <div class="issues">
        <strong>{i18n.t.personDetail.issues}</strong>
        <ul>
          {#each issues as i (issueKey(i))}
            <li class={i.severity}>
              {#if i.xref !== person.xref}{nameOf(model.individual(i.xref)!).full}: {/if}{i.message}
            </li>
          {/each}
        </ul>
        <button class="link" onclick={() => (app.view = "research")}>{i18n.t.personDetail.allIssues}</button>
      </div>
    {/if}

    {#if events.length > 0}
      <h3>{i18n.t.common.events}</h3>
      <ul class="events">
        {#each events as ev (ev.node)}
          <li>
            <span class="ev-label">{ev.label}{ev.detail ? `: ${ev.detail}` : ""}</span>
            <span class="ev-data" title={ev.date ? gregorianEquivalent(ev.date) && i18n.t.personDetail.gregorian(gregorianEquivalent(ev.date)!) : undefined}>
              {[ev.dateText, ev.place].filter(Boolean).join(" · ")}
            </span>
          </li>
        {/each}
      </ul>
    {/if}

    {#if associations.length > 0 || incoming.length > 0}
      <h3>{i18n.t.personDetail.associations}</h3>
      <ul class="events">
        {#each associations as a (a.node)}
          <li>
            <span class="ev-label">{associationLabel(a)}{a.context ? ` (${a.context})` : ""}</span>
            <span class="ev-data">
              {#if a.target}{@render chip(a.target)}{:else}{i18n.t.personDetail.missingPerson(a.targetXref)}{/if}
            </span>
          </li>
        {/each}
        {#each incoming as a (a.node)}
          <li>
            <span class="ev-label">{inverseAssociationLabel(a)}</span>
            <span class="ev-data">{@render chip(a.owner)}</span>
          </li>
        {/each}
      </ul>
    {/if}

    {#each parentFams as pf (pf.fam.xref)}
      {@const ps = model.parentsIn(pf.fam)}
      <h3>
        {parentFams.length > 1 || pf.pedi !== "birth" ? parentsHeadings()[pf.pedi] : i18n.t.common.parents}
        {#if parentFams.length > 1 && pf.fam === preferredFam}<span class="pref" title={i18n.t.personDetail.preferredParents}>★</span>{/if}
      </h3>
      <div class="chips">
        {#each ps as p (p.xref)}
          {@render chip(p)}
        {/each}
        {#if ps.length === 0}<span class="muted small">{i18n.t.personDetail.noParents}</span>{/if}
        {#if parentFams.length > 1 && pf.fam !== shownFam}
          <button class="link" title={i18n.t.personDetail.showParentsTitle} onclick={() => app.showParentFamily(person!.xref!, pf.fam.xref!)}>
            {i18n.t.personDetail.showParents}
          </button>
        {/if}
      </div>
    {/each}

    {#each families as fam (fam.xref)}
      {@const spouse = model.spouseIn(fam, person)}
      {@const famEvents = familyEvents.get(fam.xref!) ?? []}
      <h3>{i18n.t.personDetail.family(spouse ? nameOf(spouse).full : undefined)}</h3>
      {#each famEvents as ev (ev.node)}
        <div class="muted small" title={ev.date && gregorianEquivalent(ev.date) ? i18n.t.personDetail.gregorian(gregorianEquivalent(ev.date)!) : undefined}>
          {ev.label}{ev.detail ? ` (${ev.detail})` : ""} {[ev.dateText, ev.place].filter(Boolean).join(" · ")}
        </div>
      {/each}
      <div class="chips">
        {#if spouse}{@render chip(spouse, i18n.t.personDetail.rolePartner)}{/if}
        {#each model.childrenIn(fam) as c (c.xref)}
          {@const pedi = model.pedigreeIn(c, fam.xref)}
          {@render chip(c, pedi === "adopted" ? i18n.t.personDetail.roleAdopted : pedi === "foster" ? i18n.t.personDetail.roleFoster : i18n.t.personDetail.roleChild)}
        {/each}
      </div>
    {/each}

    {#if siblings.length > 0}
      <h3>{i18n.t.personDetail.siblings}</h3>
      <div class="chips">
        {#each siblings as s (s.xref)}
          {@render chip(s)}
        {/each}
      </div>
    {/if}

    <PersonTasks xref={person.xref!} />

    {#if notes.length > 0}
      <h3>{i18n.t.common.notes}</h3>
      {#each notes as note, i (i)}
        <p class="note">{note}</p>
      {/each}
    {/if}

    {#if citations.length > 0}
      <details>
        <summary><h3>{i18n.t.personDetail.sourcesCount(citations.length)}</h3></summary>
        <ul class="citations">
          {#each citations as c, i (i)}
            <li>
              <div>
                <strong>{c.sourceTitle ?? i18n.t.personDetail.source}</strong>
                <span class="muted small">({c.context})</span>
              </div>
              {#if c.page}<div class="small">{c.page}</div>{/if}
              {#if c.quality || c.date}
                <div class="small muted">
                  {#if c.quality}<span class="quay q{c.quality}" title={qualityLabels()[c.quality]?.hint}
                      >{qualityLabels()[c.quality]?.label ?? c.quality}</span
                    >{/if}
                  {#if c.date}{i18n.t.personDetail.entryDate(formatDate(parseGedcomDate(c.date)))}{/if}
                </div>
              {/if}
              {#if c.text}<p class="note small">{c.text}</p>{/if}
            </li>
          {/each}
        </ul>
      </details>
    {/if}

    {#if media.length > 1}
      <h3>{i18n.t.common.photos}</h3>
      <div class="gallery">
        {#each media as m, i (i)}
          <MediaImg src={m.url} alt={m.title ?? ""} title={m.title} />
        {/each}
      </div>
    {/if}
  </aside>
{/if}

{#if pickMerge}
  <PersonPicker
    title={i18n.t.personDetail.mergePickTitle}
    allowCreate={false}
    onpick={(x) => {
      pickMerge = false;
      if (x !== person?.xref) mergeWith = x;
    }}
    oncancel={() => (pickMerge = false)}
  />
{/if}
{#if mergeWith && person}
  <MergeDialog a={person.xref!} b={mergeWith} onClose={() => (mergeWith = null)} />
{/if}

<style>
  aside {
    width: 24rem;
    flex-shrink: 0;
    overflow-y: auto;
    overflow-x: hidden;
    background: var(--panel);
    border-left: 1px solid var(--border);
    padding: 1rem;
  }

  .head {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
  }

  .head h2 {
    margin: 0;
    font-size: 1.15rem;
  }

  aside :global(img.photo) {
    width: 64px;
    height: 64px;
    object-fit: cover;
    border-radius: 50%;
    border: 2px solid var(--border);
  }

  .sex.m {
    color: var(--male-border);
  }

  .chips .link {
    border: none;
    background: none;
    padding: 0 0.3rem;
    color: var(--accent);
    font-weight: 400;
    font-size: 0.82rem;
  }

  .pref {
    color: #b08900;
    font-size: 0.85em;
  }

  .sex.u {
    color: var(--unknown-border);
  }

  .sex.f {
    color: var(--female-border);
  }

  .close {
    margin-left: auto;
    border: none;
    background: none;
    font-size: 1.4rem;
    line-height: 1;
    padding: 0 0.3rem;
    color: var(--muted);
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin-top: 0.75rem;
  }

  .actions button {
    flex: 1 1 auto;
    white-space: nowrap;
  }

  h3 {
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
    margin: 1.2rem 0 0.4rem;
    display: inline-block;
  }

  .events {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .events li {
    display: flex;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.25rem 0;
    border-bottom: 1px solid var(--neutral);
    font-size: 0.9rem;
  }

  .ev-label {
    font-weight: 600;
    white-space: nowrap;
  }

  .ev-data {
    text-align: right;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .role {
    color: var(--muted);
    font-size: 0.75rem;
  }

  .note {
    white-space: pre-wrap;
    background: var(--neutral);
    border-radius: 6px;
    padding: 0.5rem 0.7rem;
    font-size: 0.88rem;
    margin: 0.3rem 0;
    overflow-wrap: anywhere;
  }

  .small {
    font-size: 0.82rem;
  }

  details summary {
    cursor: pointer;
  }

  .quay {
    display: inline-block;
    font-size: 0.72rem;
    padding: 0 0.35rem;
    border-radius: 4px;
    margin-right: 0.3rem;
    background: var(--neutral);
  }
  .quay.q3 {
    background: #dcefe3;
    color: #1f5c3c;
  }
  .quay.q0,
  .quay.q1 {
    background: #fff1cc;
    color: #7a5600;
  }
  .citations {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .citations li {
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--neutral);
  }

  .gallery {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.4rem;
  }

  .gallery :global(img) {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: 6px;
    border: 1px solid var(--border);
  }
  .issues {
    background: #fff8e1;
    border: 1px solid #f0d58a;
    border-radius: 8px;
    padding: 0.5rem 0.75rem;
    margin: 0.75rem 0;
    font-size: 0.88rem;
  }
  .issues ul {
    margin: 0.35rem 0;
    padding-left: 1.1rem;
  }
  .issues li.error {
    color: #9b1c15;
  }
  .issues .link {
    border: none;
    background: none;
    padding: 0;
    color: var(--accent);
    text-decoration: underline;
    font-size: 0.85rem;
  }
</style>
