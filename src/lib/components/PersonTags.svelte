<script lang="ts">
  /** Markierungen einer Person anzeigen, setzen und neu anlegen. */
  import { tags } from "../tags.svelte";
  import { i18n } from "../i18n.svelte";
  import Check from "@lucide/svelte/icons/check";
  import X from "@lucide/svelte/icons/x";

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
      <button
        class="ghost icon"
        title={i18n.t.personTags.removeTag}
        aria-label={i18n.t.personTags.removeTagNamed(t.name)}
        onclick={() => tags.toggle(xref, t.id)}
      >
        <X size={12} />
      </button>
    </span>
  {/each}
  {#if adding}
    <span class="new-tag">
      <!-- svelte-ignore a11y_autofocus -->
      <input
        type="text"
        placeholder={i18n.t.personTags.newTagPlaceholder}
        aria-label={i18n.t.personTags.newTagPlaceholder}
        bind:value={newName}
        autofocus
        onkeydown={(e) => {
          if (e.key === "Enter") create();
          if (e.key === "Escape") adding = false;
        }}
      />
      <button class="ghost icon small" title={i18n.t.common.ok} aria-label={i18n.t.common.ok} onclick={create}>
        <Check size={14} />
      </button>
      <button
        class="ghost icon small"
        title={i18n.t.common.cancel}
        aria-label={i18n.t.common.cancel}
        onclick={() => ((adding = false), (newName = ""))}
      >
        <X size={14} />
      </button>
    </span>
  {:else}
    <select
      class="add"
      value=""
      title={i18n.t.personTags.setTagTitle}
      aria-label={i18n.t.personTags.setTagTitle}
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
    gap: 0.25rem 0.5rem;
    align-items: center;
    margin: 0.5rem 0;
  }

  .tag {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    font-size: var(--fs-xs);
    border-radius: 999px;
    padding: 0 0.15rem 0 0.6rem;
    /* --c ist die frei gewählte Farbe der Markierung (Daten der Datei) */
    background: color-mix(in srgb, var(--c) 18%, var(--panel));
    border: 1px solid var(--c);
    color: var(--text);
  }

  .tag button {
    min-width: 1.25rem;
    min-height: 1.25rem;
    padding: 0.1rem;
    border-radius: 999px;
    color: var(--muted);
  }

  .add {
    font-size: var(--fs-xs);
    border-style: dashed;
    border-radius: 999px;
    background: transparent;
    padding: 0.15rem 0.5rem;
    color: var(--muted);
  }

  .new-tag {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
  }

  input {
    font-size: var(--fs-sm);
    width: 9rem;
    padding: 0.2rem 0.5rem;
  }

  .small {
    min-width: 1.75rem;
    min-height: 1.75rem;
  }
</style>
