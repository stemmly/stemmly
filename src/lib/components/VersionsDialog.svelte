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

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && onClose()}
  onkeydown={(e) => e.key === "Escape" && onClose()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-modal="true" aria-label={t.ariaLabel}>
    <div class="head">
      <h2>{t.heading(app.fileName)}</h2>
      <button class="close" onclick={onClose} title={i18n.t.common.close}>×</button>
    </div>
    <p class="hint">
      {t.hint}
    </p>

    {#if error}<p class="error">{error}</p>{/if}

    {#if loading}
      <p class="muted">{i18n.t.common.loading}</p>
    {:else if versions.length === 0}
      <p class="muted">{t.none}</p>
    {:else}
      <table>
        <thead>
          <tr><th>{t.colVersion}</th><th>{t.colSaved}</th><th>{t.colChanges}</th><th></th></tr>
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
                <div class="muted small">{v.createdByEmail ?? i18n.t.common.unknown} · {kb(v.size)}</div>
              </td>
              <td>{v.summary ?? t.initial}</td>
              <td class="act">
                <button onclick={() => download(v)} disabled={busy} title={t.downloadTitle}>⤓</button>
                {#if app.canEdit && !current}
                  <button onclick={() => restore(v)} disabled={busy}>{t.restore}</button>
                {/if}
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
  }
  .dialog {
    width: 46rem;
    max-width: calc(100vw - 2rem);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1.5rem;
    max-height: calc(100vh - 4rem);
    overflow-y: auto;
  }
  .head {
    display: flex;
    align-items: center;
    margin-bottom: 0.5rem;
  }
  .head h2 {
    margin: 0;
    flex: 1;
    font-size: 1.1rem;
  }
  .close {
    border: none;
    background: none;
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
    color: var(--muted);
  }
  .hint {
    font-size: 0.8rem;
    color: var(--muted);
    margin: 0 0 0.75rem;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.9rem;
  }
  th {
    text-align: left;
    font-weight: 600;
    font-size: 0.78rem;
    color: var(--muted);
    padding: 0.3rem 0.5rem;
    border-bottom: 1px solid var(--border);
  }
  td {
    padding: 0.45rem 0.5rem;
    border-bottom: 1px solid var(--neutral);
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
    font-size: 0.7rem;
    font-weight: 400;
    margin-left: 0.3rem;
    padding: 0.05rem 0.4rem;
    border-radius: 6px;
    background: var(--accent);
    color: #fff;
  }
  .act {
    white-space: nowrap;
    text-align: right;
  }
  .act button {
    font-size: 0.8rem;
    padding: 0.15rem 0.5rem;
  }
  .small {
    font-size: 0.78rem;
  }
  .muted {
    color: var(--muted);
  }
  .error {
    color: #9b1c15;
  }
</style>
