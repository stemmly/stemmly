<script lang="ts">
  /** Startbildschirm der Desktop-App: Datei öffnen und zuletzt geöffnete Dateien. */
  import { pickAndOpen, openLocalPath } from "../local-file";
  import { recentFiles, removeRecent, type RecentFile } from "../platform/recent";
  import { i18n } from "../i18n.svelte";

  let recent = $state<RecentFile[]>(recentFiles());
  let error = $state<string | null>(null);
  let busy = $state(false);

  async function run(action: () => Promise<string | null>) {
    busy = true;
    error = null;
    try {
      error = await action();
    } finally {
      busy = false;
      recent = recentFiles();
    }
  }

  function forget(path: string) {
    removeRecent(path);
    recent = recentFiles();
  }

  const fmt = (d: string) => new Date(d).toLocaleString(i18n.intl, { dateStyle: "medium", timeStyle: "short" });
  const [hintBefore, hintAfter] = i18n.t.start.mediaHint.split("{medien}");
</script>

<div class="start">
  <div class="head">
    <h2>{i18n.t.start.title}</h2>
    <button class="primary" onclick={() => run(pickAndOpen)} disabled={busy}>{i18n.t.start.open}</button>
  </div>
  <p class="muted">{hintBefore}<code>medien/</code>{hintAfter}</p>

  {#if error}<p class="error">{error}</p>{/if}

  {#if recent.length > 0}
    <h3>{i18n.t.start.recent}</h3>
    <ul>
      {#each recent as r (r.path)}
        <li>
          <button class="open" onclick={() => run(() => openLocalPath(r.path))} disabled={busy} title={r.path}>
            <span class="name">{r.name}</span>
            <span class="meta">{r.path} · {fmt(r.openedAt)}</span>
          </button>
          <button class="del" title={i18n.t.start.removeRecent} onclick={() => forget(r.path)} disabled={busy}>×</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .start {
    max-width: 44rem;
    margin: 2rem auto;
    padding: 0 1rem;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 1rem;
    margin-bottom: 0.5rem;
  }
  .head h2 {
    margin: 0;
    flex: 1;
  }
  h3 {
    margin: 1.5rem 0 0.5rem;
    font-size: 1rem;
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
    min-width: 0;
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
  }
  .meta {
    font-size: 0.8rem;
    color: var(--muted, #666);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .del {
    border: 1px solid var(--border);
    border-radius: 8px;
    background: var(--panel);
    cursor: pointer;
    padding: 0 0.75rem;
  }
  .error {
    color: #c0392b;
  }
  .muted {
    color: var(--muted, #666);
    font-size: 0.9rem;
  }
</style>
