<script lang="ts">
  import { app } from "../state.svelte";
  import {
    eventLabels,
    FAMILY_EVENT_TAGS,
    INDIVIDUAL_EVENT_TAGS,
    associationRoles,
    associationsOf,
    associationsTo,
    addAssociation,
    removeAssociation,
    setAssociationRela,
    inverseAssociationLabel,
    type AssociationInfo,
    eventsOf,
    lifespanOf,
    mediaOf,
    nameOf,
    namesOf,
    notesOf,
    sexOf,
    parentsHeadings,
    type ParentFamily,
    NAME_TYPES,
    nameTypeLabels,
    type NameFields,
    type NameInfo,
  } from "@stemmly/gedcom-core";
  import { childValue, type GedcomNode } from "@stemmly/gedcom-core";
  import {
    addEvent,
    addMediaObject,
    setPrimaryMedia,
    createFamily,
    deleteIndividual,
    linkChild,
    linkSpouse,
    removeChild as removeNode,
    removeFamilyIfEmpty,
    setEventFields,
    setName,
    setPedigree,
    setPreferredParentFamily,
    setAdoptionFamily,
    setNameFields,
    addName,
    removeName,
    makePrimaryName,
    setNote,
    setSex,
    unlinkChild,
    unlinkSpouse,
  } from "@stemmly/gedcom-core";
  import PersonPicker from "./PersonPicker.svelte";
  import MediaImg from "./MediaImg.svelte";
  import EventEditor from "./EventEditor.svelte";
  import AgeCalcDialog from "./AgeCalcDialog.svelte";
  import CitationEditor from "./CitationEditor.svelte";
  import { invalidateMediaCache } from "../media";
  import { api, ApiError } from "../api";
  import { ask, message, IS_DEMO, IS_DESKTOP } from "../platform";
  import { desktop, errorText } from "../platform/desktop";
  import { i18n } from "../i18n.svelte";
  import Check from "@lucide/svelte/icons/check";
  import ChevronDown from "@lucide/svelte/icons/chevron-down";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import ImagePlus from "@lucide/svelte/icons/image-plus";
  import LinkOff from "@lucide/svelte/icons/link-off";
  import Plus from "@lucide/svelte/icons/plus";
  import Star from "@lucide/svelte/icons/star";
  import Trash from "@lucide/svelte/icons/trash";
  import X from "@lucide/svelte/icons/x";

  const model = $derived(app.model);
  const person = $derived(model?.individual(app.detailXref ?? undefined));

  // Wichtig: Alle Anzeige-Daten hängen hier auch von `model` ab. Commits
  // mutieren den Baum in-place — `person` bleibt dieselbe Referenz und würde
  // allein kein Re-Rendering auslösen; `model` wechselt bei jedem Commit.
  const name = $derived(model && person ? nameOf(person) : null);
  const names = $derived(model && person ? namesOf(person) : []);
  const sex = $derived(model && person ? sexOf(person) : undefined);
  const events = $derived(model && person ? eventsOf(person) : []);
  const media = $derived(model && person ? mediaOf(person, model) : []);
  const note = $derived(model && person ? (notesOf(person)[0] ?? "") : "");
  const parentFams = $derived(model && person ? model.parentFamiliesOf(person) : []);
  const preferredFam = $derived(model && person ? model.parentFamily(person) : undefined);
  const PEDIGREES = ["birth", "adopted", "foster", "sealing"] as const;
  let newParentPedi = $state<"adopted" | "foster" | "birth">("adopted");
  /** Elternfamilien als Auswahl für das ADOP-Ereignis. */
  const adoptionChoices = $derived(
    parentFams.map((pf) => ({
      xref: pf.fam.xref!,
      label: i18n.t.personEdit.parentsChoice(
        parentsHeadings()[pf.pedi],
        i18n.t.personEdit.joinNames(model!.parentsIn(pf.fam).map((p) => nameOf(p).full)) || pf.fam.xref!,
      ),
    })),
  );
  const families = $derived(model && person ? model.familiesAsSpouse(person) : []);
  /** Ereignisse je Partnerfamilie (hängt über `model` von jedem Commit ab). */
  const familyEvents = $derived(new Map(model ? families.map((f) => [f.xref!, eventsOf(f)]) : []));
  const lifespan = $derived(model && person ? lifespanOf(person) : "");

  let picker = $state<{
    title: string;
    defaultSex?: "M" | "F";
    /** Beziehung der neuen Person (Hinweis auf mögliche Duplikate). */
    relation?: "parent" | "child" | "spouse";
    action: (xref: string) => void;
  } | null>(null);

  /**
   * Schrittweise Offenlegung: Seltenes ist eingeklappt, solange dort nichts
   * steht. Hat der Benutzer einen Abschnitt selbst auf- oder zugeklappt,
   * bleibt es dabei (je Person gemerkt).
   */
  let toggled = $state<Record<string, boolean>>({});
  const isOpen = (key: string, hasData: boolean) => toggled[`${person?.xref}:${key}`] ?? hasData;
  const onToggle = (key: string) => (e: Event & { currentTarget: HTMLDetailsElement }) => {
    toggled[`${person?.xref}:${key}`] = e.currentTarget.open;
  };

  let newEventTag = $state("BIRT");
  /** Geburtsereignis, für das der Datumsrechner offen ist. */
  let ageCalcFor = $state.raw<GedcomNode | null>(null);
  /** Geburt und Tod sind mit einem Klick anzulegen, solange sie fehlen. */
  const quickEvents = $derived(["BIRT", "DEAT"].filter((tag) => !events.some((e) => e.tag === tag)));
  /** Ausgewähltes neues Familienereignis je Familie. */
  let newFamilyEventTag = $state<Record<string, string>>({});
  const associations = $derived(model && person ? associationsOf(model, person) : []);
  const incoming = $derived(model && person ? associationsTo(model, person.xref!) : []);

  function roleFor(indi: GedcomNode): "HUSB" | "WIFE" {
    return sexOf(indi) === "F" ? "WIFE" : "HUSB";
  }

  // --- Fakten ---

  function commitName(given: string, surname: string) {
    app.commit((m) => setName(m.individual(person!.xref!)!, given, surname));
  }

  function commitNameFields(n: NameInfo, fields: Partial<NameFields>) {
    app.commit(() => setNameFields(n.node, fields));
  }

  function commitAddName() {
    const primary = names[0];
    const type = sex === "F" && names.length === 1 ? "married" : "aka";
    app.commit((m) => {
      addName(m.individual(person!.xref!)!, { given: primary?.given ?? "", surname: type === "married" ? "" : (primary?.surname ?? ""), type });
    });
  }

  function commitRemoveName(n: NameInfo) {
    app.commit((m) => {
      removeName(m.individual(person!.xref!)!, n.node);
    });
  }

  function commitPrimaryName(n: NameInfo) {
    app.commit((m) => makePrimaryName(m.individual(person!.xref!)!, n.node));
  }

  /**
   * Die Art des Namens steht bei einem einzigen Namen unter den seltenen
   * Angaben; gibt es mehrere Namen, steht sie bei jedem Namen in der Kopfzeile.
   */
  const typeInExtras = $derived(names.length === 1);
  /** Stehen bei diesem Namen schon seltene Angaben (dann ist der Abschnitt offen)? */
  const hasNameExtras = (n: NameInfo) =>
    !!(n.prefix || n.surnamePrefix || n.suffix || n.nickname || n.callName || (typeInExtras && n.type));

  /** Vornamen als Auswahl für den Rufnamen. */
  const givenWords = (n: NameInfo) => [...new Set(n.given.split(/[\s-]+/).filter(Boolean))];

  function commitSex(value: string) {
    app.commit((m) =>
      setSex(m.individual(person!.xref!)!, value === "M" || value === "F" || value === "U" ? value : undefined),
    );
  }

  function commitEvent(ev: GedcomNode, fields: { date?: string; place?: string; detail?: string }) {
    // `date` ist bereits ein GEDCOM-Wert (DateInput wandelt die Eingabe um).
    app.commit(() => setEventFields(ev, fields));
  }

  function commitAddEvent(tag = newEventTag) {
    app.commit((m) => addEvent(m.individual(person!.xref!)!, tag));
  }

  function commitDeleteEvent(ev: GedcomNode) {
    app.commit((m) => removeNode(m.individual(person!.xref!)!, ev));
  }

  function commitAddFamilyEvent(fam: GedcomNode) {
    const tag = newFamilyEventTag[fam.xref!] ?? FAMILY_EVENT_TAGS[0];
    app.commit((m) => addEvent(m.family(fam.xref!)!, tag));
  }

  function commitDeleteFamilyEvent(fam: GedcomNode, ev: GedcomNode) {
    app.commit((m) => removeNode(m.family(fam.xref!)!, ev));
  }

  function commitAssoRela(a: AssociationInfo, rela: string) {
    app.commit(() => setAssociationRela(a.node, rela));
  }

  function commitRemoveAsso(a: AssociationInfo) {
    app.commit((m) => removeAssociation(m.individual(person!.xref!)!, a.node));
  }

  function addAssociationPick() {
    picker = {
      title: i18n.t.personEdit.pickAssociation,
      action: (xref) =>
        app.commit((m) => {
          addAssociation(m.individual(person!.xref!)!, xref, "");
        }),
    };
  }

  function commitNote(text: string) {
    app.commit((m) => setNote(m.individual(person!.xref!)!, text));
  }

  // --- Beziehungen ---

  /** Elternteil in eine bestehende Elternfamilie (oder eine neue leibliche) eintragen. */
  function addParent(famNode?: GedcomNode) {
    picker = {
      title: i18n.t.personEdit.pickParent,
      relation: "parent",
      action: (xref) =>
        app.commit((m) => {
          const me = m.individual(person!.xref!)!;
          const parent = m.individual(xref)!;
          let fam = famNode ? m.family(famNode.xref!) : undefined;
          if (!fam) {
            fam = createFamily(m);
            linkChild(fam, me);
          }
          linkSpouse(fam, parent, roleFor(parent));
        }),
    };
  }

  /** Neue Elternfamilie (Adoptiv-, Pflege- oder leibliche Eltern) mit erstem Elternteil. */
  function addParentFamily() {
    const pedi = newParentPedi;
    picker = {
      title: i18n.t.personEdit.pickNewParent(pedi),
      relation: "parent",
      action: (xref) =>
        app.commit((m) => {
          const me = m.individual(person!.xref!)!;
          const parent = m.individual(xref)!;
          const fam = createFamily(m);
          linkChild(fam, me, pedi === "birth" ? undefined : pedi);
          linkSpouse(fam, parent, roleFor(parent));
        }),
    };
  }

  function commitPedigree(pf: ParentFamily, value: string) {
    // „leiblich“ ist der GEDCOM-Standard: PEDI dann weglassen
    app.commit((m) => setPedigree(m.individual(person!.xref!)!, pf.fam.xref!, value === "birth" ? "" : value));
  }

  function commitPreferred(pf: ParentFamily) {
    app.commit((m) => setPreferredParentFamily(m.individual(person!.xref!)!, pf.fam.xref!));
  }

  async function removeParentFamily(pf: ParentFamily) {
    const names = i18n.t.personEdit.joinNames(model!.parentsIn(pf.fam).map((p) => nameOf(p).full)) || pf.fam.xref!;
    if (!(await ask(i18n.t.personEdit.askUnlinkParentFamily(parentsHeadings()[pf.pedi], names)))) return;
    app.commit((m) => {
      const fam = m.family(pf.fam.xref!)!;
      unlinkChild(fam, m.individual(person!.xref!)!);
      removeFamilyIfEmpty(m, fam);
    });
  }

  /** ADOP-Ereignis: Adoptivfamilie und wer adoptiert hat. */
  function commitAdoption(ev: GedcomNode, famXref: string, by: string) {
    app.commit(() => setAdoptionFamily(ev, famXref || undefined, by === "HUSB" || by === "WIFE" ? by : "BOTH"));
  }

  function addSpouse() {
    picker = {
      title: i18n.t.personEdit.pickSpouse,
      defaultSex: sexOf(person!) === "F" ? "M" : "F",
      relation: "spouse",
      action: (xref) =>
        app.commit((m) => {
          const me = m.individual(person!.xref!)!;
          const spouse = m.individual(xref)!;
          const fam = createFamily(m);
          const myRole = roleFor(me);
          linkSpouse(fam, me, myRole);
          linkSpouse(fam, spouse, myRole === "HUSB" ? "WIFE" : "HUSB");
        }),
    };
  }

  function addChild(famXref?: string) {
    picker = {
      title: i18n.t.personEdit.pickChild,
      relation: "child",
      action: (xref) =>
        app.commit((m) => {
          const me = m.individual(person!.xref!)!;
          let fam = m.family(famXref);
          if (!fam) {
            fam = createFamily(m);
            linkSpouse(fam, me, roleFor(me));
          }
          linkChild(fam, m.individual(xref)!);
        }),
    };
  }

  async function removeParent(famNode: GedcomNode, parent: GedcomNode) {
    if (!(await ask(i18n.t.personEdit.askRemoveParent(nameOf(parent).full)))) return;
    app.commit((m) => {
      const fam = m.family(famNode.xref!);
      if (!fam) return;
      unlinkSpouse(fam, m.individual(parent.xref!)!);
      removeFamilyIfEmpty(m, fam);
    });
  }

  async function removeSpouse(fam: GedcomNode, spouse: GedcomNode) {
    if (!(await ask(i18n.t.personEdit.askRemoveSpouse(nameOf(spouse).full)))) return;
    app.commit((m) => {
      unlinkSpouse(m.family(fam.xref!)!, m.individual(spouse.xref!)!);
      removeFamilyIfEmpty(m, m.family(fam.xref!) ?? fam);
    });
  }

  async function removeChildLink(fam: GedcomNode, c: GedcomNode) {
    if (!(await ask(i18n.t.personEdit.askRemoveChild(nameOf(c).full)))) return;
    app.commit((m) => {
      unlinkChild(m.family(fam.xref!)!, m.individual(c.xref!)!);
      removeFamilyIfEmpty(m, m.family(fam.xref!)!);
    });
  }

  // --- Fotos ---

  let fileInput = $state<HTMLInputElement | null>(null);

  /** Einstieg „Foto…“: Server-Baum lädt hoch, Desktop kopiert nach medien/. */
  function addPhoto() {
    if (app.treeId) {
      fileInput?.click();
    } else if (IS_DESKTOP && app.localPath) {
      void addPhotosDesktop();
    } else {
      void message(IS_DEMO ? i18n.t.demo.noPhotos : i18n.t.personEdit.photosNeedSavedTree);
    }
  }

  /** Verknüpft einen relativen Medienpfad als OBJE (erstes Foto = Hauptfoto). */
  function linkMedia(relPath: string) {
    const isFirst = mediaOf(person!, model ?? undefined).length === 0;
    app.commit((m) =>
      addMediaObject(m.individual(person!.xref!)!, {
        file: relPath,
        form: relPath.split(".").pop()?.toLowerCase(),
        primary: isFirst,
      }),
    );
  }

  /** Server-Upload: jede gewählte Datei hochladen und als OBJE verknüpfen. */
  async function uploadPhotos(files: FileList) {
    try {
      for (const file of Array.from(files)) {
        const media = await api.uploadMedia(app.treeId!, file);
        linkMedia(media.relPath);
      }
      invalidateMediaCache();
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : i18n.t.personEdit.uploadFailed;
      await message(msg);
    }
  }

  /** Desktop: Bilder wählen, nach <ged-ordner>/medien/ kopieren, verknüpfen. */
  async function addPhotosDesktop() {
    try {
      for (const source of await desktop.pickImages()) {
        linkMedia(await desktop.importMedia(app.localPath!, source));
      }
      invalidateMediaCache();
    } catch (e) {
      await message(i18n.t.personEdit.importFailed(errorText(e)));
    }
  }

  async function removePhoto(obje: GedcomNode) {
    if (!(await ask(i18n.t.personEdit.askRemovePhoto))) return;
    app.commit((m) => removeNode(m.individual(person!.xref!)!, obje));
  }

  function makePrimary(obje: GedcomNode) {
    app.commit((m) => setPrimaryMedia(m.individual(person!.xref!)!, obje));
  }

  async function deletePerson() {
    if (!(await ask(i18n.t.personEdit.askDeletePerson(nameOf(person!).full)))) return;
    const xref = person!.xref!;
    app.commit((m) => deleteIndividual(m, m.individual(xref)!));
    app.detailXref = null;
    app.editing = false;
  }
</script>

{#snippet removeButton(title: string, who: string, onclick: () => void)}
  <button class="ghost icon danger quiet" {title} aria-label={i18n.t.personEdit.removeNamed(title, who)} {onclick}>
    <X size={14} />
  </button>
{/snippet}

{#snippet nameTypeSelect(n: NameInfo)}
  <select
    class="name-type"
    value={n.type ?? ""}
    title={i18n.t.personEdit.nameType}
    aria-label={i18n.t.personEdit.nameType}
    onchange={(e) => commitNameFields(n, { type: e.currentTarget.value })}
  >
    <option value="">{n.index === 0 ? i18n.t.personEdit.primaryName : i18n.t.personEdit.additionalName}</option>
    {#each NAME_TYPES as t (t)}<option value={t}>{nameTypeLabels()[t]}</option>{/each}
    {#if n.type && !(NAME_TYPES as readonly string[]).includes(n.type)}<option value={n.type}>{n.type}</option>{/if}
  </select>
{/snippet}

{#if person && model}
  <aside>
    <header class="head">
      <div class="titles">
        <h2>{i18n.t.common.edit}</h2>
        <p class="who">{name?.full}{#if lifespan}{" · "}<span class="muted">{lifespan}</span>{/if}</p>
      </div>
      <button class="primary" onclick={() => (app.editing = false)}>
        <Check size={16} />
        {i18n.t.personEdit.done}
      </button>
    </header>

    <div class="body">
      <section>
        <h3>{i18n.t.personEdit.namesAndSex}</h3>
        {#each names as n (n.node)}
          {@const primary = n.index === 0}
          <div class="name-block" class:card={!primary}>
            {#if !primary}
              <div class="card-head">
                {@render nameTypeSelect(n)}
                <button class="link" title={i18n.t.personEdit.makePrimaryNameTitle} onclick={() => commitPrimaryName(n)}>
                  {i18n.t.personEdit.makePrimaryName}
                </button>
                <button
                  class="ghost icon danger quiet"
                  title={i18n.t.personEdit.removeName}
                  aria-label={i18n.t.personEdit.removeName}
                  onclick={() => commitRemoveName(n)}
                >
                  <Trash size={15} />
                </button>
              </div>
            {:else if !typeInExtras}
              <div class="card-head plain">
                {@render nameTypeSelect(n)}
                {#if n.type}<span class="muted">{i18n.t.personEdit.primaryName}</span>{/if}
              </div>
            {/if}
            <div class="row">
              <label class="field">
                <span>{i18n.t.common.givenNames}</span>
                <input
                  type="text"
                  value={n.given}
                  onchange={(e) =>
                    primary ? commitName(e.currentTarget.value, n.surname) : commitNameFields(n, { given: e.currentTarget.value })}
                />
              </label>
              <label class="field">
                <span>{i18n.t.common.surname}</span>
                <input
                  type="text"
                  value={n.surname}
                  onchange={(e) =>
                    primary ? commitName(n.given, e.currentTarget.value) : commitNameFields(n, { surname: e.currentTarget.value })}
                />
              </label>
            </div>
            {#if primary}
              <label class="field narrow">
                <span>{i18n.t.personEdit.sex}</span>
                <select value={sex ?? ""} onchange={(e) => commitSex(e.currentTarget.value)}>
                  <option value="">–</option>
                  <option value="M">{i18n.t.personEdit.sexMale}</option>
                  <option value="F">{i18n.t.personEdit.sexFemale}</option>
                  <option value="U">{i18n.t.personEdit.sexUnknown}</option>
                </select>
              </label>
            {/if}
            <details class="more" open={isOpen(`name${n.index}`, hasNameExtras(n))} ontoggle={onToggle(`name${n.index}`)}>
              <summary>
                <span class="chev"><ChevronRight size={14} /></span>
                {i18n.t.personEdit.nameExtras}
              </summary>
              <div class="stack">
                <div class="row">
                  <label class="field">
                    <span>{i18n.t.personEdit.titleLabel}</span>
                    <input
                      type="text"
                      placeholder={i18n.t.personEdit.titlePlaceholder}
                      value={n.prefix ?? ""}
                      onchange={(e) => commitNameFields(n, { prefix: e.currentTarget.value })}
                    />
                  </label>
                  <label class="field">
                    <span>{i18n.t.personEdit.surnamePrefixLabel}</span>
                    <input
                      type="text"
                      placeholder={i18n.t.personEdit.surnamePrefixPlaceholder}
                      value={n.surnamePrefix ?? ""}
                      onchange={(e) => commitNameFields(n, { surnamePrefix: e.currentTarget.value })}
                    />
                  </label>
                  <label class="field">
                    <span>{i18n.t.personEdit.suffixLabel}</span>
                    <input
                      type="text"
                      placeholder={i18n.t.personEdit.suffixPlaceholder}
                      value={n.suffix ?? ""}
                      onchange={(e) => commitNameFields(n, { suffix: e.currentTarget.value })}
                    />
                  </label>
                </div>
                <div class="row">
                  <label class="field" title={i18n.t.personEdit.callNameTitle}>
                    <span>{i18n.t.personEdit.callNameLabel}</span>
                    <select value={n.callName ?? ""} onchange={(e) => commitNameFields(n, { callName: e.currentTarget.value })}>
                      <option value="">–</option>
                      {#each givenWords(n) as w (w)}<option value={w}>{w}</option>{/each}
                      {#if n.callName && !givenWords(n).some((w) => w.toLowerCase() === n.callName!.toLowerCase())}<option value={n.callName}>{n.callName}</option>{/if}
                    </select>
                  </label>
                  <label class="field">
                    <span>{i18n.t.personEdit.nickname}</span>
                    <input type="text" value={n.nickname ?? ""} onchange={(e) => commitNameFields(n, { nickname: e.currentTarget.value })} />
                  </label>
                </div>
                {#if typeInExtras}
                  <div class="field narrow">
                    <span>{i18n.t.personEdit.nameType}</span>
                    {@render nameTypeSelect(n)}
                  </div>
                {/if}
              </div>
            </details>
          </div>
        {/each}
        <div>
          <button class="chip-add" onclick={commitAddName}>
            <Plus size={14} />
            {i18n.t.personEdit.addName}
          </button>
        </div>
      </section>

      <section>
        <h3>{i18n.t.common.events}</h3>
        {#each events as ev (ev.node)}
          <EventEditor
            {ev}
            onchange={(f) => commitEvent(ev.node, f)}
            ondelete={() => commitDeleteEvent(ev.node)}
            adoption={ev.tag === "ADOP" ? { families: adoptionChoices, onchange: (fam, by) => commitAdoption(ev.node, fam, by) } : undefined}
            onagecalc={ev.tag === "BIRT" ? () => (ageCalcFor = ev.node) : undefined}
          />
        {/each}
        {#if quickEvents.length > 0}
          <div class="chips">
            {#each quickEvents as tag (tag)}
              <button class="chip-add" title={i18n.t.personEdit.addNamedEvent(eventLabels()[tag])} onclick={() => commitAddEvent(tag)}>
                <Plus size={14} />
                {eventLabels()[tag]}
              </button>
            {/each}
          </div>
        {/if}
        <div class="row add-row">
          <select bind:value={newEventTag} aria-label={i18n.t.personEdit.newEventType} title={i18n.t.personEdit.newEventType}>
            {#each INDIVIDUAL_EVENT_TAGS as tag (tag)}
              <option value={tag}>{eventLabels()[tag]}</option>
            {/each}
          </select>
          <button title={i18n.t.personEdit.addEvent} aria-label={i18n.t.personEdit.addEvent} onclick={() => commitAddEvent()}>
            <Plus size={14} />
            {i18n.t.common.add}
          </button>
        </div>
      </section>

      <section>
        <h3>{i18n.t.common.parents}</h3>
        {#each parentFams as pf (pf.fam.xref)}
          {@const ps = model.parentsIn(pf.fam)}
          <div class="parent-fam" class:card={parentFams.length > 1}>
            <div class="fam-row">
              <div class="chips">
                {#each ps as p (p.xref)}
                  <span class="person-chip">
                    <span class="chip-name">{nameOf(p).full}</span>
                    {@render removeButton(i18n.t.common.remove, nameOf(p).full, () => removeParent(pf.fam, p))}
                  </span>
                {/each}
                {#if ps.length < 2}
                  <button class="chip-add" onclick={() => addParent(pf.fam)}>
                    <Plus size={14} />
                    {i18n.t.personEdit.addParentButton}
                  </button>
                {/if}
              </div>
              <button
                class="ghost icon danger quiet"
                title={i18n.t.personEdit.unlinkParentFamilyTitle}
                aria-label={i18n.t.personEdit.unlinkParentFamilyTitle}
                onclick={() => removeParentFamily(pf)}
              >
                <LinkOff size={15} />
              </button>
            </div>
            <details
              class="more"
              open={isOpen(`pedi${pf.fam.xref}`, pf.pedi !== "birth" || parentFams.length > 1)}
              ontoggle={onToggle(`pedi${pf.fam.xref}`)}
            >
              <summary>
                <span class="chev"><ChevronRight size={14} /></span>
                {i18n.t.personEdit.pedigreeTitle}
              </summary>
              <div class="row center">
                <select
                  value={pf.pedi}
                  title={i18n.t.personEdit.pedigreeTitle}
                  aria-label={i18n.t.personEdit.pedigreeTitle}
                  onchange={(e) => commitPedigree(pf, e.currentTarget.value)}
                >
                  {#each PEDIGREES as p (p)}<option value={p}>{parentsHeadings()[p]}</option>{/each}
                </select>
                {#if parentFams.length > 1}
                  <label class="check" title={i18n.t.personEdit.preferredTitle}>
                    <input type="radio" name="preferred-parents" checked={pf.fam === preferredFam} onchange={() => commitPreferred(pf)} />
                    {i18n.t.personEdit.preferred}
                  </label>
                {/if}
              </div>
            </details>
          </div>
        {/each}
        {#if parentFams.length === 0}
          <div class="chips">
            <button class="chip-add" onclick={() => addParent()}>
              <Plus size={14} />
              {i18n.t.personEdit.addParentButton}
            </button>
          </div>
        {/if}
        <details class="more" open={isOpen("moreParents", false)} ontoggle={onToggle("moreParents")}>
          <summary>
            <span class="chev"><ChevronRight size={14} /></span>
            {i18n.t.personEdit.moreParents}
          </summary>
          <div class="row add-row">
            <select
              bind:value={newParentPedi}
              title={i18n.t.personEdit.newParentFamilyTitle}
              aria-label={i18n.t.personEdit.newParentFamilyTitle}
            >
              <option value="adopted">{i18n.t.personEdit.adoptiveParents}</option>
              <option value="foster">{i18n.t.personEdit.fosterParents}</option>
              <option value="birth">{i18n.t.personEdit.birthParents}</option>
            </select>
            <button onclick={addParentFamily}>
              <Plus size={14} />
              {i18n.t.personEdit.addParentFamily}
            </button>
          </div>
        </details>
      </section>

      <section>
        <h3>{i18n.t.personEdit.partnersAndChildren}</h3>
        {#each families as fam (fam.xref)}
          {@const spouse = model.spouseIn(fam, person)}
          <div class="family">
            <h4>{i18n.t.personEdit.familyWith(spouse ? nameOf(spouse).full : undefined)}</h4>
            <div class="chips">
              {#if spouse}
                <span class="person-chip">
                  <span class="chip-name">{nameOf(spouse).full}</span>
                  {@render removeButton(i18n.t.personEdit.removeSpouseTitle, nameOf(spouse).full, () => removeSpouse(fam, spouse))}
                </span>
              {/if}
              {#each model.childrenIn(fam) as c (c.xref)}
                {@const pedi = model.pedigreeIn(c, fam.xref)}
                <span class="person-chip">
                  <span class="role">{i18n.t.personEdit.childRole(pedi)}</span>
                  <span class="chip-name">{nameOf(c).full}</span>
                  {@render removeButton(i18n.t.personEdit.removeChildTitle, nameOf(c).full, () => removeChildLink(fam, c))}
                </span>
              {/each}
              <button class="chip-add" onclick={() => addChild(fam.xref)}>
                <Plus size={14} />
                {i18n.t.personEdit.addChildButton}
              </button>
            </div>
            {#each familyEvents.get(fam.xref!) ?? [] as ev (ev.node)}
              <EventEditor {ev} onchange={(f) => commitEvent(ev.node, f)} ondelete={() => commitDeleteFamilyEvent(fam, ev.node)} />
            {/each}
            <div class="row add-row">
              <select
                bind:value={newFamilyEventTag[fam.xref!]}
                aria-label={i18n.t.personEdit.newFamilyEventType}
                title={i18n.t.personEdit.newFamilyEventType}
              >
                {#each FAMILY_EVENT_TAGS as tag (tag)}
                  <option value={tag}>{eventLabels()[tag]}</option>
                {/each}
              </select>
              <button
                title={i18n.t.personEdit.addFamilyEvent}
                aria-label={i18n.t.personEdit.addFamilyEvent}
                onclick={() => commitAddFamilyEvent(fam)}
              >
                <Plus size={14} />
                {i18n.t.common.add}
              </button>
            </div>
          </div>
        {/each}
        <div class="chips">
          <button class="chip-add" onclick={addSpouse}>
            <Plus size={14} />
            {i18n.t.personEdit.addSpouseButton}
          </button>
          {#if families.length === 0}
            <button class="chip-add" onclick={() => addChild()}>
              <Plus size={14} />
              {i18n.t.personEdit.addChildButton}
            </button>
          {/if}
        </div>
      </section>

      <section>
        <h3>{i18n.t.common.photos}</h3>
        {#if media.length > 0}
          <ul class="media">
            {#each media as m, i (i)}
              {@const fileName = m.title ?? m.url.split("/").pop() ?? ""}
              <li class="media-row">
                <MediaImg class="thumb" src={m.url} alt={m.title ?? ""} />
                <span class="media-name" title={m.url}>{fileName}</span>
                <button
                  class="ghost icon star"
                  class:on={m.primary}
                  title={m.primary ? i18n.t.personEdit.primaryPhoto : i18n.t.personEdit.makePrimaryPhoto}
                  aria-label={m.primary ? i18n.t.personEdit.primaryPhoto : i18n.t.personEdit.makePrimaryPhoto}
                  aria-pressed={m.primary}
                  onclick={() => makePrimary(m.node)}
                >
                  <Star size={16} fill={m.primary ? "currentColor" : "none"} />
                </button>
                <button
                  class="ghost icon danger quiet"
                  title={i18n.t.personEdit.removePhotoTitle}
                  aria-label={i18n.t.personEdit.removeNamed(i18n.t.personEdit.removePhotoTitle, fileName)}
                  onclick={() => removePhoto(m.node)}
                >
                  <Trash size={15} />
                </button>
              </li>
            {/each}
          </ul>
        {/if}
        <div>
          <button onclick={addPhoto}>
            <ImagePlus size={16} />
            {i18n.t.personEdit.addPhoto}
          </button>
        </div>
        <input
          bind:this={fileInput}
          type="file"
          accept="image/jpeg,image/png,image/gif,image/webp"
          multiple
          hidden
          onchange={(e) => {
            const input = e.currentTarget;
            if (input.files?.length) uploadPhotos(input.files);
            input.value = "";
          }}
        />
      </section>

      <section>
        <h3>{i18n.t.personEdit.note}</h3>
        <textarea
          rows="4"
          placeholder={i18n.t.personEdit.notePlaceholder}
          aria-label={i18n.t.personEdit.note}
          value={note}
          onchange={(e) => commitNote(e.currentTarget.value)}
        ></textarea>
      </section>

      <section>
        <h3>{i18n.t.personEdit.personSources}</h3>
        <CitationEditor target={() => model?.individual(person?.xref)} label={i18n.t.personEdit.generalSources} />
      </section>

      <details class="section" open={isOpen("asso", associations.length > 0 || incoming.length > 0)} ontoggle={onToggle("asso")}>
        <summary>
          <h3>{i18n.t.personEdit.associations}</h3>
          <span class="chev down"><ChevronDown size={16} /></span>
        </summary>
        <div class="stack">
          {#each associations as a (a.node)}
            {@const target = a.target ? nameOf(a.target).full : (a.targetXref ?? "")}
            <div class="row center asso">
              <input
                type="text"
                list="asso-roles"
                placeholder={i18n.t.personEdit.assoRolePlaceholder}
                aria-label={i18n.t.personEdit.assoRoleLabel(target)}
                value={a.rela ?? ""}
                title={i18n.t.personEdit.assoRoleTitle(name?.full)}
                onchange={(e) => commitAssoRela(a, e.currentTarget.value)}
              />
              <span class="asso-person">
                {target}{a.context ? i18n.t.personEdit.assoContext(a.context) : ""}
              </span>
              {@render removeButton(i18n.t.personEdit.removeAssociation, target, () => commitRemoveAsso(a))}
            </div>
          {/each}
          <datalist id="asso-roles">
            {#each associationRoles() as r (r)}<option value={r}></option>{/each}
          </datalist>
          <div>
            <button class="chip-add" onclick={addAssociationPick}>
              <Plus size={14} />
              {i18n.t.personEdit.addAssociation}
            </button>
          </div>
          {#if incoming.length}
            <ul class="incoming">
              {#each incoming as a (a.node)}
                <li>{inverseAssociationLabel(a)} {nameOf(a.owner).full}</li>
              {/each}
            </ul>
          {/if}
        </div>
      </details>

      <section class="danger-zone">
        <h3>{i18n.t.personEdit.dangerZone}</h3>
        <div>
          <button class="danger" onclick={deletePerson}>
            <Trash size={16} />
            {i18n.t.personEdit.deleteButton(name?.full ?? "", lifespan)}
          </button>
        </div>
      </section>
    </div>
  </aside>
{/if}

{#if ageCalcFor && person}
  <AgeCalcDialog {person} birth={ageCalcFor} onclose={() => (ageCalcFor = null)} />
{/if}

{#if picker}
  <PersonPicker
    title={picker.title}
    defaultSex={picker.defaultSex}
    relation={picker.relation && person ? { kind: picker.relation, of: person.xref! } : undefined}
    onpick={(xref) => {
      picker!.action(xref);
      picker = null;
    }}
    oncancel={() => (picker = null)}
  />
{/if}

<style>
  aside {
    width: 24rem;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    background: var(--panel);
    border-left: 1px solid var(--border);
  }

  /* Kopf bleibt beim Scrollen stehen: „Fertig“ ist immer erreichbar */
  .head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.75rem 1rem;
    border-bottom: 1px solid var(--border);
  }

  .titles {
    flex: 1;
    min-width: 0;
  }

  .head h2 {
    margin: 0;
    font-size: var(--fs-lg);
  }

  .who {
    margin: 0;
    font-size: var(--fs-sm);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .body {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    padding: 0 1rem 1.5rem;
  }

  /* --- Abschnitte --- */

  section,
  details.section {
    margin-top: 1.5rem;
  }

  section,
  .stack,
  .name-block,
  .parent-fam,
  .family {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  h3 {
    margin: 0;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }

  h4 {
    margin: 0;
    font-size: var(--fs-md);
    font-weight: 600;
  }

  .family + .family,
  .family + .chips {
    margin-top: 0.5rem;
  }

  .card {
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel-2);
    padding: 0.5rem 0.75rem;
  }

  .card-head {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    margin-right: -0.5rem;
  }

  .card-head .name-type {
    flex: 1;
    min-width: 0;
  }

  .card-head .link {
    flex-shrink: 0;
    font-size: var(--fs-sm);
    white-space: nowrap;
  }

  .card-head.plain {
    margin-right: 0;
    font-size: var(--fs-sm);
  }

  .card-head.plain .name-type {
    flex: none;
    width: calc(50% - 0.25rem);
  }

  /* --- Eingeklapptes --- */

  summary {
    display: flex;
    align-items: flex-start;
    gap: 0.25rem;
    cursor: pointer;
    list-style: none;
  }

  summary::-webkit-details-marker {
    display: none;
  }

  .more > summary {
    font-size: var(--fs-sm);
    color: var(--muted);
    padding: 0.25rem 0;
  }

  .more > summary:hover,
  details.section > summary:hover h3 {
    color: var(--text);
  }

  .more[open] > summary {
    margin-bottom: 0.25rem;
  }

  details.section > summary {
    justify-content: space-between;
    gap: 0.5rem;
  }

  details.section[open] > summary {
    margin-bottom: 0.5rem;
  }

  /* auf Höhe der ersten Textzeile, auch wenn die Beschriftung umbricht */
  .chev {
    display: inline-flex;
    align-items: center;
    flex-shrink: 0;
    height: 1.45em;
    color: var(--muted);
    transition: transform 0.12s;
  }

  details[open] > summary .chev {
    transform: rotate(90deg);
  }

  details[open] > summary .chev.down {
    transform: rotate(180deg);
  }

  /* --- Felder --- */

  .row {
    display: flex;
    gap: 0.5rem;
    align-items: flex-end;
  }

  .row.center {
    align-items: center;
  }

  .field {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .field > span {
    font-size: var(--fs-xs);
    color: var(--muted);
  }

  .field input,
  .field select {
    width: 100%;
  }

  .field.narrow {
    flex: none;
    width: calc(50% - 0.25rem);
  }

  .add-row select {
    flex: 1;
    min-width: 0;
  }

  .add-row button {
    flex-shrink: 0;
  }

  textarea {
    width: 100%;
    resize: vertical;
  }

  .check {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    font-size: var(--fs-sm);
    white-space: nowrap;
  }

  /* --- Personen und Hinzufügen-Knöpfe --- */

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    align-items: center;
  }

  .fam-row {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
  }

  .fam-row .chips {
    flex: 1;
    min-width: 0;
  }

  /* hier nicht klickbar, deshalb ohne die Hervorhebung beim Überfahren */
  .person-chip,
  .person-chip:hover {
    align-items: center;
    max-width: 100%;
    padding: 0.1rem 0.15rem 0.1rem 0.7rem;
    background: var(--neutral);
    border-color: var(--border);
  }

  .chip-name {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .person-chip button {
    min-width: 1.5rem;
    min-height: 1.5rem;
    padding: 0.1rem;
    border-radius: 999px;
  }

  .role {
    color: var(--muted);
    font-size: var(--fs-xs);
  }

  .chip-add {
    border-style: dashed;
    border-color: var(--border-strong);
    border-radius: 999px;
    padding: 0.2rem 0.7rem 0.2rem 0.5rem;
    background: transparent;
    color: var(--muted);
    font-size: var(--fs-sm);
    text-align: left;
  }

  .chip-add:hover:not(:disabled) {
    color: var(--text);
  }

  .quiet {
    color: var(--muted);
  }

  .quiet:hover:not(:disabled) {
    color: var(--danger-text);
  }

  /* --- Paten, Zeugen --- */

  .asso input {
    flex: 0 0 9rem;
    min-width: 0;
  }

  .asso-person {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .incoming {
    list-style: none;
    margin: 0;
    padding: 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  /* --- Fotos --- */

  .media {
    list-style: none;
    margin: 0;
    padding: 0;
  }

  .media-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0;
  }

  .media-row + .media-row {
    border-top: 1px solid var(--border);
  }

  .media-row :global(img.thumb) {
    width: 2.5rem;
    height: 2.5rem;
    object-fit: cover;
    border-radius: var(--r-sm);
    border: 1px solid var(--border);
  }

  .media-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: var(--fs-sm);
  }

  .star {
    color: var(--muted);
  }

  .star.on {
    color: var(--accent-text);
  }

  .danger-zone {
    padding-top: 1rem;
    border-top: 1px solid var(--border);
  }

  .danger-zone button {
    max-width: 100%;
    text-align: left;
  }
</style>
