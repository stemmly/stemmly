<script lang="ts">
  /**
   * Ansicht „Geschichten“: links alle Geschichten des Stammbaums
   * (durchsuchbar), rechts die gewählte zum Lesen.
   */
  import { allStories, nameOf, storiesOf, storyOwnerName, storyPlainText } from "@stemmly/gedcom-core";
  import BookHeart from "@lucide/svelte/icons/book-heart";
  import PenLine from "@lucide/svelte/icons/pen-line";
  import Pencil from "@lucide/svelte/icons/pencil";
  import SearchX from "@lucide/svelte/icons/search-x";
  import Users from "@lucide/svelte/icons/users";
  import EmptyState from "./ui/EmptyState.svelte";
  import StoryContent from "./StoryContent.svelte";
  import StoryOwner from "./StoryOwner.svelte";
  import { app } from "../state.svelte";
  import { i18n } from "../i18n.svelte";
  import { ui } from "../ui.svelte";
  import { normalize, truncate } from "../util";

  const t = $derived(i18n.t.storiesView);
  const model = $derived(app.model);

  const rows = $derived.by(() => {
    if (!model) return [];
    return allStories(model).map((story) => {
      const index = storiesOf(story.owner).findIndex((s) => s.node === story.node);
      const ownerName = storyOwnerName(model, story.owner);
      const text = storyPlainText(story.body).replace(/\s+/g, " ");
      return {
        key: `${story.owner.xref}#${index}`,
        story,
        index,
        ownerName,
        excerpt: truncate(text, 220),
        haystack: normalize(`${story.title} ${ownerName} ${text}`),
      };
    });
  });

  let filter = $state("");
  const shown = $derived.by(() => {
    const terms = normalize(filter.trim()).split(/\s+/).filter(Boolean);
    return terms.length ? rows.filter((r) => terms.every((term) => r.haystack.includes(term))) : rows;
  });

  /** Gewählte Geschichte als „Besitzer#Stelle“; ohne Auswahl die erste der Liste. */
  let selected = $state<string | null>(null);
  const current = $derived(shown.find((r) => r.key === selected) ?? shown[0]);

  // Was im Dialog gelesen oder gerade gespeichert wurde, ist auch hier gewählt
  $effect(() => {
    const open = ui.story;
    if (open && open.index !== null) selected = `${open.owner}#${open.index}`;
  });

  /** Neue Geschichten gehören zur Person im Seitenpanel, sonst zur Person im Mittelpunkt. */
  const target = $derived(model?.individual(app.detailXref ?? app.focusXref ?? undefined));
  const targetName = $derived(model && target ? nameOf(target).full : "");

  function write() {
    if (target) ui.openStory(target.xref!, null);
  }
</script>

{#snippet writeButton()}
  <button class="primary" data-action="story-new" disabled={!target} title={target ? t.writeFor(targetName) : t.writeNoPerson} onclick={write}>
    <PenLine size={16} />{t.write}
  </button>
{/snippet}

{#if rows.length === 0}
  <div class="stories none">
    <section class="blank">
      <EmptyState icon={BookHeart} title={t.emptyTitle} text={app.canEdit ? t.emptyText : t.emptyReadOnly}>
        {#if app.canEdit}
          <div class="start">
            <div class="ideas">
              <p class="ideas-title">{t.ideasTitle}</p>
              <ul>
                {#each t.ideas as idea (idea)}
                  <li>{idea}</li>
                {/each}
              </ul>
            </div>
            {@render writeButton()}
            {#if target}<p class="target">{t.writeTarget(targetName)}</p>{/if}
          </div>
        {/if}
      </EmptyState>
    </section>
  </div>
{:else}
  <div class="stories">
    <div class="layout">
      <section class="list" aria-label={t.listLabel}>
        <div class="bar">
          <input type="search" placeholder={t.filterPlaceholder} aria-label={t.filterLabel} bind:value={filter} />
          {#if app.canEdit}{@render writeButton()}{/if}
        </div>
        <p class="summary">{shown.length === rows.length ? t.summary(rows.length) : t.summaryFiltered(shown.length, rows.length)}</p>
        <ul class="items">
          {#each shown as row (row.key)}
            <li>
              <button
                data-story={row.story.title}
                class:selected={current?.key === row.key}
                aria-current={current?.key === row.key ? "true" : undefined}
                onclick={() => (selected = row.key)}
              >
                <span class="title">{row.story.title}</span>
                <span class="meta">
                  {#if row.story.owner.tag === "FAM"}<Users size={13} />{/if}
                  <span class="owner-name">{row.ownerName}</span>
                </span>
                {#if row.excerpt}<span class="excerpt">{row.excerpt}</span>{/if}
              </button>
            </li>
          {/each}
        </ul>
      </section>

      <section class="detail">
        {#if !current}
          <EmptyState icon={SearchX} title={t.noMatches} text={t.noMatchesText}>
            <button onclick={() => (filter = "")}>{t.clearFilter}</button>
          </EmptyState>
        {:else}
          <article data-story-reading>
            <header class="head">
              <div class="titles">
                <h2>{current.story.title}</h2>
                <p class="owner"><StoryOwner owner={current.story.owner} onpick={(xref) => app.show(xref)} /></p>
              </div>
              {#if app.canEdit}
                <button data-action="story-edit" onclick={() => ui.openStory(current.story.owner.xref!, current.index, true)}>
                  <Pencil size={16} />{i18n.t.common.edit}
                </button>
              {/if}
            </header>
            {#if current.story.body}
              <StoryContent body={current.story.body} />
            {:else}
              <p class="muted">{i18n.t.storyDialog.noText}</p>
            {/if}
          </article>
        {/if}
      </section>
    </div>
  </div>
{/if}

<style>
  .stories {
    height: 100%;
    padding: 1rem;
    container-type: inline-size;
  }

  .layout {
    height: 100%;
    display: grid;
    grid-template-columns: minmax(17rem, 24rem) minmax(0, 1fr);
    gap: 1rem;
  }

  /* schmal (z. B. Seitenpanel offen): Liste über dem Text */
  @container (max-width: 56rem) {
    .layout {
      grid-template-columns: minmax(0, 1fr);
      grid-template-rows: minmax(9rem, 32%) minmax(0, 1fr);
    }
  }

  section {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    min-height: 0;
    min-width: 0;
  }

  .blank {
    height: 100%;
    overflow-y: auto;
  }

  /* --- Liste --- */

  .list {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    padding: 0.75rem 0.75rem 0;
    overflow: hidden;
  }

  .bar {
    display: flex;
    gap: 0.5rem;
  }

  .bar input {
    flex: 1;
    min-width: 0;
  }

  .bar button {
    white-space: nowrap;
  }

  .summary {
    margin: 0;
    padding: 0 0.25rem;
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  /* Suche bleibt stehen, die Liste rollt */
  .items {
    list-style: none;
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    margin: 0 -0.25rem;
    padding: 0.25rem 0.25rem 0.75rem;
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
  }

  .items button {
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: 0.1rem;
    text-align: left;
    border: none;
    background: none;
    padding: 0.5rem 0.6rem;
    border-radius: var(--r-md);
  }

  .items button:hover {
    background: var(--hover);
  }

  .items button.selected,
  .items button.selected:hover {
    background: var(--accent-soft);
  }

  .title {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }

  .items button.selected .title {
    color: var(--accent-text);
  }

  .meta {
    display: flex;
    align-items: center;
    gap: 0.3rem;
    max-width: 100%;
    font-size: var(--fs-sm);
    color: var(--muted);
  }

  .meta :global(svg) {
    flex-shrink: 0;
  }

  .owner-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .excerpt {
    max-width: 100%;
    font-size: var(--fs-sm);
    color: var(--muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  /* --- Lesen --- */

  .detail {
    overflow-y: auto;
    padding: 1.5rem 1.5rem 2rem;
  }

  article {
    max-width: 40rem;
    margin: 0 auto;
  }

  .head {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    margin-bottom: 1.5rem;
    padding-bottom: 1rem;
    border-bottom: 1px solid var(--border);
  }

  .titles {
    flex: 1;
    min-width: 0;
  }

  .head h2 {
    margin: 0 0 0.25rem;
    font-size: var(--fs-2xl);
    overflow-wrap: anywhere;
  }

  .owner {
    margin: 0;
  }

  .head button {
    flex-shrink: 0;
    white-space: nowrap;
  }

  /* --- Leerer Zustand --- */

  .start {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.75rem;
  }

  .ideas {
    text-align: left;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    padding: 0.75rem 1rem;
    margin-bottom: 0.5rem;
  }

  .ideas-title {
    margin: 0 0 0.25rem;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }

  .ideas ul {
    margin: 0;
    padding-left: 1.1rem;
  }

  .ideas li + li {
    margin-top: 0.15rem;
  }

  .target {
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
</style>
