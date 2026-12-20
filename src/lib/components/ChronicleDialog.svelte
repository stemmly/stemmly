<script lang="ts">
  /**
   * Familienchronik als Buch: Ausgangsperson, Umfang, Kapitel, Schutz
   * lebender Personen und Seitenformat wählen, Inhalt in der Vorschau prüfen
   * und als druckfertiges PDF speichern.
   */
  import { chronicleOf, lifespanOf, livingPersons, nameOf, type ChronicleScope } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { message, saveBinaryFile } from "../platform";
  import { chronicleToPdf, type BookFormat } from "../chronicle-pdf";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";
  import PersonPicker from "./PersonPicker.svelte";
  import BookOpen from "@lucide/svelte/icons/book-open";
  import Download from "@lucide/svelte/icons/download";

  let { onclose }: { onclose: () => void } = $props();

  const t = $derived(i18n.t.chronicleDialog);

  // svelte-ignore state_referenced_locally -- Startwert: geöffnete Person, sonst die Hauptperson
  let root = $state<string | null>(app.detailXref ?? app.homeXref() ?? app.focusXref);
  const homeXref = $derived(app.model ? app.homeXref() : null);
  let scope = $state<ChronicleScope>("ancestors");
  let ancestorGens = $state(5);
  let descendantGens = $state(4);
  let title = $state("");
  let sections = $state({ pedigree: true, photos: true, stories: true, notes: false, sources: true, timeline: true, nameIndex: true, placeIndex: true });
  let living = $state<"anonymize" | "remove" | "keep">("anonymize");
  let format = $state<BookFormat>("A4");
  let binding = $state(true);
  let picking = $state(false);
  let busy = $state<string | null>(null);

  const person = $derived(root ? app.model?.individual(root) : undefined);
  const generations = $derived(scope === "ancestors" ? ancestorGens : descendantGens);
  const rootIsLiving = $derived(!!app.model && !!root && living === "remove" && livingPersons(app.model).has(root));

  const book = $derived.by(() => {
    if (!app.model || !root || rootIsLiving) return null;
    void i18n.locale;
    return chronicleOf(app.model, {
      root,
      scope,
      generations: Math.min(Math.max(generations || 1, 1), 20),
      living,
      stories: sections.stories,
      photos: sections.photos,
      notes: sections.notes,
      sources: sections.sources,
      timeline: sections.timeline,
      pedigreeGenerations: sections.pedigree ? 4 : 0,
      title,
    });
  });

  const PREVIEW_PER_CHAPTER = 8;

  async function create() {
    if (!book) return;
    busy = t.creating("");
    try {
      const bytes = await chronicleToPdf(book, {
        format,
        binding,
        living,
        sections: {
          pedigree: sections.pedigree,
          timeline: sections.timeline,
          sources: sections.sources,
          nameIndex: sections.nameIndex,
          placeIndex: sections.placeIndex,
        },
        date: new Date().toLocaleDateString(i18n.intl, { day: "numeric", month: "long", year: "numeric" }),
        onProgress: (step) => (busy = t.creating(step)),
      });
      const base = book.title.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "") || "Chronik";
      const saved = await saveBinaryFile(`${base}-${format}.pdf`, bytes, "application/pdf", "PDF");
      if (saved !== false) onclose();
    } catch (e) {
      await message(t.failed(e instanceof Error ? e.message : String(e)));
    } finally {
      busy = null;
    }
  }
</script>

<Dialog title={t.title} {onclose} size="xl">
  <div class="layout">
    <div class="options">
      <fieldset>
        <legend>{t.person}</legend>
        <div class="person">
          <span>
            <strong>{person ? nameOf(person).full : "—"}</strong>
            {#if person}<span class="muted">{lifespanOf(person)}</span>{/if}
          </span>
          <span class="person-actions">
            {#if homeXref && root !== homeXref}
              <button
                data-action="use-home"
                title={i18n.t.dialogsCommon.useHomeTitle(nameOf(app.model!.individual(homeXref)!).full)}
                onclick={() => (root = homeXref)}>{i18n.t.dialogsCommon.useHome}</button
              >
            {/if}
            <button onclick={() => (picking = true)}>{i18n.t.common.change}</button>
          </span>
        </div>
      </fieldset>

      <fieldset>
        <legend>{t.scope}</legend>
        <div class="row">
          <label><input type="radio" name="chronicle-scope" value="ancestors" bind:group={scope} /> {t.ancestors}</label>
          <label><input type="radio" name="chronicle-scope" value="descendants" bind:group={scope} /> {t.descendants}</label>
        </div>
        <label class="field">
          {t.generations}
          {#if scope === "ancestors"}
            <input type="number" min="1" max="20" bind:value={ancestorGens} />
          {:else}
            <input type="number" min="1" max="20" bind:value={descendantGens} />
          {/if}
        </label>
        <label class="field wide">
          {t.bookTitle}
          <input type="text" bind:value={title} placeholder={book?.title ?? ""} />
        </label>
      </fieldset>

      <fieldset>
        <legend>{t.contents}</legend>
        <label><input type="checkbox" bind:checked={sections.pedigree} /> {t.pedigree}</label>
        <label><input type="checkbox" bind:checked={sections.photos} /> {t.photos}</label>
        <label><input type="checkbox" bind:checked={sections.stories} /> {t.stories}</label>
        <label><input type="checkbox" bind:checked={sections.notes} /> {t.notes}</label>
        <label><input type="checkbox" bind:checked={sections.timeline} /> {t.timeline}</label>
        <label><input type="checkbox" bind:checked={sections.sources} /> {t.sources}</label>
        <label><input type="checkbox" bind:checked={sections.nameIndex} /> {t.nameIndex}</label>
        <label><input type="checkbox" bind:checked={sections.placeIndex} /> {t.placeIndex}</label>
      </fieldset>

      <fieldset>
        <legend>{t.living}</legend>
        <label><input type="radio" name="chronicle-living" value="anonymize" bind:group={living} /> {t.livingAnonymize}</label>
        <label><input type="radio" name="chronicle-living" value="remove" bind:group={living} /> {t.livingRemove}</label>
        <label><input type="radio" name="chronicle-living" value="keep" bind:group={living} /> {t.livingKeep}</label>
      </fieldset>

      <fieldset>
        <legend>{t.format}</legend>
        <div class="row">
          <label><input type="radio" name="chronicle-format" value="A4" bind:group={format} /> A4</label>
          <label><input type="radio" name="chronicle-format" value="A5" bind:group={format} /> A5</label>
        </div>
        <label><input type="checkbox" bind:checked={binding} /> {t.binding}</label>
      </fieldset>
    </div>

    <section class="preview" aria-label={t.preview}>
      {#if rootIsLiving}
        <EmptyState icon={BookOpen} title={t.title} text={t.rootLiving} />
      {:else if !book}
        <EmptyState icon={BookOpen} title={t.title} text={t.pickPerson}>
          <button onclick={() => (picking = true)}>{t.pickPerson}</button>
        </EmptyState>
      {:else}
        <div class="cover">
          <h2>{book.title}</h2>
          <p class="muted">{book.subtitle}</p>
          <p class="stats">{t.stats(book.persons, book.chapters.length, book.photos, book.sources.length)}</p>
          {#if book.living}<p class="note">{t.livingNote(book.living, living)}</p>{/if}
        </div>
        <ol class="toc">
          {#if sections.pedigree && book.pedigree.length}<li class="sec">{i18n.t.chronicleBook.pedigree}</li>{/if}
          {#each book.chapters as ch (ch.id)}
            <li>
              <span class="sec">{ch.title}</span> <span class="muted small">{ch.subtitle}</span>
              <ul>
                {#each ch.entries.slice(0, PREVIEW_PER_CHAPTER) as e (e.id)}
                  <li class:muted={!!e.seeNumber || e.anonymized}>
                    <span class="num">{e.number}</span>
                    {e.name}
                    {#if e.lifespan}<span class="muted">{e.lifespan}</span>{/if}
                    {#if e.portrait}<span class="badge" title={t.photos}>●</span>{/if}
                  </li>
                {/each}
                {#if ch.entries.length > PREVIEW_PER_CHAPTER}
                  <li class="muted">{t.morePersons(ch.entries.length - PREVIEW_PER_CHAPTER)}</li>
                {/if}
              </ul>
            </li>
          {/each}
          {#if sections.timeline && book.timeline}<li class="sec">{i18n.t.chronicleBook.timeline(book.timeline.name)}</li>{/if}
          {#if sections.sources && book.sources.length}<li class="sec">{i18n.t.chronicleBook.sources}</li>{/if}
          {#if sections.nameIndex && book.names.length}<li class="sec">{i18n.t.chronicleBook.nameIndex}</li>{/if}
          {#if sections.placeIndex && book.places.length}<li class="sec">{i18n.t.chronicleBook.placeIndex}</li>{/if}
        </ol>
      {/if}
    </section>
  </div>

  {#snippet footer()}
    <span class="muted progress" aria-live="polite">{busy ?? ""}</span>
    <span class="spacer"></span>
    <button onclick={onclose}>{i18n.t.common.cancel}</button>
    <button class="primary" onclick={create} disabled={!book || !!busy} data-action="chronicle-create">
      <Download size={16} />{t.create}
    </button>
  {/snippet}
</Dialog>

{#if picking}
  <PersonPicker
    title={t.pickPerson}
    allowCreate={false}
    onpick={(x) => {
      root = x;
      picking = false;
    }}
    oncancel={() => (picking = false)}
  />
{/if}

<style>
  .layout {
    display: grid;
    grid-template-columns: minmax(18rem, 22rem) 1fr;
    gap: 1.25rem;
    align-items: start;
  }

  .options {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  fieldset {
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem 0.65rem;
    margin: 0;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }

  legend {
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    padding: 0 0.25rem;
  }

  .person {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
  }

  .person-actions {
    display: flex;
    gap: 0.4rem;
    flex-shrink: 0;
  }

  .row {
    display: flex;
    gap: 1rem;
    flex-wrap: wrap;
  }

  .field {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .field input[type="number"] {
    width: 4.5rem;
  }

  .field.wide {
    flex-direction: column;
    align-items: stretch;
    gap: 0.2rem;
  }

  .preview {
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    background: var(--panel-2);
    padding: 1rem 1.25rem;
    max-height: 62vh;
    overflow: auto;
    font-family: Georgia, "Noto Serif", serif;
  }

  .cover h2 {
    margin: 0 0 0.25rem;
    font-size: var(--fs-xl);
  }

  .cover p {
    margin: 0.2rem 0;
  }

  .stats {
    font-size: var(--fs-sm);
  }

  .note {
    font-size: var(--fs-sm);
    color: var(--warn-text);
  }

  .toc {
    margin: 1rem 0 0;
    padding-left: 1.25rem;
  }

  .toc > li {
    margin: 0.35rem 0;
  }

  .sec {
    font-weight: 600;
  }

  .toc ul {
    list-style: none;
    padding-left: 0.5rem;
    margin: 0.2rem 0 0.4rem;
    font-size: var(--fs-sm);
  }

  .num {
    display: inline-block;
    min-width: 3rem;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
  }

  .badge {
    color: var(--accent);
    font-size: 0.6rem;
    vertical-align: middle;
  }

  .small {
    font-size: var(--fs-sm);
  }

  .progress {
    font-size: var(--fs-sm);
  }

  .spacer {
    flex: 1;
  }

  @media (max-width: 900px) {
    .layout {
      grid-template-columns: 1fr;
    }
  }
</style>
