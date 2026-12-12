<script lang="ts">
  /** Markierungen einer Person anzeigen, setzen und neu anlegen. */
  import { tags } from "../tags.svelte";
  import { i18n } from "../i18n.svelte";

  let { xref }: { xref: string } = $props();

  let adding = $state(false);
  let newName = $state("");
  const own = $derived(tags.of(xref));

  async function pick(value: string) {
    if (value === "__new") {
      adding = true;
      return;
    }
    if (value) await tags.toggle(xref, value);
  }

  async function create() {
    await tags.create(newName, xref);
    newName = "";
    adding = false;
  }
</script>

<div class="tags">
  {#each own as t (t.id)}
    <span class="tag" style="--c:{t.color}">
      {t.name}
      <button title={i18n.t.personTags.removeTag} onclick={() => tags.toggle(xref, t.id)}>×</button>
    </span>
  {/each}
  {#if adding}
    <!-- svelte-ignore a11y_autofocus -->
    <input
      type="text"
      placeholder={i18n.t.personTags.newTagPlaceholder}
      bind:value={newName}
      autofocus
      onkeydown={(e) => {
        if (e.key === "Enter") create();
        if (e.key === "Escape") adding = false;
      }}
    />
    <button class="small" onclick={create}>{i18n.t.common.ok}</button>
  {:else}
    <select
      class="add"
      value=""
      title={i18n.t.personTags.setTagTitle}
      onchange={(e) => {
        void pick(e.currentTarget.value);
        e.currentTarget.value = "";
      }}
    >
      <option value="">{i18n.t.personTags.addTag}</option>
      {#each tags.defs.filter((d) => !own.includes(d)) as d (d.id)}<option value={d.id}>{d.name}</option>{/each}
      <option value="__new">{i18n.t.personTags.newTag}</option>
    </select>
  {/if}
</div>

<style>
  .tags {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    align-items: center;
    margin: 0.35rem 0;
  }
  .tag {
    font-size: 0.78rem;
    border-radius: 999px;
    padding: 0.05rem 0.25rem 0.05rem 0.55rem;
    background: color-mix(in srgb, var(--c) 18%, white);
    border: 1px solid var(--c);
    color: #2b2a26;
  }
  .tag button {
    border: none;
    background: none;
    cursor: pointer;
    color: var(--muted);
    padding: 0 0.2rem;
  }
  .add {
    font-size: 0.78rem;
    border: 1px dashed var(--border);
    border-radius: 999px;
    background: transparent;
    padding: 0.05rem 0.4rem;
    color: var(--muted);
  }
  input {
    font-size: 0.8rem;
    width: 10rem;
  }
  .small {
    font-size: 0.78rem;
    padding: 0.1rem 0.4rem;
  }
</style>
