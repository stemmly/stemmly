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
    customEventsOf,
    eventOf,
    lifespanOf,
    mediaOf,
    nameOf,
    notesOf,
    primaryPhotoOf,
    sexOf,
    storiesAround,
    storiesOf,
    storyPlainText,
    orderedSearchTargets,
    personSearchQuery,
    type CitationInfo,
    type StoryInfo,
    mediaFileName,
    photoKey,
    sortedMediaOf,
  } from "@stemmly/gedcom-core";
  import type { GedcomNode } from "@stemmly/gedcom-core";
  import MediaImg from "./MediaImg.svelte";
  import CroppedImg from "./CroppedImg.svelte";
  import MediaThumb from "./MediaThumb.svelte";
  import MediaViewer, { type ViewerItem } from "./MediaViewer.svelte";
  import PhotoTagger from "./PhotoTagger.svelte";
  import NameText from "./NameText.svelte";
  import PersonTags from "./PersonTags.svelte";
  import PersonTasks from "./PersonTasks.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import MergeDialog from "./MergeDialog.svelte";
  import Menu, { type MenuItem } from "./ui/Menu.svelte";
  import { searchTargetOptions } from "../expert-settings";
  import { openSearchTarget } from "../links";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Network from "@lucide/svelte/icons/network";
  import Ellipsis from "@lucide/svelte/icons/ellipsis";
  import Waypoints from "@lucide/svelte/icons/waypoints";
  import History from "@lucide/svelte/icons/history";
  import FolderOutput from "@lucide/svelte/icons/folder-output";
  import Sparkles from "@lucide/svelte/icons/sparkles";
  import Merge from "@lucide/svelte/icons/merge";
  import X from "@lucide/svelte/icons/x";
  import Star from "@lucide/svelte/icons/star";
  import TriangleAlert from "@lucide/svelte/icons/triangle-exclamation-point";
  import CircleAlert from "@lucide/svelte/icons/circle-exclamation-point";
  import PenLine from "@lucide/svelte/icons/pen-line";
  import Globe from "@lucide/svelte/icons/globe";
  import Settings from "@lucide/svelte/icons/settings";
  import House from "@lucide/svelte/icons/house";
  import { openExternal } from "../links";
  import { prefs } from "../prefs.svelte";
  import { ui } from "../ui.svelte";
  import { analysis, issueKey } from "../analysis.svelte";
  import { i18n } from "../i18n.svelte";

  const model = $derived(app.model);
  const person = $derived(model?.individual(app.detailXref ?? undefined));

  const families = $derived(person && model ? model.familiesAsSpouse(person) : []);
  /** Ereignisse je Partnerfamilie (hängt über `model` von jedem Commit ab). */
  const familyEvents = $derived(new Map(model ? families.map((f) => [f.xref!, allEvents(f)]) : []));

  /** Ereignisse samt eigener Ereignisse anderer Programme (z. B. `_MILT` aus Ancestry, nur zur Anzeige). */
  function allEvents(node: GedcomNode) {
    return [...eventsOf(node), ...customEventsOf(node)].sort((a, b) => a.sortKey - b.sortKey);
  }

  // Auch von `model` abhängen: Commits mutieren den Baum in-place, `person`
  // bleibt dieselbe Referenz — erst der Modellwechsel löst Re-Rendering aus.
  const name = $derived(model && person ? nameOf(person) : null);
  /** Weitere Namen (ohne Hauptname). */
  const otherNames = $derived(model && person ? namesOf(person).slice(1) : []);
  const lifespan = $derived(model && person ? lifespanOf(person) : "");
  const events = $derived(model && person ? allEvents(person) : []);
  const media = $derived(model && person ? sortedMediaOf(person, model) : { photos: [], documents: [] });
  const primaryPhoto = $derived(model && person ? primaryPhotoOf(person, model) : undefined);
  const notes = $derived(model && person ? notesOf(person, model) : []);
  const parentFams = $derived(model && person ? model.parentFamiliesOf(person) : []);
  const preferredFam = $derived(model && person ? model.parentFamily(person) : undefined);
  /** In den Baumansichten gezeigte Elternfamilie (Umschalter). */
  const shownFam = $derived(model && person ? model.parentFamily(person, "preferred", app.parentChoice[person.xref!]) : undefined);
  const siblings = $derived(model && person ? model.siblingsOf(person) : []);
  /** Geschichten der Person und ihrer Familien. */
  const stories = $derived(model && person ? storiesAround(model, person) : []);
  const openStory = (s: StoryInfo) => ui.openStory(s.owner.xref!, storiesOf(s.owner).findIndex((x) => x.node === s.node));
  const associations = $derived(model && person ? associationsOf(model, person) : []);
  const incoming = $derived(model && person ? associationsTo(model, person.xref!) : []);
  /** Hauptperson und Ahnennummern nach Kekulé (Plan 16b). */
  const homeXref = $derived(model ? app.homeXref() : null);
  const isHome = $derived(!!person && person.xref === homeXref);
  const ancestorNos = $derived(person && !isHome ? (analysis.ancestorNumbers.get(person.xref!) ?? []) : []);
  const homeName = $derived(model && homeXref ? nameOf(model.individual(homeXref)!).full : "");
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

  const describe = (c: CitationInfo, context: string): Omit<ViewerItem, "url"> => ({
    context,
    source: c.sourceTitle ?? i18n.t.personDetail.source,
    page: c.page,
    quality: c.quality,
    date: c.date,
    text: c.text,
    note: c.note,
    cited: true,
  });

  /** Belege je Ereignis: an seinen Zitaten und am Ereignis selbst, jede Datei einmal. */
  const evidence = $derived.by(() => {
    const out = new Map<GedcomNode, ViewerItem[]>();
    if (!model || !person) return out;
    for (const ev of [...events, ...[...familyEvents.values()].flat()]) {
      const items: ViewerItem[] = citationsOf(model, ev.node).flatMap((c) =>
        c.media.map((m) => ({ ...describe(c, ev.label), url: m.url, form: m.form, title: m.title })),
      );
      const seen = new Set(items.map((i) => photoKey(i.url)));
      for (const m of mediaOf(ev.node, model)) {
        if (!seen.has(photoKey(m.url))) items.push({ url: m.url, form: m.form, title: m.title, context: ev.label });
      }
      if (items.length > 0) out.set(ev.node, items);
    }
    return out;
  });

  /** Dokumente und Belege an der Person, die nicht schon bei einem Ereignis oder Zitat stehen. */
  const documents: ViewerItem[] = $derived.by(() => {
    const shown = new Set([...evidence.values()].flat().map((i) => photoKey(i.url)));
    for (const c of citations) for (const m of c.media) shown.add(photoKey(m.url));
    return media.documents.filter((m) => !shown.has(photoKey(m.url))).map((m) => ({ url: m.url, form: m.form, title: m.title }));
  });

  /** Geöffneter Beleg mit den übrigen derselben Stelle zum Blättern. */
  let viewer = $state<{ items: ViewerItem[]; start: number } | null>(null);

  function showInTree() {
    if (!person) return;
    app.focusXref = person.xref!;
    app.view = "tree";
  }

  /** Geöffnetes Foto im Markier-Editor (FILE-Wert). */
  let taggerUrl = $state<string | null>(null);

  let pickMerge = $state(false);
  let mergeWith = $state<string | null>(null);

  /** Seltene Aktionen hinter „Weitere Aktionen“. */
  const moreActions: MenuItem[] = $derived([
    { label: i18n.t.personDetail.relation, icon: Waypoints, onselect: () => person && app.showRelation(person.xref!) },
    { label: i18n.t.personDetail.timeline, icon: History, onselect: () => person && app.showTimeline(person.xref!) },
    { label: i18n.t.excerptDialog.open, icon: FolderOutput, onselect: () => person && ui.openExcerpt(person.xref!) },
    ...(prefs.value.aiEnabled ? [{ label: i18n.t.aiDialog.open, icon: Sparkles, onselect: () => ui.open("ai") }] : []),
    ...(app.canEdit ? [{ label: i18n.t.personDetail.merge, icon: Merge, onselect: () => (pickMerge = true) }] : []),
    ...(app.canEdit && !isHome ? [{ label: i18n.t.personDetail.setHome, icon: House, onselect: () => person && app.setHome(person.xref!) }] : []),
  ]);

  /**
   * „Im Internet suchen“: vorausgefüllte Suchen bei Archiven und Datenbanken,
   * geöffnet im Browser. Bei vermutlich lebenden Personen nicht angeboten,
   * damit ihre Namen nicht an fremde Anbieter gehen.
   */
  const isLiving = $derived(!!person && analysis.living.has(person.xref!));
  const webSearch: MenuItem[] = $derived.by(() => {
    if (!model || !person || isLiving) return [];
    const q = personSearchQuery(model, person);
    const targets = orderedSearchTargets(i18n.locale, prefs.value.hiddenSearchTargets, searchTargetOptions(prefs.value));
    const items: MenuItem[] = targets.map((t, i) => {
      const url = t.url(q);
      return {
        label: t.name,
        disabled: !url,
        separator: i > 0 && (t.kind !== targets[i - 1].kind || !!t.custom !== !!targets[i - 1].custom),
        onselect: () => url && void openSearchTarget(t, url),
      };
    });
    items.push({ label: i18n.t.personDetail.webSearchSettings, icon: Settings, separator: items.length > 0, onselect: () => ui.openSettings("research") });
    return items;
  });
</script>

{#snippet chip(p: GedcomNode, role?: string)}
  <button class="person-chip" onclick={() => app.show(p.xref!)}>
    {#if role}<span class="role">{role}</span>{/if}
    {nameOf(p).full}
    {#if lifespanOf(p)}<span class="years">{lifespanOf(p)}</span>{/if}
  </button>
{/snippet}

{#snippet evidenceRow(items: ViewerItem[])}
  <span class="evidence-row" data-evidence-row>
    {#each items.slice(0, 4) as m, i (i)}
      {@const label = i18n.t.evidence.open(m.title ?? mediaFileName(m.url))}
      <button class="gallery-item" onclick={() => (viewer = { items, start: i })} title={label} aria-label={label}>
        <MediaThumb url={m.url} form={m.form} size="2.25rem" />
      </button>
    {/each}
    {#if items.length > 4}
      <button class="link small" onclick={() => (viewer = { items, start: 4 })}>{i18n.t.evidence.more(items.length - 4)}</button>
    {/if}
  </span>
{/snippet}

{#if person && model}
  <aside aria-label={i18n.t.personDetail.panelLabel(name?.full ?? "")}>
    <div class="head">
      {#if primaryPhoto}
        <button class="photo-btn" onclick={() => (taggerUrl = primaryPhoto.url)} title={i18n.t.personDetail.openPhoto(primaryPhoto.title ?? "")} aria-label={i18n.t.personDetail.openPhoto(primaryPhoto.title ?? "")}>
          <CroppedImg class="photo" src={primaryPhoto.url} crop={primaryPhoto.crop} />
        </button>
      {/if}
      <div class="titles">
        <h2>
          {#if name}<NameText {name} />{/if}
          {#if sexOf(person) === "M"}<span class="sex m">♂</span>
          {:else if sexOf(person) === "F"}<span class="sex f">♀</span>
          {:else if sexOf(person) === "U"}<span class="sex u" title={i18n.t.personDetail.sexUnknown}>?</span>{/if}
        </h2>
        {#if name?.type && name.type.toLowerCase() !== "birth"}
          <div class="sub">{nameTypeLabel(name.type)}</div>
        {/if}
        {#if name?.nickname}
          <div class="sub">{i18n.t.personDetail.called(name.nickname)}</div>
        {/if}
        {#if name?.marriedName}
          <div class="sub">{i18n.t.personDetail.marriedName(name.marriedName)}</div>
        {/if}
        {#each otherNames as n (n.node)}
          <div class="sub other-name">{n.type ? nameTypeLabel(n.type) : i18n.t.personDetail.otherName}: <NameText name={n} />{#if n.nickname}{" "}{i18n.t.personDetail.nicknameInParens(n.nickname)}{/if}</div>
        {/each}
        {#if lifespan}<div class="sub lifespan">{lifespan}</div>{/if}
        {#if isHome}
          <div class="sub ancestry home" title={i18n.t.personDetail.homePersonTitle}><House size={14} />{i18n.t.personDetail.homePerson}</div>
        {:else if ancestorNos.length > 0}
          <div class="sub ancestry" title={i18n.t.personDetail.ancestorNumbersTitle(homeName, ancestorNos.length > 1)}>
            {i18n.t.personDetail.ancestorNumbers(ancestorNos)}
          </div>
        {/if}
      </div>
      <div class="head-actions">
        <Menu label={i18n.t.personDetail.moreActions} items={moreActions}>
          {#snippet trigger()}<Ellipsis size={18} />{/snippet}
        </Menu>
        <button class="ghost icon close" onclick={() => (app.detailXref = null)} title={i18n.t.common.close} aria-label={i18n.t.common.close}>
          <X size={18} />
        </button>
      </div>
    </div>

    <PersonTags xref={person.xref!} />

    <div class="actions">
      {#if app.canEdit}
        <button class="primary" onclick={() => (app.editing = true)} title={i18n.t.personDetail.edit}><Pencil size={16} /><span>{i18n.t.personDetail.edit}</span></button>
      {/if}
      <button class:primary={!app.canEdit} onclick={showInTree} title={i18n.t.personDetail.showInTree} aria-label={i18n.t.personDetail.showInTree}><Network size={16} /><span>{i18n.t.personDetail.showInTreeShort}</span></button>
      {#if webSearch.length > 0}
        <Menu label={i18n.t.personDetail.webSearch} items={webSearch} triggerClass="icon web-search">
          {#snippet trigger()}<Globe size={16} />{/snippet}
        </Menu>
      {/if}
    </div>

    {#if issues.length > 0}
      <div class="issues">
        <strong class="issues-title"><TriangleAlert size={16} />{i18n.t.personDetail.issues}</strong>
        <ul>
          {#each issues as i (issueKey(i))}
            <li class={i.severity}>
              <span class="severity" title={i.severity === "error" ? i18n.t.personDetail.severityError : i18n.t.personDetail.severityWarning}>
                {#if i.severity === "error"}<CircleAlert size={14} />{:else}<TriangleAlert size={14} />{/if}
                <span class="sr-only">{i.severity === "error" ? i18n.t.personDetail.severityError : i18n.t.personDetail.severityWarning}:</span>
              </span>
              <span>{#if i.xref !== person.xref}{nameOf(model.individual(i.xref)!).full}: {/if}{i.message}</span>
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
            <span class="ev-label">{ev.label}{#if ev.detail}<span class="ev-detail">: {ev.detail}</span>{/if}</span>
            <span class="ev-data" title={ev.date ? gregorianEquivalent(ev.date) && i18n.t.personDetail.gregorian(gregorianEquivalent(ev.date)!) : undefined}>
              {[ev.dateText, ev.place].filter(Boolean).join(" · ")}
              {#if evidence.has(ev.node)}{@render evidenceRow(evidence.get(ev.node)!)}{/if}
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
            <span class="ev-label">{associationLabel(a)}{#if a.context}<span class="ev-detail">{" "}({a.context})</span>{/if}</span>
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
        {#if parentFams.length > 1 && pf.fam === preferredFam}<span class="pref" role="img" title={i18n.t.personDetail.preferredParents} aria-label={i18n.t.personDetail.preferredParents}><Star size={12} fill="currentColor" /></span>{/if}
      </h3>
      <div class="chips">
        {#each ps as p (p.xref)}
          {@render chip(p)}
        {/each}
        {#if ps.length === 0}<span class="muted small">{i18n.t.personDetail.noParents}</span>{/if}
        {#if parentFams.length > 1 && pf.fam !== shownFam}
          <button class="link small" title={i18n.t.personDetail.showParentsTitle} onclick={() => app.showParentFamily(person!.xref!, pf.fam.xref!)}>
            {i18n.t.personDetail.showParents}
          </button>
        {/if}
      </div>
    {/each}

    {#each families as fam (fam.xref)}
      {@const spouse = model.spouseIn(fam, person)}
      {@const famEvents = familyEvents.get(fam.xref!) ?? []}
      <h3>{i18n.t.personDetail.family(spouse ? nameOf(spouse).full : undefined)}</h3>
      {@const famMedia = sortedMediaOf(fam, model)}
      {@const famPhotos = famMedia.photos}
      {@const famDocuments = famMedia.documents.filter((m) => !famEvents.some((ev) => evidence.get(ev.node)?.some((i) => photoKey(i.url) === photoKey(m.url))))}
      {#if famPhotos.length > 0}
        <div class="fam-photos">
          {#each famPhotos as m, i (i)}
            <button class="gallery-item" onclick={() => (taggerUrl = m.url)} title={i18n.t.personDetail.openPhoto(m.title ?? "")} aria-label={i18n.t.personDetail.openPhoto(m.title ?? "")}>
              <MediaImg src={m.url} alt={m.title ?? ""} />
            </button>
          {/each}
        </div>
      {/if}
      {#if famDocuments.length > 0}{@render evidenceRow(famDocuments)}{/if}
      {#each famEvents as ev (ev.node)}
        <div class="fam-event" title={ev.date && gregorianEquivalent(ev.date) ? i18n.t.personDetail.gregorian(gregorianEquivalent(ev.date)!) : undefined}>
          <span class="fam-event-label">{ev.label}{ev.detail ? ` (${ev.detail})` : ""}</span>
          {[ev.dateText, ev.place].filter(Boolean).join(" · ")}
          {#if evidence.has(ev.node)}{@render evidenceRow(evidence.get(ev.node)!)}{/if}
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

    {#if stories.length > 0 || app.canEdit}
      <h3>{i18n.t.common.stories}</h3>
      {#if stories.length > 0}
        <ul class="stories">
          {#each stories as s (s.node)}
            {@const excerpt = storyPlainText(s.body).replace(/\s+/g, " ").slice(0, 200)}
            <li>
              <button data-story={s.title} onclick={() => openStory(s)}>
                <span class="story-head">
                  <span class="story-title">{s.title}</span>
                  {#if s.owner.tag === "FAM"}<span class="story-family">{i18n.t.storyDialog.familyBadge}</span>{/if}
                </span>
                {#if excerpt}<span class="story-excerpt">{excerpt}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="muted small story-invite">{i18n.t.storyDialog.panelInvite}</p>
      {/if}
      {#if app.canEdit}
        <div>
          <button data-action="story-new" onclick={() => ui.openStory(person!.xref!, null)}>
            <PenLine size={16} />{i18n.t.storyDialog.write}
          </button>
        </div>
      {/if}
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
              {#if c.media.length > 0}
                {@render evidenceRow(c.media.map((m) => ({ ...describe(c, c.context), url: m.url, form: m.form, title: m.title })))}
              {/if}
            </li>
          {/each}
        </ul>
      </details>
    {/if}

    {#if documents.length > 0}
      <h3>{i18n.t.evidence.documents}</h3>
      <ul class="documents">
        {#each documents as m, i (i)}
          {@const name = m.title ?? mediaFileName(m.url)}
          <li>
            <button class="ghost" onclick={() => (viewer = { items: documents, start: i })} title={m.url} aria-label={i18n.t.evidence.openDocument(name)}>
              <MediaThumb url={m.url} form={m.form} size="2.25rem" />
              <span class="doc-name">{name}</span>
            </button>
          </li>
        {/each}
      </ul>
    {/if}

    {#if media.photos.length > 1}
      <h3>{i18n.t.common.photos}</h3>
      <div class="gallery">
        {#each media.photos as m, i (i)}
          <button class="gallery-item" onclick={() => (taggerUrl = m.url)} title={i18n.t.personDetail.openPhoto(m.title ?? "")} aria-label={i18n.t.personDetail.openPhoto(m.title ?? "")}>
            <MediaImg src={m.url} alt={m.title ?? ""} />
          </button>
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
{#if taggerUrl}
  <PhotoTagger url={taggerUrl} focusXref={person?.xref ?? undefined} onclose={() => (taggerUrl = null)} />
{/if}
{#if viewer}
  <MediaViewer items={viewer.items} start={viewer.start} onclose={() => (viewer = null)} />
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
    padding: 1rem 1rem 1.5rem;
  }

  .head {
    display: flex;
    gap: 0.75rem;
    align-items: flex-start;
  }

  .titles {
    flex: 1;
    min-width: 0;
  }

  .head h2 {
    margin: 0.15rem 0 0.25rem;
    font-size: var(--fs-xl);
    overflow-wrap: anywhere;
  }

  .sub {
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  .sub.lifespan {
    font-size: var(--fs-md);
  }

  .sub.ancestry {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    margin-top: 0.15rem;
    font-variant-numeric: tabular-nums;
  }

  .sub.ancestry.home {
    color: var(--accent);
    font-weight: 600;
  }

  .photo-btn {
    flex-shrink: 0;
    padding: 0;
    border: none;
    background: none;
    border-radius: 50%;
    line-height: 0;
  }

  aside :global(.photo) {
    width: 4rem;
    height: 4rem;
    flex-shrink: 0;
    border-radius: 50%;
    border: 2px solid var(--border);
  }

  .photo-btn:hover :global(.photo) {
    border-color: var(--accent);
  }

  .sex {
    font-size: var(--fs-lg);
    font-weight: 400;
  }

  .sex.m {
    color: var(--male-border);
  }

  .sex.f {
    color: var(--female-border);
  }

  .sex.u {
    color: var(--unknown-border);
  }

  .head-actions {
    flex-shrink: 0;
    display: flex;
    margin: -0.25rem -0.25rem 0 0;
    color: var(--muted);
  }

  .head-actions :global(button) {
    color: inherit;
  }

  .actions {
    display: flex;
    gap: 0.5rem;
    margin-top: 0.75rem;
  }

  /* Die Textknöpfe teilen sich den Platz und kürzen notfalls mit „…“;
     der Globus-Knopf behält immer seine volle Breite. */
  .actions > button {
    flex: 1 1 auto;
    min-width: 0;
    justify-content: center;
    white-space: nowrap;
  }

  .actions > button > span {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .actions > :global(.menu) {
    flex: none;
  }

  /* Globus-Knopf „Im Internet suchen“ so hoch wie die Nachbarn */
  .actions :global(button.web-search) {
    height: 100%;
    padding: 0 0.6rem;
  }

  /* Abschnittsüberschriften wie in der Seitenleiste */
  h3 {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    margin: 1.25rem 0 0.5rem;
    display: inline-block;
  }

  .pref {
    display: inline-flex;
    vertical-align: -1px;
    margin-left: 0.25rem;
    color: var(--warn-text);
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
    padding: 0.4rem 0;
    border-bottom: 1px solid var(--border);
  }

  .events li:last-child {
    border-bottom: none;
  }

  .ev-label {
    font-weight: 600;
    flex-shrink: 0;
    max-width: 60%;
  }

  .ev-detail {
    font-weight: 400;
  }

  .ev-data {
    text-align: right;
    overflow-wrap: anywhere;
  }

  .fam-event {
    color: var(--muted);
    font-size: var(--fs-sm);
    margin-bottom: 0.5rem;
  }

  .fam-event-label {
    font-weight: 600;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
  }

  .role {
    color: var(--muted);
    font-size: var(--fs-xs);
  }

  .note {
    white-space: pre-wrap;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
    margin: 0 0 0.5rem;
    overflow-wrap: anywhere;
  }

  .small {
    font-size: var(--fs-sm);
  }

  .stories {
    list-style: none;
    margin: 0 -0.5rem 0.5rem;
    padding: 0;
  }

  .stories button {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    text-align: left;
    border: none;
    background: none;
    padding: 0.4rem 0.5rem;
  }

  .stories button:hover {
    background: var(--hover);
  }

  .story-head {
    display: flex;
    align-items: baseline;
    gap: 0.5rem;
    max-width: 100%;
  }

  .story-title {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .story-family {
    flex-shrink: 0;
    font-size: var(--fs-xs);
    color: var(--muted);
    background: var(--neutral);
    border-radius: 999px;
    padding: 0 0.5rem;
  }

  .story-excerpt {
    max-width: 100%;
    font-size: var(--fs-sm);
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .story-invite {
    margin: 0 0 0.5rem;
  }

  details summary {
    cursor: pointer;
  }

  .quay {
    display: inline-block;
    font-size: var(--fs-xs);
    padding: 0 0.4rem;
    border-radius: var(--r-sm);
    margin-right: 0.25rem;
    background: var(--neutral);
    color: var(--text);
  }

  .quay.q3 {
    background: var(--accent-soft);
    color: var(--accent-text);
  }

  .quay.q0,
  .quay.q1 {
    background: var(--warn-soft);
    color: var(--warn-text);
  }

  .citations {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .citations li {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--border);
  }

  .citations li:last-child {
    border-bottom: none;
  }

  .gallery {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 0.5rem;
  }

  .fam-photos {
    display: flex;
    gap: 0.5rem;
    margin-bottom: 0.5rem;
  }

  .fam-photos :global(img) {
    width: 4.5rem;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: var(--r-md);
    border: 1px solid var(--border);
  }

  .evidence-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem;
    margin-top: 0.25rem;
  }

  .ev-data .evidence-row {
    justify-content: flex-end;
  }

  .documents {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .documents button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem;
    text-align: left;
  }

  .doc-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-sm);
  }

  .gallery-item {
    padding: 0;
    border: none;
    background: none;
    line-height: 0;
    border-radius: var(--r-md);
  }

  .gallery :global(img) {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
    border-radius: var(--r-md);
    border: 1px solid var(--border);
  }

  .gallery-item:hover :global(img) {
    border-color: var(--accent);
  }

  .issues {
    background: var(--warn-soft);
    border: 1px solid var(--warn-border);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
    margin: 1rem 0 0;
    font-size: var(--fs-sm);
  }

  .issues-title {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    color: var(--warn-text);
  }

  .issues ul {
    list-style: none;
    margin: 0.5rem 0;
    padding: 0;
  }

  .issues li {
    display: flex;
    gap: 0.4rem;
    padding: 0.1rem 0;
  }

  .severity {
    flex-shrink: 0;
    display: inline-flex;
    padding-top: 0.15rem;
    color: var(--warn-text);
  }

  .issues li.error,
  .issues li.error .severity {
    color: var(--danger-text);
  }
</style>
