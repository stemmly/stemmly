<script lang="ts">
  import { app } from "../state.svelte";
  import { createIndividual } from "@stemmly/gedcom-core";
  import { allNameTexts, lifespanOf, nameOf } from "@stemmly/gedcom-core";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";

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

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && oncancel()}
  onkeydown={(e) => e.key === "Escape" && oncancel()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-label={title}>
    <h3>{title}</h3>

    <section>
      <h4>{i18n.t.personPicker.pickExisting}</h4>
      <!-- svelte-ignore a11y_autofocus -->
      <input type="search" placeholder={i18n.t.personPicker.searchPlaceholder} bind:value={query} autofocus />
      {#if results.length > 0}
        <ul>
          {#each results as r (r.indi.xref)}
            <li>
              <button onclick={() => onpick(r.indi.xref!)}>
                {nameOf(r.indi).full}
                <span class="years">{lifespanOf(r.indi)}</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    {#if allowCreate}
    <section>
      <h4>{i18n.t.personPicker.orCreate}</h4>
      <div class="row">
        <input type="text" placeholder={i18n.t.common.givenNames} bind:value={newGiven} />
        <input type="text" placeholder={i18n.t.common.surname} bind:value={newSurname} />
        <select bind:value={newSex}>
          <option value="">–</option>
          <option value="M">♂</option>
          <option value="F">♀</option>
          <option value="U">{i18n.t.personPicker.sexUnknown}</option>
        </select>
      </div>
      <button class="primary" onclick={createNew} disabled={!newGiven.trim() && !newSurname.trim()}>
        {i18n.t.personPicker.createAndLink}
      </button>
    </section>
    {/if}

    <button class="cancel" onclick={oncancel}>{i18n.t.common.cancel}</button>
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.35);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 200;
  }

  .dialog {
    background: var(--panel);
    border-radius: 10px;
    padding: 1.2rem 1.4rem;
    width: 26rem;
    max-height: 80vh;
    overflow-y: auto;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
  }

  h3 {
    margin: 0 0 0.8rem;
  }

  h4 {
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--muted);
    margin: 1rem 0 0.4rem;
  }

  input[type="search"],
  input[type="text"] {
    width: 100%;
  }

  ul {
    list-style: none;
    margin: 0.4rem 0 0;
    padding: 0;
    max-height: 12rem;
    overflow-y: auto;
  }

  ul button {
    width: 100%;
    text-align: left;
    border: none;
    background: none;
    display: flex;
    justify-content: space-between;
    padding: 0.35rem 0.5rem;
    border-radius: 6px;
  }

  ul button:hover {
    background: var(--accent-soft);
  }

  .years {
    color: var(--muted);
    font-size: 0.8rem;
  }

  .row {
    display: flex;
    gap: 0.4rem;
    margin-bottom: 0.5rem;
  }

  .row input {
    flex: 1;
    min-width: 0;
  }

  select {
    font: inherit;
    border: 1px solid var(--border);
    border-radius: 6px;
    background: var(--panel);
  }

  .primary {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
    width: 100%;
  }

  .primary:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .cancel {
    margin-top: 1rem;
    width: 100%;
  }
</style>
