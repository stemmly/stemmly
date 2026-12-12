<script lang="ts">
  import { app } from "../state.svelte";
  import {
    EVENT_LABELS_DE,
    FAMILY_EVENT_TAGS,
    INDIVIDUAL_EVENT_TAGS,
    ASSOCIATION_ROLES_DE,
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
    PARENTS_HEADING_DE,
    type ParentFamily,
    NAME_TYPES,
    NAME_TYPE_LABELS_DE,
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
  import CitationEditor from "./CitationEditor.svelte";
  import { invalidateMediaCache } from "../media";
  import { api, ApiError } from "../api";
  import { ask, message, IS_DESKTOP } from "../platform";
  import { desktop, errorText } from "../platform/desktop";

  const model = $derived(app.model);
  const person = $derived(model?.individual(app.detailXref ?? undefined));

  // Wichtig: Alle Anzeige-Daten hängen hier auch von `model` ab. Commits
  // mutieren den Baum in-place — `person` bleibt dieselbe Referenz und würde
  // allein kein Re-Rendering auslösen; `model` wechselt bei jedem Commit.
  const name = $derived(model && person ? nameOf(person) : null);
  const names = $derived(model && person ? namesOf(person) : []);
  const sex = $derived(model && person ? sexOf(person) : undefined);
  const events = $derived(model && person ? eventsOf(person) : []);
  const media = $derived(model && person ? mediaOf(person) : []);
  const note = $derived(model && person ? (notesOf(person)[0] ?? "") : "");
  const parentFams = $derived(model && person ? model.parentFamiliesOf(person) : []);
  const preferredFam = $derived(model && person ? model.parentFamily(person) : undefined);
  const PEDIGREES = ["birth", "adopted", "foster", "sealing"] as const;
  let newParentPedi = $state<"adopted" | "foster" | "birth">("adopted");
  /** Elternfamilien als Auswahl für das ADOP-Ereignis. */
  const adoptionChoices = $derived(
    parentFams.map((pf) => ({
      xref: pf.fam.xref!,
      label: `${PARENTS_HEADING_DE[pf.pedi]}: ${model!.parentsIn(pf.fam).map((p) => nameOf(p).full).join(" und ") || pf.fam.xref}`,
    })),
  );
  const families = $derived(model && person ? model.familiesAsSpouse(person) : []);
  /** Ereignisse je Partnerfamilie (hängt über `model` von jedem Commit ab). */
  const familyEvents = $derived(new Map(model ? families.map((f) => [f.xref!, eventsOf(f)]) : []));
  const lifespan = $derived(model && person ? lifespanOf(person) : "");

  let picker = $state<{
    title: string;
    defaultSex?: "M" | "F";
    action: (xref: string) => void;
  } | null>(null);

  let newEventTag = $state("BIRT");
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

  function commitAddEvent() {
    app.commit((m) => addEvent(m.individual(person!.xref!)!, newEventTag));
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
      title: "Bezugsperson wählen (Pate, Zeuge …)",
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
      title: "Elternteil hinzufügen",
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
      title: pedi === "adopted" ? "Adoptivelternteil wählen" : pedi === "foster" ? "Pflegeelternteil wählen" : "Elternteil wählen",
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
    const names = model!.parentsIn(pf.fam).map((p) => nameOf(p).full).join(" und ") || pf.fam.xref;
    if (!(await ask(`Verbindung zu den ${PARENTS_HEADING_DE[pf.pedi]} (${names}) lösen?`))) return;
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
      title: "Partner hinzufügen",
      defaultSex: sexOf(person!) === "F" ? "M" : "F",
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
      title: "Kind hinzufügen",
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
    if (
      !(await ask(
        `${nameOf(parent).full} als Elternteil entfernen?\n` +
          "Das gilt auch für Geschwister aus derselben Familie.",
      ))
    ) {
      return;
    }
    app.commit((m) => {
      const fam = m.family(famNode.xref!);
      if (!fam) return;
      unlinkSpouse(fam, m.individual(parent.xref!)!);
      removeFamilyIfEmpty(m, fam);
    });
  }

  async function removeSpouse(fam: GedcomNode, spouse: GedcomNode) {
    if (!(await ask(`${nameOf(spouse).full} als Partner entfernen?`))) return;
    app.commit((m) => {
      unlinkSpouse(m.family(fam.xref!)!, m.individual(spouse.xref!)!);
      removeFamilyIfEmpty(m, m.family(fam.xref!) ?? fam);
    });
  }

  async function removeChildLink(fam: GedcomNode, c: GedcomNode) {
    if (!(await ask(`${nameOf(c).full} als Kind entfernen?`))) return;
    app.commit((m) => {
      unlinkChild(m.family(fam.xref!)!, m.individual(c.xref!)!);
      removeFamilyIfEmpty(m, m.family(fam.xref!)!);
    });
  }

  // --- Fotos ---

  let fileInput = $state<HTMLInputElement | null>(null);

  /** Einstieg „+ Foto…": Server-Baum lädt hoch, Desktop kopiert nach medien/. */
  function addPhoto() {
    if (app.treeId) {
      fileInput?.click();
    } else if (IS_DESKTOP && app.localPath) {
      void addPhotosDesktop();
    } else {
      void message("Fotos können nur bei gespeicherten Bäumen hinzugefügt werden.");
    }
  }

  /** Verknüpft einen relativen Medienpfad als OBJE (erstes Foto = Hauptfoto). */
  function linkMedia(relPath: string) {
    const isFirst = mediaOf(person!).length === 0;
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
      const msg =
        e instanceof ApiError ? e.message : "Foto-Upload fehlgeschlagen (Netzwerkfehler).";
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
      await message(`Foto konnte nicht übernommen werden: ${errorText(e)}`);
    }
  }

  async function removePhoto(obje: GedcomNode) {
    if (!(await ask("Foto-Verweis entfernen? (Die Bilddatei selbst bleibt erhalten.)"))) return;
    app.commit((m) => removeNode(m.individual(person!.xref!)!, obje));
  }

  function makePrimary(obje: GedcomNode) {
    app.commit((m) => setPrimaryMedia(m.individual(person!.xref!)!, obje));
  }

  async function deletePerson() {
    if (
      !(await ask(
        `${nameOf(person!).full} endgültig löschen?\n` +
          "Alle Verweise (Familien, Eltern-/Kind-Beziehungen) werden entfernt.",
      ))
    ) {
      return;
    }
    const xref = person!.xref!;
    app.commit((m) => deleteIndividual(m, m.individual(xref)!));
    app.detailXref = null;
    app.editing = false;
  }
</script>

{#if person && model}
  <aside>
    <div class="head">
      <h2>Bearbeiten</h2>
      <button class="close" onclick={() => (app.editing = false)} title="Fertig">✓ Fertig</button>
    </div>

    <h3>Namen & Geschlecht</h3>
    {#each names as n (n.node)}
      <div class="name-block">
        <div class="ev-head">
          <select
            class="name-type"
            value={n.type ?? ""}
            title="Art des Namens"
            onchange={(e) => commitNameFields(n, { type: e.currentTarget.value })}
          >
            <option value="">{n.index === 0 ? "Hauptname" : "weiterer Name"}</option>
            {#each NAME_TYPES as t (t)}<option value={t}>{NAME_TYPE_LABELS_DE[t]}</option>{/each}
            {#if n.type && !(NAME_TYPES as readonly string[]).includes(n.type)}<option value={n.type}>{n.type}</option>{/if}
          </select>
          {#if n.index === 0}
            {#if names.length > 1}<span class="muted small">Hauptname</span>{/if}
          {:else}
            <button class="link" title="Diesen Namen als Hauptnamen verwenden" onclick={() => commitPrimaryName(n)}>Als Hauptname</button>
            <button class="x" title="Namen entfernen" onclick={() => commitRemoveName(n)}>×</button>
          {/if}
        </div>
        <div class="row">
          <input
            type="text"
            placeholder="Vorname(n)"
            value={n.given}
            onchange={(e) =>
              n.index === 0 ? commitName(e.currentTarget.value, n.surname) : commitNameFields(n, { given: e.currentTarget.value })}
          />
          <input
            type="text"
            placeholder="Nachname"
            value={n.surname}
            onchange={(e) =>
              n.index === 0 ? commitName(n.given, e.currentTarget.value) : commitNameFields(n, { surname: e.currentTarget.value })}
          />
          {#if n.index === 0}
            <select value={sex ?? ""} title="Geschlecht" onchange={(e) => commitSex(e.currentTarget.value)}>
              <option value="">–</option>
              <option value="M">♂ männlich</option>
              <option value="F">♀ weiblich</option>
              <option value="U">? unbekannt</option>
            </select>
          {/if}
        </div>
        <details class="name-extra" open={!!(n.prefix || n.surnamePrefix || n.suffix || n.nickname || n.callName)}>
          <summary>Titel, Namenszusatz, Ruf- und Spitzname</summary>
          <div class="row">
            <input type="text" placeholder="Titel (z. B. Dr.)" value={n.prefix ?? ""} onchange={(e) => commitNameFields(n, { prefix: e.currentTarget.value })} />
            <input type="text" placeholder="Zusatz (z. B. von)" value={n.surnamePrefix ?? ""} onchange={(e) => commitNameFields(n, { surnamePrefix: e.currentTarget.value })} />
            <input type="text" placeholder="Suffix (z. B. jr.)" value={n.suffix ?? ""} onchange={(e) => commitNameFields(n, { suffix: e.currentTarget.value })} />
          </div>
          <div class="row">
            <select value={n.callName ?? ""} title="Rufname: der Vorname, mit dem die Person gerufen wurde" onchange={(e) => commitNameFields(n, { callName: e.currentTarget.value })}>
              <option value="">Rufname: –</option>
              {#each givenWords(n) as w (w)}<option value={w}>Rufname: {w}</option>{/each}
              {#if n.callName && !givenWords(n).some((w) => w.toLowerCase() === n.callName!.toLowerCase())}<option value={n.callName}>Rufname: {n.callName}</option>{/if}
            </select>
            <input type="text" placeholder="Spitzname" value={n.nickname ?? ""} onchange={(e) => commitNameFields(n, { nickname: e.currentTarget.value })} />
          </div>
        </details>
      </div>
    {/each}
    <button class="add-name" onclick={commitAddName}>+ Weiterer Name (Ehename, Geburtsname …)</button>

    <h3>Ereignisse</h3>
    {#each events as ev (ev.node)}
      <EventEditor
        {ev}
        onchange={(f) => commitEvent(ev.node, f)}
        ondelete={() => commitDeleteEvent(ev.node)}
        adoption={ev.tag === "ADOP" ? { families: adoptionChoices, onchange: (fam, by) => commitAdoption(ev.node, fam, by) } : undefined}
      />
    {/each}
    <div class="row">
      <select bind:value={newEventTag}>
        {#each INDIVIDUAL_EVENT_TAGS as tag (tag)}
          <option value={tag}>{EVENT_LABELS_DE[tag]}</option>
        {/each}
      </select>
      <button onclick={commitAddEvent}>+ Ereignis</button>
    </div>

    <h3>Eltern</h3>
    {#each parentFams as pf (pf.fam.xref)}
      {@const ps = model.parentsIn(pf.fam)}
      <div class="parent-fam">
        <div class="ev-head">
          <select value={pf.pedi} title="Art der Elternschaft" onchange={(e) => commitPedigree(pf, e.currentTarget.value)}>
            {#each PEDIGREES as p (p)}<option value={p}>{PARENTS_HEADING_DE[p]}</option>{/each}
          </select>
          {#if parentFams.length > 1}
            <label class="small" title="Diese Eltern in Stammbaum und Ahnentafel zuerst zeigen">
              <input type="radio" name="preferred-parents" checked={pf.fam === preferredFam} onchange={() => commitPreferred(pf)} />
              bevorzugt
            </label>
          {/if}
          <button class="x" title="Verbindung zu dieser Elternfamilie lösen" onclick={() => removeParentFamily(pf)}>×</button>
        </div>
        <div class="chips">
          {#each ps as p (p.xref)}
            <span class="person-chip">
              {nameOf(p).full}
              <button class="x" title="Entfernen" onclick={() => removeParent(pf.fam, p)}>×</button>
            </span>
          {/each}
          {#if ps.length < 2}
            <button onclick={() => addParent(pf.fam)}>+ Elternteil</button>
          {/if}
        </div>
      </div>
    {/each}
    <div class="chips">
      {#if parentFams.length === 0}
        <button onclick={() => addParent()}>+ Elternteil</button>
      {/if}
      <select bind:value={newParentPedi} title="Art der weiteren Elternfamilie">
        <option value="adopted">Adoptiveltern</option>
        <option value="foster">Pflegeeltern</option>
        <option value="birth">Leibliche Eltern</option>
      </select>
      <button onclick={addParentFamily}>+ Weitere Eltern</button>
    </div>

    {#each families as fam (fam.xref)}
      {@const spouse = model.spouseIn(fam, person)}
      <h3>Familie{spouse ? ` mit ${nameOf(spouse).full}` : ""}</h3>
      <div class="chips">
        {#if spouse}
          <span class="person-chip">
            {nameOf(spouse).full}
            <button class="x" title="Partner entfernen" onclick={() => removeSpouse(fam, spouse)}>×</button>
          </span>
        {/if}
        {#each model.childrenIn(fam) as c (c.xref)}
          {@const pedi = model.pedigreeIn(c, fam.xref)}
          <span class="person-chip">
            <span class="role">{pedi === "adopted" ? "Adoptivkind" : pedi === "foster" ? "Pflegekind" : "Kind"}</span>
            {nameOf(c).full}
            <button class="x" title="Kind entfernen" onclick={() => removeChildLink(fam, c)}>×</button>
          </span>
        {/each}
        <button onclick={() => addChild(fam.xref)}>+ Kind</button>
      </div>
      {#each familyEvents.get(fam.xref!) ?? [] as ev (ev.node)}
        <EventEditor {ev} onchange={(f) => commitEvent(ev.node, f)} ondelete={() => commitDeleteFamilyEvent(fam, ev.node)} />
      {/each}
      <div class="row">
        <select bind:value={newFamilyEventTag[fam.xref!]}>
          {#each FAMILY_EVENT_TAGS as tag (tag)}
            <option value={tag}>{EVENT_LABELS_DE[tag]}</option>
          {/each}
        </select>
        <button onclick={() => commitAddFamilyEvent(fam)}>+ Familienereignis</button>
      </div>
    {/each}

    <div class="chips" style="margin-top: 0.8rem">
      <button onclick={addSpouse}>+ Partner</button>
      {#if families.length === 0}
        <button onclick={() => addChild()}>+ Kind</button>
      {/if}
    </div>

    <h3>Paten, Zeugen und andere Beziehungen</h3>
    {#each associations as a (a.node)}
      <div class="row asso">
        <input
          type="text"
          list="asso-roles"
          placeholder="Rolle (z. B. Taufpate)"
          value={a.rela ?? ""}
          title="Was diese Person für {name?.full ?? 'die Person'} ist"
          onchange={(e) => commitAssoRela(a, e.currentTarget.value)}
        />
        <span class="asso-person">
          {a.target ? nameOf(a.target).full : a.targetXref}{a.context ? ` (bei ${a.context})` : ""}
        </span>
        <button class="x" title="Beziehung entfernen" onclick={() => commitRemoveAsso(a)}>×</button>
      </div>
    {/each}
    <datalist id="asso-roles">
      {#each ASSOCIATION_ROLES_DE as r (r)}<option value={r}></option>{/each}
    </datalist>
    <button onclick={addAssociationPick}>+ Beziehung (Pate, Zeuge …)</button>
    {#if incoming.length}
      <div class="muted small incoming">
        {#each incoming as a (a.node)}
          <div>{inverseAssociationLabel(a)} {nameOf(a.owner).full}</div>
        {/each}
      </div>
    {/if}

    <h3>Fotos</h3>
    {#each media as m, i (i)}
      <div class="media-row">
        <MediaImg class="thumb" src={m.url} alt={m.title ?? ""} />
        <span class="media-name" title={m.url}>
          {m.title ?? m.url.split("/").pop()}
        </span>
        <button
          class="star"
          class:primary={m.primary}
          title={m.primary ? "Hauptfoto" : "Als Hauptfoto festlegen"}
          onclick={() => makePrimary(m.node)}
        >
          {m.primary ? "★" : "☆"}
        </button>
        <button class="x" title="Foto-Verweis entfernen" onclick={() => removePhoto(m.node)}>×</button>
      </div>
    {/each}
    <button onclick={addPhoto}>+ Foto…</button>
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

    <h3>Quellen zur Person</h3>
    <CitationEditor target={() => model?.individual(person?.xref)} label="Allgemeine Quellen" />

    <h3>Notiz</h3>
    <textarea
      rows="4"
      placeholder="Notiz zur Person…"
      value={note}
      onchange={(e) => commitNote(e.currentTarget.value)}
    ></textarea>

    <h3>Gefahrenzone</h3>
    <button class="danger" onclick={deletePerson}>
      {name?.full} {lifespan} löschen…
    </button>
  </aside>
{/if}

{#if picker}
  <PersonPicker
    title={picker.title}
    defaultSex={picker.defaultSex}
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
    overflow-y: auto;
    background: var(--panel);
    border-left: 1px solid var(--border);
    padding: 1rem;
  }

  .head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }

  .head h2 {
    margin: 0;
    font-size: 1.15rem;
  }

  h3 {
    font-size: 0.85rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
    margin: 1.2rem 0 0.4rem;
  }

  .name-block {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.35rem 0.5rem;
    margin-bottom: 0.4rem;
  }

  .name-type {
    font-size: 0.85rem;
  }

  .name-block .ev-head {
    align-items: center;
    gap: 0.4rem;
  }

  .name-block .ev-head .name-type {
    margin-right: auto;
  }

  .name-block .muted {
    color: var(--muted);
  }

  .name-block .small {
    font-size: 0.8rem;
  }

  .name-block .link {
    border: none;
    background: none;
    padding: 0 0.3rem;
    color: var(--accent);
    font-weight: 400;
    font-size: 0.82rem;
  }

  .name-extra summary {
    font-size: 0.8rem;
    color: var(--muted);
    cursor: pointer;
    margin: 0.15rem 0;
  }

  .add-name {
    font-size: 0.85rem;
    margin-bottom: 0.5rem;
  }

  .asso {
    align-items: center;
  }

  .asso input {
    flex: 0 0 9rem;
  }

  .asso-person {
    flex: 1;
    font-size: 0.9rem;
  }

  .incoming {
    margin-top: 0.4rem;
  }

  .parent-fam {
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.35rem 0.5rem;
    margin-bottom: 0.4rem;
  }

  .parent-fam .ev-head {
    align-items: center;
    gap: 0.4rem;
  }

  .parent-fam .ev-head select {
    margin-right: auto;
    font-size: 0.85rem;
  }

  .parent-fam .small {
    font-size: 0.8rem;
  }

  .row {
    display: flex;
    gap: 0.4rem;
    margin-bottom: 0.4rem;
  }

  .row input {
    flex: 1;
    min-width: 0;
  }

  /* Datumsfeld zeigt darunter Vorschau/Fehler — Ortsfeld oben ausrichten. */
  select {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
    padding: 0.3rem;
  }

  .ev-head {
    display: flex;
    justify-content: space-between;
    margin-bottom: 0.3rem;
  }

  .x {
    border: none;
    background: none;
    color: var(--muted);
    padding: 0 0.2rem;
    font-size: 1rem;
    line-height: 1;
  }

  .x:hover {
    color: #b3261e;
  }

  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
    align-items: center;
  }

  .role {
    color: var(--muted);
    font-size: 0.75rem;
  }

  textarea {
    width: 100%;
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.4rem 0.6rem;
    resize: vertical;
  }

  .media-row {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.25rem 0;
    border-bottom: 1px solid var(--neutral);
    margin-bottom: 0.3rem;
  }

  .media-row :global(img.thumb) {
    width: 40px;
    height: 40px;
    object-fit: cover;
    border-radius: 6px;
    border: 1px solid var(--border);
  }

  .media-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 0.85rem;
  }

  .star {
    border: none;
    background: none;
    font-size: 1.1rem;
    padding: 0 0.2rem;
    color: var(--muted);
  }

  .star.primary {
    color: #d4a017;
  }

  .danger {
    border-color: #b3261e;
    color: #b3261e;
    width: 100%;
  }

  .danger:hover {
    background: #fbeae9;
  }
</style>
