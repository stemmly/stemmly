<script lang="ts">
  /**
   * Versionsverlauf eines Server-Baums (Plan 1.4): gespeicherte Stände mit
   * Zeitpunkt, Autor und Änderungen; herunterladen oder als neue Version
   * wiederherstellen (nichts wird überschrieben).
   */
  import { app } from "../state.svelte";
  import { api, ApiError, type TreeVersionInfo } from "../api";
  import { ask, message, saveTextFile } from "../platform";

  let { onClose }: { onClose: () => void } = $props();

  let versions = $state<TreeVersionInfo[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let busy = $state(false);

  const fmt = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "short" });
  const kb = (n: number) => (n < 1024 * 1024 ? `${Math.round(n / 1024)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

  async function refresh() {
    if (!app.treeId) return;
    loading = true;
    error = null;
    try {
      versions = (await api.listVersions(app.treeId)).versions;
    } catch (e) {
      error = e instanceof Error ? e.message : "Laden fehlgeschlagen.";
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
      const base = (app.fileName || "stammbaum").replace(/\.ged$/i, "");
      await saveTextFile(`${base}-version-${v.version}.ged`, gedcomText);
    } catch (e) {
      error = e instanceof Error ? e.message : "Herunterladen fehlgeschlagen.";
    } finally {
      busy = false;
    }
  }

  async function restore(v: TreeVersionInfo) {
    if (!app.treeId) return;
    const warning = app.dirty ? "\n\nUngespeicherte Änderungen in der App gehen dabei verloren." : "";
    const ok = await ask(
      `Stand von Version ${v.version} (${fmt.format(new Date(v.createdAt))}) wiederherstellen?\n\n` +
        `Er wird als neue Version gespeichert; der aktuelle Stand bleibt im Verlauf erhalten.${warning}`,
    );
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
        await message(
          "Der Baum wurde zwischenzeitlich von jemand anderem gespeichert. Bitte den Baum neu laden und es erneut versuchen.",
        );
      } else {
        error = e instanceof Error ? e.message : "Wiederherstellen fehlgeschlagen.";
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
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Versionen">
    <div class="head">
      <h2>Versionen von „{app.fileName}“</h2>
      <button class="close" onclick={onClose} title="Schließen">×</button>
    </div>
    <p class="hint">
      Jeder gespeicherte Stand wird aufbewahrt (die letzten 50 und je Tag einer für 90 Tage).
      Wiederherstellen legt eine neue Version an — nichts geht verloren.
    </p>

    {#if error}<p class="error">{error}</p>{/if}

    {#if loading}
      <p class="muted">Lädt…</p>
    {:else if versions.length === 0}
      <p class="muted">Noch keine Versionen gespeichert.</p>
    {:else}
      <table>
        <thead>
          <tr><th>Version</th><th>Gespeichert</th><th>Änderungen</th><th></th></tr>
        </thead>
        <tbody>
          {#each versions as v (v.version)}
            {@const current = v.version === app.version}
            <tr class:current>
              <td class="num">
                {v.version}
                {#if current}<span class="badge">aktuell</span>{/if}
              </td>
              <td>
                {fmt.format(new Date(v.createdAt))}
                <div class="muted small">{v.createdByEmail ?? "unbekannt"} · {kb(v.size)}</div>
              </td>
              <td>{v.summary ?? "Ausgangsstand"}</td>
              <td class="act">
                <button onclick={() => download(v)} disabled={busy} title="Diesen Stand als .ged herunterladen">⤓</button>
                {#if app.canEdit && !current}
                  <button onclick={() => restore(v)} disabled={busy}>Wiederherstellen</button>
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
