<script lang="ts">
  /**
   * Geschichte lesen oder schreiben. Lesen zeigt den formatierten Text;
   * Schreiben hat Titel, Textfeld mit Werkzeugleiste und Vorschau. Gespeichert
   * wird als Notiz „Geschichte: Titel“ an der Person oder Familie.
   */
  import { onDestroy, onMount, tick, untrack } from "svelte";
  import { addStory, nameOf, removeStory, setStory, storiesOf, storyOwnerName, type GedcomModel } from "@stemmly/gedcom-core";
  import Pencil from "@lucide/svelte/icons/pencil";
  import Trash from "@lucide/svelte/icons/trash";
  import Dialog from "./ui/Dialog.svelte";
  import StoryContent from "./StoryContent.svelte";
  import StoryEditor from "./StoryEditor.svelte";
  import StoryOwner from "./StoryOwner.svelte";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { ui, type OpenStory } from "../ui.svelte";
  import { ask } from "../platform";

  let { story, onclose }: { story: OpenStory; onclose: () => void } = $props();

  const t = $derived(i18n.t.storyDialog);
  const uid = $props.id();
  const model = $derived(app.model);
  const nodeOf = (m: GedcomModel | null, xref: string) => m?.individual(xref) ?? m?.family(xref);

  const isNew = $derived(story.index === null);
  /** Besitzer einer neuen Geschichte: die Person oder eine ihrer Familien. */
  let ownerXref = $state(untrack(() => story.owner));
  // nach jedem Commit ist `app.model` neu: Knoten immer frisch holen
  const owner = $derived(nodeOf(model, isNew ? ownerXref : story.owner));
  const current = $derived(owner && story.index !== null ? storiesOf(owner)[story.index] : undefined);
  const editing = $derived(app.canEdit && (story.edit || isNew));

  /** Auswahl „Gehört zu“: nur bei einer neuen Geschichte einer Person mit Partnerfamilien. */
  const ownerOptions = $derived.by(() => {
    const person = isNew ? model?.individual(story.owner) : undefined;
    if (!person || !model) return [];
    return [
      { xref: story.owner, label: nameOf(person).full },
      ...model.familiesAsSpouse(person).map((fam) => ({ xref: fam.xref!, label: t.ownerFamily(storyOwnerName(model, fam)) })),
    ];
  });

  // --- Entwurf ---

  let title = $state("");
  let body = $state("");
  let savedTitle = $state("");
  let savedBody = $state("");
  let titleMissing = $state(false);
  /** Mit Vorschau stehen Text und Vorschau nebeneinander — dafür wird der Dialog breiter. */
  let mode = $state<"write" | "preview">("write");
  /** Aus dem Lesen heraus bearbeitet: „Abbrechen“ führt dorthin zurück. */
  let fromReading = false;
  let titleInput = $state<HTMLInputElement>();
  let editor = $state<ReturnType<typeof StoryEditor>>();

  function loadDraft() {
    title = savedTitle = current?.title ?? "";
    body = savedBody = current?.body ?? "";
    titleMissing = false;
  }
  loadDraft();

  const dirty = $derived(title.trim() !== savedTitle || body !== savedBody);

  onMount(() => {
    // nach dem Dialog an der Reihe: der Titel ist das erste Feld zum Ausfüllen
    if (editing && isNew) titleInput?.focus();
  });

  // Geschichte gibt es nicht (mehr), z. B. nach „Rückgängig“ → Dialog schließen
  $effect(() => {
    if (isNew ? !app.canEdit || !owner : !current) onclose();
  });

  // Escape schließt zuerst die Fotoauswahl, nicht gleich den ganzen Dialog.
  // Schon hier angemeldet, damit dieser Listener vor dem des Dialogs an der Reihe ist.
  const onWindowKey = (e: KeyboardEvent) => {
    if (e.key === "Escape" && editing && editor?.closePhotos()) {
      e.stopImmediatePropagation();
      e.preventDefault();
    }
  };
  window.addEventListener("keydown", onWindowKey, true);
  onDestroy(() => window.removeEventListener("keydown", onWindowKey, true));

  let asking = false;
  /** Ungespeicherter Text: vor dem Verwerfen nachfragen. */
  async function mayDiscard(): Promise<boolean> {
    if (!editing || !dirty) return true;
    if (asking) return false;
    asking = true;
    try {
      return await ask(t.askDiscard);
    } finally {
      asking = false;
    }
  }

  async function close() {
    if (await mayDiscard()) onclose();
  }

  async function cancel() {
    if (!(await mayDiscard())) return;
    if (fromReading && story.index !== null) ui.openStory(story.owner, story.index, false);
    else onclose();
  }

  async function startEdit() {
    if (story.index === null) return;
    loadDraft();
    fromReading = true;
    ui.openStory(story.owner, story.index, true);
    await tick();
    editor?.focus();
  }

  function save() {
    const cleanTitle = title.replace(/\s+/g, " ").trim();
    if (!cleanTitle) {
      titleMissing = true;
      titleInput?.focus();
      return;
    }
    const text = body;
    if (story.index === null) {
      const target = ownerXref;
      let index = -1;
      app.commit((m) => {
        const node = nodeOf(m, target);
        if (!node) return;
        const added = addStory(node, cleanTitle, text);
        index = storiesOf(node).findIndex((s) => s.node === added);
      });
      if (index >= 0) ui.openStory(target, index, false);
      else onclose();
      return;
    }
    const index = story.index;
    if (dirty) {
      app.commit((m) => {
        const node = nodeOf(m, story.owner);
        const found = node && storiesOf(node)[index];
        if (found) setStory(found, cleanTitle, text);
      });
    }
    ui.openStory(story.owner, index, false);
  }

  async function remove() {
    if (story.index === null || !current) return;
    if (!(await ask(t.askDelete(current.title)))) return;
    const index = story.index;
    app.commit((m) => {
      const node = nodeOf(m, story.owner);
      const found = node && storiesOf(node)[index];
      if (found) removeStory(found);
    });
    onclose();
  }

  function onKeydown(e: KeyboardEvent) {
    // Strg+S im Schreibfeld übernimmt erst die Geschichte; danach speichert die App die Datei
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === "s") save();
  }

  function showPerson(xref: string) {
    app.show(xref);
    onclose();
  }
</script>

<Dialog title={editing ? (isNew ? t.newTitle : t.editTitle) : (current?.title ?? "")} size={editing && mode === "preview" ? "xl" : "lg"} onclose={close}>
  {#if editing}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="form" onkeydown={onKeydown}>
      {#if isNew && ownerOptions.length > 1}
        <label class="field">
          <span class="label">{t.owner}</span>
          <select data-field="story-owner" bind:value={ownerXref}>
            {#each ownerOptions as option (option.xref)}
              <option value={option.xref}>{option.label}</option>
            {/each}
          </select>
        </label>
      {:else if owner}
        <p class="owner"><StoryOwner {owner} /></p>
      {/if}
      <label class="field">
        <span class="label">{t.fieldTitle}</span>
        <input
          type="text"
          data-field="story-title"
          placeholder={t.titlePlaceholder}
          required
          aria-invalid={titleMissing ? "true" : undefined}
          aria-describedby={titleMissing ? `${uid}-title-error` : undefined}
          bind:this={titleInput}
          bind:value={title}
          oninput={() => (titleMissing = false)}
          onkeydown={(e) => {
            if (e.key === "Enter" && !e.isComposing) {
              e.preventDefault();
              editor?.focus();
            }
          }}
        />
        {#if titleMissing}<span class="error" id="{uid}-title-error" role="alert">{t.titleMissing}</span>{/if}
      </label>
      <StoryEditor bind:this={editor} bind:body bind:mode owner={isNew ? ownerXref : story.owner} />
    </div>
  {:else if current && owner}
    <p class="owner"><StoryOwner {owner} onpick={showPerson} /></p>
    {#if current.body}
      <div class="reading" data-story-reading><StoryContent body={current.body} /></div>
    {:else}
      <p class="muted">{t.noText}</p>
    {/if}
  {/if}

  {#snippet footer()}
    {#if app.canEdit && !isNew}
      <button class="danger" data-action="story-delete" onclick={remove}><Trash size={16} />{i18n.t.common.delete}</button>
    {/if}
    <span class="spacer"></span>
    {#if editing}
      <button data-action="story-cancel" onclick={cancel}>{i18n.t.common.cancel}</button>
      <button class="primary" data-action="story-save" onclick={save}>{i18n.t.common.save}</button>
    {:else}
      {#if app.canEdit}
        <button data-action="story-edit" onclick={startEdit}><Pencil size={16} />{i18n.t.common.edit}</button>
      {/if}
      <button class="primary" data-action="story-close" onclick={onclose}>{i18n.t.common.close}</button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .label {
    font-size: var(--fs-sm);
    font-weight: 600;
    color: var(--muted);
  }

  .field input {
    width: 100%;
  }

  .field select {
    align-self: flex-start;
    max-width: 100%;
  }

  .field input {
    font-size: var(--fs-lg);
  }

  .error {
    color: var(--danger-text);
    font-size: var(--fs-sm);
  }

  .owner {
    margin: 0;
  }

  .reading {
    padding-top: 0.25rem;
  }
</style>
