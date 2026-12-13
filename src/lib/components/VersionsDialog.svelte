<script lang="ts">
  /**
   * Versionsverlauf eines Server-Baums (Plan 1.4): gespeicherte Stände mit
   * Zeitpunkt, Autor und Änderungen; herunterladen oder als neue Version
   * wiederherstellen (nichts wird überschrieben).
   */
  import { app } from "../state.svelte";
  import { api, ApiError, type TreeVersionInfo } from "../api";
  import { ask, message, saveTextFile } from "../platform";
  import { i18n } from "../i18n.svelte";
  import Download from "@lucide/svelte/icons/download";
  import FileClock from "@lucide/svelte/icons/file-clock";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";

  const t = i18n.t.versionsDialog;
  const tc = i18n.t.dialogsCommon;

  let { onClose }: { onClose: () => void } = $props();

  let versions = $state<TreeVersionInfo[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let busy = $state(false);

  const fmt = new Intl.DateTimeFormat(i18n.intl, { dateStyle: "medium", timeStyle: "short" });
  const kb = (n: number) => (n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

  async function refresh() {
    if (!app.treeId) return;
    loading = true;
    error = null;
    try {
      versions = (await api.listVersions(app.treeId)).versions;
    } catch (e) {
      error = e instanceof Error ? e.message : tc.loadFailed;
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    refresh();
  });

  async function download(v: TreeVersionInfo) {
    if (!app.treeId) return;
    busy = true;
    try {
      const { gedcomText } = await api.getVersion(app.treeId, v.version);
      const base = (app.fileName || tc.defaultFileBase).replace(/\.ged$/i, "");
      await saveTextFile(`${base}-version-${v.version}.ged`, gedcomText);
    } catch (e) {
      error = e instanceof Error ? e.message : t.downloadFailed;
    } finally {
      busy = false;
    }
  }

  async function restore(v: TreeVersionInfo) {
    if (!app.treeId) return;
    const ok = await ask(t.restoreAsk(v.version, fmt.format(new Date(v.createdAt)), app.dirty));
    if (!ok) return;
    busy = true;
    error = null;
    try {
      await api.restoreVersion(app.treeId, v.version, app.version);
      const { tree } = await api.getTree(app.treeId);
      const view = app.view;
      app.loadServerTree(tree);
      app.view = view;
      await refresh();
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) {
        await message(t.savedByOther);
      } else {
        error = e instanceof Error ? e.message : t.restoreFailed;
      }
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={t.heading(app.fileName)} onclose={onClose} size="lg">
  <p class="hint">{t.hint}</p>

  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if loading}
    <p class="muted">{i18n.t.common.loading}</p>
  {:else if versions.length === 0}
    <EmptyState icon={FileClock} title={t.none} text={t.noneText} />
  {:else}
    <table>
      <thead>
        <tr>
          <th>{t.colVersion}</th>
          <th>{t.colSaved}</th>
          <th>{t.colChanges}</th>
          <th><span class="sr-only">{t.colActions}</span></th>
        </tr>
      </thead>
      <tbody>
        {#each versions as v (v.version)}
          {@const current = v.version === app.version}
          <tr class:current>
            <td class="num">
              {v.version}
              {#if current}<span class="badge">{t.current}</span>{/if}
            </td>
            <td>
              {fmt.format(new Date(v.createdAt))}
              <div class="meta">{v.createdByEmail ?? i18n.t.common.unknown} · {kb(v.size)}</div>
            </td>
            <td>{v.summary ?? t.initial}</td>
            <td class="act">
              <span class="actions">
                {#if app.canEdit && !current}
                  <button onclick={() => restore(v)} disabled={busy}><RotateCcw size={14} /> {t.restore}</button>
                {/if}
                <button class="ghost icon" onclick={() => download(v)} disabled={busy} title={t.downloadTitle} aria-label={t.downloadTitle}>
                  <Download size={16} />
                </button>
              </span>
            </td>
          </tr>
        {/each}
      </tbody>
    </table>
  {/if}
</Dialog>

<style>
  p {
    margin: 0;
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  table {
    width: 100%;
    border-collapse: collapse;
  }
  th {
    text-align: left;
    font-weight: 600;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    padding: 0.25rem 0.5rem;
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: 0.5rem;
    border-bottom: 1px solid var(--border);
    vertical-align: top;
  }
  tr.current {
    background: var(--accent-soft);
  }
  .num {
    white-space: nowrap;
    font-weight: 600;
  }
  .badge {
    font-size: var(--fs-xs);
    font-weight: 600;
    margin-left: 0.25rem;
    padding: 0.05rem 0.5rem;
    border-radius: 999px;
    background: var(--accent);
    color: var(--on-accent);
  }
  .meta {
    font-size: var(--fs-xs);
    color: var(--muted);
  }
  .act {
    white-space: nowrap;
    padding-top: 0.25rem;
    padding-bottom: 0.25rem;
  }
  .actions {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 0.25rem;
  }
  .actions button:not(.icon) {
    font-size: var(--fs-sm);
    padding: 0.25rem 0.6rem;
  }
  .error {
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
</style>
