<script lang="ts">
  import { app } from "../state.svelte";
  import { allNameTexts, lifespanOf, nameOf } from "@stemmly/gedcom-core";
  import { normalize } from "../util";
  import { i18n } from "../i18n.svelte";

  let query = $state("");
  let open = $state(false);
  let highlighted = $state(0);

  interface Entry {
    xref: string;
    name: string;
    norm: string;
    years: string;
    /** Weitere Namen (Geburts-, Ehe-, Spitzname) mit normalisierter Form. */
    others: { text: string; norm: string }[];
  }

  const index: Entry[] = $derived.by(() => {
    if (!app.model) return [];
    return [...app.model.individuals.values()].map((indi) => {
      const name = nameOf(indi).full;
      const others = allNameTexts(indi)
        .filter((t) => t !== name)
        .map((text) => ({ text, norm: normalize(text) }));
      return { xref: indi.xref!, name, norm: [normalize(name), ...others.map((o) => o.norm)].join(" "), years: lifespanOf(indi), others };
    });
  });

  const results: (Entry & { via?: string })[] = $derived.by(() => {
    const q = normalize(query.trim());
    if (q.length < 2) return [];
    const terms = q.split(/\s+/);
    const all = (norm: string) => terms.every((t) => norm.includes(t));
    return index
      .filter((e) => all(e.norm))
      .slice(0, 15)
      .map((e) => (all(normalize(e.name)) ? e : { ...e, via: e.others.find((o) => all(o.norm))?.text }));
  });

  function pick(e: Entry) {
    app.show(e.xref);
    query = "";
    open = false;
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key === "Escape") {
      open = false;
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      highlighted = Math.min(highlighted + 1, results.length - 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      highlighted = Math.max(highlighted - 1, 0);
    } else if (e.key === "Enter" && results[highlighted]) {
      pick(results[highlighted]);
    }
  }
</script>

<div class="search">
  <input
    type="search"
    placeholder={i18n.t.searchBox.placeholder}
    bind:value={query}
    oninput={() => {
      open = true;
      highlighted = 0;
    }}
    onkeydown={onKeydown}
    onblur={() => setTimeout(() => (open = false), 150)}
  />
  {#if open && results.length > 0}
    <ul class="dropdown">
      {#each results as r, i (r.xref)}
        <li>
          <button class:hl={i === highlighted} onmousedown={() => pick(r)}>
            {r.name}
            {#if r.via}<span class="years">{i18n.t.searchBox.alsoKnown(r.via)}</span>{/if}
            {#if r.years}<span class="years">{r.years}</span>{/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .search {
    position: relative;
  }

  input {
    width: 16rem;
  }

  .dropdown {
    position: absolute;
    top: calc(100% + 4px);
    left: 0;
    width: 22rem;
    max-height: 24rem;
    overflow-y: auto;
    margin: 0;
    padding: 0.25rem;
    list-style: none;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 8px;
    box-shadow: 0 6px 20px rgba(0, 0, 0, 0.12);
    z-index: 50;
  }

  .dropdown button {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    width: 100%;
    text-align: left;
    border: none;
    background: none;
    padding: 0.4rem 0.6rem;
    border-radius: 6px;
  }

  .dropdown button:hover,
  .dropdown button.hl {
    background: var(--accent-soft);
  }

  .years {
    color: var(--muted);
    font-size: 0.8rem;
    white-space: nowrap;
  }
</style>
