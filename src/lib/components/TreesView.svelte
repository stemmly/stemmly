<script lang="ts">
  import { ask } from "../platform";
  import { api, ApiError, type TreeMeta, type TreeRole } from "../api";
  import { auth } from "../auth.svelte";
  import { app } from "../state.svelte";
  import { readGedcomFile } from "../fileio";
  import ShareDialog from "./ShareDialog.svelte";

  let trees = $state<TreeMeta[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let fileInput: HTMLInputElement;
  let sharing = $state<TreeMeta | null>(null);

  const ROLE_LABEL: Record<TreeRole, string> = {
    owner: "Eigentümer",
    editor: "Bearbeiter",
    viewer: "Leser",
  };

  async function refresh() {
    loading = true;
    error = null;
    try {
      trees = (await api.listTrees()).trees;
    } catch (e) {
      error = e instanceof Error ? e.message : "Laden fehlgeschlagen.";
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
      error = e instanceof Error ? e.message : "Öffnen fehlgeschlagen.";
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
      const { text, convertedFrom } = await readGedcomFile(file);
      const name = file.name.replace(/\.(ged|gramps)$/i, "") || "Unbenannter Baum";
      const { tree } = await api.createTree(name, text);
      await openTree(tree.id);
      app.noteConversion(convertedFrom);
    } catch (e) {
      if (e instanceof ApiError && e.status === 400) error = "Die Datei ist keine gültige GEDCOM-Datei.";
      else error = e instanceof Error ? e.message : "Hochladen fehlgeschlagen.";
    } finally {
      busy = false;
    }
  }

  async function remove(tree: TreeMeta) {
    if (!(await ask(`Baum „${tree.name}" wirklich löschen? Das kann nicht rückgängig gemacht werden.`))) return;
    busy = true;
    try {
      await api.deleteTree(tree.id);
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : "Löschen fehlgeschlagen.";
    } finally {
      busy = false;
    }
  }

  /** Selbst aus einem geteilten Baum austreten (eigene Freigabe entziehen). */
  async function leave(tree: TreeMeta) {
    if (!auth.user) return;
    if (!(await ask(`Zugriff auf „${tree.name}" verlassen?`))) return;
    busy = true;
    try {
      await api.removeMember(tree.id, auth.user.id);
      await refresh();
    } catch (e) {
      error = e instanceof Error ? e.message : "Verlassen fehlgeschlagen.";
    } finally {
      busy = false;
    }
  }

  const fmt = (d: string) => new Date(d).toLocaleString("de-DE", { dateStyle: "medium", timeStyle: "short" });
</script>

<div class="trees">
  <div class="head">
    <h2>Meine Stammbäume</h2>
    <button class="primary" onclick={() => fileInput.click()} disabled={busy}>+ GEDCOM hochladen</button>
    <input bind:this={fileInput} type="file" accept=".ged,.gramps" onchange={onUpload} hidden />
  </div>

  {#if error}<p class="error">{error}</p>{/if}

  {#if loading}
    <p class="muted">Lädt…</p>
  {:else if trees.length === 0}
    <div class="empty">
      <p>Noch keine Stammbäume.</p>
      <p class="muted">Lade eine GEDCOM-Datei (<code>.ged</code>) hoch, um zu starten.</p>
    </div>
  {:else}
    <ul>
      {#each trees as tree (tree.id)}
        <li>
          <button class="open" onclick={() => openTree(tree.id)} disabled={busy}>
            <span class="name">
              {tree.name}
              {#if tree.role !== "owner"}<span class="badge">{ROLE_LABEL[tree.role]}</span>{/if}
            </span>
            <span class="meta">
              Version {tree.version} · zuletzt {fmt(tree.updatedAt)}
              {#if tree.role !== "owner"} · von {tree.ownerEmail}{/if}
            </span>
          </button>
          {#if tree.role === "owner"}
            <button class="action" title="Teilen" onclick={() => (sharing = tree)} disabled={busy}>Teilen</button>
            <button class="del" title="Löschen" onclick={() => remove(tree)} disabled={busy}>🗑</button>
          {:else}
            <button class="action" title="Zugriff verlassen" onclick={() => leave(tree)} disabled={busy}>Verlassen</button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if sharing}
  <ShareDialog tree={sharing} onClose={() => (sharing = null)} />
{/if}

<style>
  .trees {
    max-width: 44rem;
    margin: 2rem auto;
    padding: 0 1rem;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-bottom: 1rem;
  }
  .head h2 {
    margin: 0;
    flex: 1;
  }
  .primary {
    background: var(--accent);
    color: #fff;
    border-color: var(--accent);
    padding: 0.5rem 1rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  li {
    display: flex;
    gap: 0.5rem;
  }
  .open {
    flex: 1;
    text-align: left;
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.75rem 1rem;
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--panel);
    cursor: pointer;
  }
  .open:hover {
    border-color: var(--accent);
  }
  .name {
    font-weight: 600;
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }
  .badge {
    font-size: 0.7rem;
    font-weight: 500;
    color: var(--muted, #666);
    border: 1px solid var(--border);
    border-radius: 6px;
    padding: 0.05rem 0.4rem;
  }
  .meta {
    font-size: 0.8rem;
    color: var(--muted, #666);
  }
  .action,
  .del {
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--panel);
    cursor: pointer;
    padding: 0 0.75rem;
    white-space: nowrap;
  }
  .error {
    color: #c0392b;
  }
  .empty {
    text-align: center;
    margin-top: 3rem;
  }
  .muted {
    color: var(--muted, #666);
  }
</style>
