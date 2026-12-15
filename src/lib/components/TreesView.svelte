<script lang="ts">
  /**
   * Startansicht der Web-Variante: die eigenen und geteilten Stammbäume auf
   * dem Server — öffnen, neu beginnen, GEDCOM hochladen, teilen, löschen.
   */
  import Share2 from "@lucide/svelte/icons/share-2";
  import Sprout from "@lucide/svelte/icons/sprout";
  import Trash from "@lucide/svelte/icons/trash";
  import TreeDeciduous from "@lucide/svelte/icons/tree-deciduous";
  import Upload from "@lucide/svelte/icons/upload";
  import { ask } from "../platform";
  import { api, ApiError, type TreeMeta, type TreeRole } from "../api";
  import { auth } from "../auth.svelte";
  import { app } from "../state.svelte";
  import { readGedcomFile } from "../fileio";
  import { createTreeFromGedzip, isGedzipName } from "../gedzip";
  import ShareDialog from "./ShareDialog.svelte";
  import { i18n } from "../i18n.svelte";
  import { ui } from "../ui.svelte";
  import EmptyState from "./ui/EmptyState.svelte";

  const t = i18n.t.treesView;
  const tc = i18n.t.dialogsCommon;

  let trees = $state<TreeMeta[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let fileInput: HTMLInputElement;
  let sharing = $state<TreeMeta | null>(null);

  const ROLE_LABEL: Record<TreeRole, string> = tc.roles;

  async function refresh() {
    loading = true;
    error = null;
    try {
      trees = (await api.listTrees()).trees;
    } catch (e) {
      error = e instanceof Error ? e.message : tc.loadFailed;
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    refresh();
  });

  async function openTree(id: string) {
    busy = true;
    error = null;
    try {
      const { tree } = await api.getTree(id);
      app.loadServerTree(tree);
    } catch (e) {
      error = e instanceof Error ? e.message : t.openFailed;
    } finally {
      busy = false;
    }
  }

  async function onUpload(e: Event) {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    busy = true;
    error = null;
    try {
      if (isGedzipName(file.name)) {
        // GEDZIP: Baum anlegen, Fotos hochladen, Pfade eintragen
        const { id, notice } = await createTreeFromGedzip(file);
        await openTree(id);
        app.notice = notice;
        return;
      }
      const { text, convertedFrom } = await readGedcomFile(file);
      const name = file.name.replace(/\.(ged|gramps)$/i, "") || i18n.t.app.untitledTree;
      const { tree } = await api.createTree(name, text);
      await openTree(tree.id);
      app.noteConversion(convertedFrom);
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) error = t.invalidGedcom;
      else error = e instanceof Error ? e.message : i18n.t.app.uploadFailed;
    } finally {
      busy = false;
    }
  }

  async function remove(tree: TreeMeta) {
    if (!(await ask(t.deleteAsk(tree.name)))) return;
    busy = true;
    try {
      await api.deleteTree(tree.id);
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : t.deleteFailed;
    } finally {
      busy = false;
    }
  }

  /** Selbst aus einem geteilten Baum austreten (eigene Freigabe entziehen). */
  async function leave(tree: TreeMeta) {
    if (!auth.user) return;
    if (!(await ask(t.leaveAsk(tree.name)))) return;
    busy = true;
    try {
      await api.removeMember(tree.id, auth.user.id);
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : t.leaveFailed;
    } finally {
      busy = false;
    }
  }

  const fmt = (d: string) => new Date(d).toLocaleString(i18n.intl, { dateStyle: "medium", timeStyle: "short" });
</script>

<div class="trees">
  <div class="head">
    <div class="titles">
      <h1>{t.title}</h1>
      <p class="lead">{t.lead}</p>
    </div>
    {#if !loading && trees.length > 0}
      <button onclick={() => fileInput.click()} disabled={busy} data-action="upload"><Upload size={16} /> {t.upload}</button>
      <button class="primary" onclick={() => ui.open("newTree")} disabled={busy} data-action="new-tree">
        <Sprout size={16} />
        {t.newTree}
      </button>
    {/if}
    <input bind:this={fileInput} type="file" accept=".ged,.gdz,.gramps" onchange={onUpload} aria-label={t.upload} hidden />
  </div>

  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if loading}
    <p class="muted">{i18n.t.common.loading}</p>
  {:else if trees.length === 0}
    <div class="panel">
      <EmptyState icon={TreeDeciduous} title={t.none} text={t.noneText}>
        <button class="primary" onclick={() => ui.open("newTree")} disabled={busy} data-action="new-tree">
          <Sprout size={16} />
          {t.newTree}
        </button>
        <button onclick={() => fileInput.click()} disabled={busy} data-action="upload"><Upload size={16} /> {t.upload}</button>
      </EmptyState>
    </div>
  {:else}
    <ul class="panel">
      {#each trees as tree (tree.id)}
        <li>
          <button class="open" onclick={() => openTree(tree.id)} disabled={busy}>
            <span class="tree-icon"><TreeDeciduous size={20} strokeWidth={1.75} /></span>
            <span class="tree">
              <span class="name">
                {tree.name}
                <span class="badge" class:shared={tree.role !== "owner"}>{ROLE_LABEL[tree.role]}</span>
              </span>
              <span class="meta">
                {t.meta(tree.version, fmt(tree.updatedAt))}
                {#if tree.role !== "owner"} {t.sharedBy(tree.ownerEmail)}{/if}
              </span>
            </span>
          </button>
          {#if tree.role === "owner"}
            <button class="ghost" onclick={() => (sharing = tree)} disabled={busy}><Share2 size={16} /> {t.share}</button>
            <button
              class="ghost icon danger"
              title={i18n.t.common.delete}
              aria-label={t.deleteLabel(tree.name)}
              onclick={() => remove(tree)}
              disabled={busy}
            >
              <Trash size={16} />
            </button>
          {:else}
            <button class="ghost danger" title={t.leaveTitle} onclick={() => leave(tree)} disabled={busy}>{t.leave}</button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  <p class="drop-hint">{t.dropHint}</p>
</div>

{#if sharing}
  <ShareDialog tree={sharing} onClose={() => (sharing = null)} />
{/if}

<style>
  .trees {
    max-width: 54rem;
    margin: 0 auto;
    padding: 2rem 1.5rem;
    height: 100%;
    overflow-y: auto;
  }
  .head {
    display: flex;
    align-items: flex-end;
    gap: 0.5rem;
    margin-bottom: 1.5rem;
  }
  .titles {
    flex: 1;
    min-width: 0;
  }
  h1 {
    margin: 0;
    font-size: var(--fs-2xl);
    letter-spacing: -0.01em;
  }
  .lead {
    margin: 0.25rem 0 0;
    color: var(--muted);
    font-size: var(--fs-lg);
  }
  .panel {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-1);
    overflow: hidden;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding-right: 0.5rem;
  }
  li + li {
    border-top: 1px solid var(--border);
  }
  li:hover {
    background: var(--hover);
  }
  .open:hover:not(:disabled) {
    background: none;
  }
  .open {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 0.75rem;
    text-align: left;
    border: none;
    border-radius: 0;
    background: none;
    padding: 0.75rem 1rem;
  }
  .tree-icon {
    display: inline-flex;
    padding: 0.5rem;
    border-radius: var(--r-md);
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  .tree {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.125rem;
  }
  .name {
    font-weight: 600;
    font-size: var(--fs-lg);
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .badge {
    font-size: var(--fs-xs);
    font-weight: 500;
    color: var(--muted);
    border: 1px solid var(--border);
    border-radius: 999px;
    padding: 0.05rem 0.5rem;
  }
  .badge.shared {
    color: var(--info-text);
    background: var(--info-soft);
    border-color: var(--info-border);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--muted);
    overflow-wrap: anywhere;
  }
  .error {
    margin: 0 0 1rem;
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  .drop-hint {
    margin: 1.5rem 0 0;
    text-align: center;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  @media (max-width: 760px) {
    .head {
      flex-wrap: wrap;
    }
    .titles {
      flex-basis: 100%;
    }
  }
</style>
