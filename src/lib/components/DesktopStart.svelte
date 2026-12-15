<script lang="ts">
  /**
   * Startbildschirm der Desktop-App: neuen Stammbaum beginnen, Datei öffnen,
   * Beispiel-Familie ansehen — darunter die zuletzt geöffneten Dateien.
   */
  import Sprout from "@lucide/svelte/icons/sprout";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Users from "@lucide/svelte/icons/users";
  import FileText from "@lucide/svelte/icons/file-text";
  import X from "@lucide/svelte/icons/x";
  import { pickAndOpen, openLocalPath } from "../local-file";
  import { desktop, errorText } from "../platform/desktop";
  import { recentFiles, removeRecent, type RecentFile } from "../platform/recent";
  import { i18n } from "../i18n.svelte";
  import { ui } from "../ui.svelte";
  import { exchange } from "../exchange.svelte";
  import PackageOpen from "@lucide/svelte/icons/package-open";
  import Truck from "@lucide/svelte/icons/truck";
  import Logo from "./ui/Logo.svelte";

  const t = $derived(i18n.t.start);

  let recent = $state<RecentFile[]>(recentFiles());
  let error = $state<string | null>(null);
  let busy = $state(false);

  async function run(action: () => Promise<string | null>) {
    busy = true;
    error = null;
    try {
      // wartet ein Paket des Familien-Austauschs, wird es mit dem geöffneten Stammbaum verglichen
      error = (await action()) ?? (await exchange.openPending());
    } finally {
      busy = false;
      recent = recentFiles();
    }
  }

  /** Legt die mitgelieferte Beispiel-Familie beim ersten Mal an und öffnet sie. */
  async function openSample(): Promise<string | null> {
    try {
      return await openLocalPath(await desktop.installSample());
    } catch (e) {
      return t.sampleFailed(errorText(e));
    }
  }

  function forget(path: string) {
    removeRecent(path);
    recent = recentFiles();
  }

  const fmt = (d: string) => new Date(d).toLocaleString(i18n.intl, { dateStyle: "medium", timeStyle: "short" });
</script>

<div class="start">
  <div class="hero">
    <Logo size={64} />
    <h1>{t.title}</h1>
    <p class="lead">{t.lead}</p>
  </div>

  {#if exchange.pendingPath}
    <div class="pending" role="status">
      <PackageOpen size={18} />
      <span>
        {i18n.t.exchangeCommon.pendingPackage}
        {i18n.t.exchangeCommon.pendingNoTree}
        <button class="link" onclick={() => run(() => exchange.startTreeFromPending())} disabled={busy} title={i18n.t.exchangeCommon.startFromPackageTitle} data-action="start-from-package">
          {i18n.t.exchangeCommon.startFromPackage}
        </button>
      </span>
    </div>
  {/if}

  <div class="actions">
    <button class="card" onclick={() => ui.open("newTree")} disabled={busy} data-action="new-tree">
      <span class="icon accent"><Sprout size={26} strokeWidth={1.75} /></span>
      <span class="title">{t.newTree}</span>
      <span class="text">{t.newTreeText}</span>
    </button>
    <button class="card" onclick={() => run(pickAndOpen)} disabled={busy} data-action="open-file">
      <span class="icon"><FolderOpen size={26} strokeWidth={1.75} /></span>
      <span class="title">{t.open}</span>
      <span class="text">{t.openText}</span>
    </button>
    <button class="card" onclick={() => run(openSample)} disabled={busy} data-action="open-sample">
      <span class="icon"><Users size={26} strokeWidth={1.75} /></span>
      <span class="title">{t.sample}</span>
      <span class="text">{t.sampleText}</span>
    </button>
  </div>

  <button class="move" onclick={() => ui.open("move")} disabled={busy} data-action="move">
    <Truck size={20} strokeWidth={1.75} />
    <span class="move-text">
      <span class="move-title">{t.move}</span>
      <span class="move-sub">{t.moveText}</span>
    </span>
  </button>

  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if recent.length > 0}
    <section class="recent">
      <h2>{t.recent}</h2>
      <ul>
        {#each recent as r (r.path)}
          <li>
            <button class="open" onclick={() => run(() => openLocalPath(r.path))} disabled={busy} title={r.path}>
              <span class="file-icon"><FileText size={18} /></span>
              <span class="file">
                <span class="name">{r.name}</span>
                <span class="meta">{r.path}</span>
              </span>
              <span class="when">{fmt(r.openedAt)}</span>
            </button>
            <button class="ghost icon del" title={t.removeRecent} aria-label={t.removeRecent} onclick={() => forget(r.path)} disabled={busy}>
              <X size={16} />
            </button>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  <p class="drop-hint">{t.dropHint}</p>
</div>

<style>
  .start {
    max-width: 54rem;
    margin: 0 auto;
    padding: 3rem 1.5rem 2rem;
    height: 100%;
    overflow-y: auto;
  }
  .hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.4rem;
    margin-bottom: 2rem;
  }
  h1 {
    margin: 0.6rem 0 0;
    font-size: var(--fs-2xl);
    letter-spacing: -0.01em;
  }
  .lead {
    margin: 0;
    color: var(--muted);
    font-size: var(--fs-lg);
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    text-align: left;
    gap: 0.35rem;
    padding: 1.1rem 1.1rem 1.2rem;
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-1);
  }
  .card:hover:not(:disabled) {
    background: var(--panel);
    border-color: var(--accent-text);
  }
  .icon {
    display: inline-flex;
    padding: 0.55rem;
    border-radius: var(--r-md);
    background: var(--hover);
    color: var(--muted);
    margin-bottom: 0.35rem;
  }
  .icon.accent {
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  .title {
    font-weight: 600;
    font-size: var(--fs-lg);
  }
  .text {
    color: var(--muted);
    font-size: var(--fs-sm);
    line-height: 1.4;
  }
  .recent {
    margin-top: 2.25rem;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    overflow: hidden;
  }
  li {
    display: flex;
    align-items: center;
    gap: 0.25rem;
    padding-right: 0.4rem;
  }
  li + li {
    border-top: 1px solid var(--border);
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
    padding: 0.65rem 0.9rem;
  }
  .file-icon {
    display: inline-flex;
    color: var(--muted);
  }
  .file {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-weight: 600;
  }
  .meta {
    font-size: var(--fs-xs);
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .when {
    font-size: var(--fs-xs);
    color: var(--muted);
    white-space: nowrap;
  }
  .del {
    color: var(--muted);
  }
  .error {
    margin: 1rem 0 0;
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  .move {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    width: 100%;
    margin-top: 1rem;
    padding: 0.75rem 1.1rem;
    text-align: left;
    border-radius: var(--r-lg);
    color: var(--muted);
  }
  .move:hover:not(:disabled) {
    background: var(--panel);
    border-color: var(--accent-text);
  }
  .move-text {
    display: flex;
    flex-direction: column;
  }
  .move-title {
    font-weight: 600;
    color: var(--text);
  }
  .move-sub {
    font-size: var(--fs-sm);
  }
  .pending {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    margin: 0 0 1rem;
    padding: 0.6rem 0.9rem;
    background: var(--info-soft);
    border: 1px solid var(--info-border);
    border-radius: var(--r-md);
  }
  .pending :global(svg) {
    flex-shrink: 0;
    margin-top: 0.1rem;
  }
  .drop-hint {
    margin: 1.5rem 0 0;
    text-align: center;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  @media (max-width: 760px) {
    .actions {
      grid-template-columns: 1fr;
    }
  }
</style>
