<script lang="ts">
  import { app } from "../state.svelte";
  import { createIndividual } from "@stemmly/gedcom-core";
  import { allNameTexts, lifespanOf, nameOf } from "@stemmly/gedcom-core";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";
  import Search from "@lucide/svelte/icons/search";
  import UserPlus from "@lucide/svelte/icons/user-plus";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";

  let {
    title,
    defaultSex,
    onpick,
    oncancel,
    allowCreate = true,
  }: {
    title: string;
    defaultSex?: "M" | "F";
    /** false = nur vorhandene Personen wählbar (z. B. Verwandtschaftsrechner). */
    allowCreate?: boolean;
    /** Wird mit dem Xref der gewählten oder neu angelegten Person aufgerufen. */
    onpick: (xref: string) => void;
    oncancel: () => void;
  } = $props();

  let query = $state("");
  let newGiven = $state("");
  let newSurname = $state("");
  // svelte-ignore state_referenced_locally -- bewusst nur der Startwert des Formulars
  let newSex = $state<"M" | "F" | "U" | "">(defaultSex ?? "");

  const results = $derived.by(() => {
    if (!app.model) return [];
    const q = normalize(query.trim());
    if (q.length < 2) return [];
    const terms = q.split(/\s+/);
    return [...app.model.individuals.values()]
      .map((indi) => ({ indi, norm: normalize(allNameTexts(indi).join(" ")) }))
      .filter((e) => terms.every((t) => e.norm.includes(t)))
      .slice(0, 12);
  });

  const canCreate = $derived(!!newGiven.trim() || !!newSurname.trim());

  function createNew() {
    if (!newGiven.trim() && !newSurname.trim()) return;
    let xref = "";
    app.commit((model) => {
      const indi = createIndividual(model, {
        given: newGiven,
        surname: newSurname,
        sex: newSex || undefined,
      });
      xref = indi.xref!;
    });
    onpick(xref);
  }
</script>

<Dialog {title} onclose={oncancel} size="sm">
  <section>
    <h3>{i18n.t.personPicker.pickExisting}</h3>
    <!-- svelte-ignore a11y_autofocus -->
    <input
      type="search"
      placeholder={i18n.t.personPicker.searchPlaceholder}
      aria-label={i18n.t.personPicker.searchPlaceholder}
      bind:value={query}
      autofocus
    />
    {#if results.length > 0}
      <ul>
        {#each results as r (r.indi.xref)}
          <li>
            <button class="ghost" onclick={() => onpick(r.indi.xref!)}>
              <span class="name">{nameOf(r.indi).full}</span>
              <span class="years">{lifespanOf(r.indi)}</span>
            </button>
          </li>
        {/each}
      </ul>
    {:else if query.trim().length >= 2}
      <EmptyState
        compact
        icon={Search}
        title={i18n.t.personPicker.noMatchTitle}
        text={allowCreate ? i18n.t.personPicker.noMatchCreate : i18n.t.personPicker.noMatch}
      />
    {:else}
      <p class="hint">{i18n.t.personPicker.searchHint}</p>
    {/if}
  </section>

  {#if allowCreate}
    <section>
      <h3>{i18n.t.personPicker.orCreate}</h3>
      <div class="row">
        <input
          type="text"
          placeholder={i18n.t.common.givenNames}
          aria-label={i18n.t.common.givenNames}
          bind:value={newGiven}
          onkeydown={(e) => e.key === "Enter" && createNew()}
        />
        <input
          type="text"
          placeholder={i18n.t.common.surname}
          aria-label={i18n.t.common.surname}
          bind:value={newSurname}
          onkeydown={(e) => e.key === "Enter" && createNew()}
        />
        <select bind:value={newSex} aria-label={i18n.t.personPicker.sex} title={i18n.t.personPicker.sex}>
          <option value="">–</option>
          <option value="M">{i18n.t.personEdit.sexMale}</option>
          <option value="F">{i18n.t.personEdit.sexFemale}</option>
          <option value="U">{i18n.t.personPicker.sexUnknown}</option>
        </select>
      </div>
    </section>
  {/if}

  {#snippet footer()}
    <button onclick={oncancel}>{i18n.t.common.cancel}</button>
    {#if allowCreate}
      <button class="primary" onclick={createNew} disabled={!canCreate}>
        <UserPlus size={16} />
        {i18n.t.personPicker.createAndLink}
      </button>
    {/if}
  {/snippet}
</Dialog>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  section + section {
    border-top: 1px solid var(--border);
    padding-top: 0.75rem;
  }

  h3 {
    margin: 0.25rem 0 0;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }

  input[type="search"] {
    width: 100%;
  }

  ul {
    list-style: none;
    /* Platz für den Fokusring innerhalb des scrollenden Bereichs */
    margin: -0.25rem;
    padding: 0.25rem;
    max-height: 14rem;
    overflow-y: auto;
  }

  ul button {
    width: 100%;
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: 0.75rem;
    text-align: left;
    padding: 0.4rem 0.5rem;
  }

  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .years {
    flex-shrink: 0;
    color: var(--muted);
    font-size: var(--fs-xs);
  }

  .hint {
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  .row {
    display: flex;
    gap: 0.5rem;
  }

  .row input {
    flex: 1;
    min-width: 0;
  }
</style>
