<script lang="ts">
  /**
   * Sicherungsarchiv der geöffneten Datei (PLAN-ERWEITERUNGEN 18): Kopien in
   * `Stemmly-Backups/` mit Zeitpunkt, Größe und Vergleich zum aktuellen
   * Stand; als Kopie öffnen, wiederherstellen (vorher geschützte Kopie),
   * Ordner zeigen, alle löschen. Nur Desktop.
   */
  import { countRecords, diffRecords, parseGedcom, serializeGedcom, summarizeDiff } from "@stemmly/gedcom-core";
  import { app } from "../state.svelte";
  import { treeSettings } from "../settings.svelte";
  import { prefs } from "../prefs.svelte";
  import { ask, message } from "../platform";
  import { offerMovedMedia } from "../media-order.svelte";
  import { backupDate, desktop, errorText, type BackupEntry } from "../platform/desktop";
  import { i18n } from "../i18n.svelte";
  import ArchiveRestore from "@lucide/svelte/icons/archive-restore";
  import Copy from "@lucide/svelte/icons/copy";
  import FolderOpen from "@lucide/svelte/icons/folder-open";
  import Shield from "@lucide/svelte/icons/shield";
  import Trash from "@lucide/svelte/icons/trash-2";
  import Dialog from "./ui/Dialog.svelte";
  import EmptyState from "./ui/EmptyState.svelte";

  let { onclose }: { onclose: () => void } = $props();

  const t = $derived(i18n.t.backupsDialog);

  let backups = $state<BackupEntry[]>([]);
  let loading = $state(true);
  let error = $state<string | null>(null);
  let busy = $state(false);
  let selected = $state<string | null>(null);
  /** Gelesener Inhalt der gewählten Kopie mit Personenzahl und Vergleich. */
  let detail = $state<{ name: string; text: string; persons: number; summary: string } | null>(null);
  let reading = $state(false);

  const fmt = $derived(new Intl.DateTimeFormat(i18n.intl, { dateStyle: "medium", timeStyle: "short" }));
  const when = (b: BackupEntry) => fmt.format(backupDate(b));
  const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
  const chosen = $derived(backups.find((b) => b.name === selected) ?? null);

  async function refresh() {
    const path = app.localPath;
    if (!path) return;
    loading = true;
    error = null;
    try {
      backups = await desktop.listBackups(path);
      if (selected && !backups.some((b) => b.name === selected)) {
        selected = null;
        detail = null;
      }
    } catch (e) {
      error = errorText(e);
    } finally {
      loading = false;
    }
  }

  $effect(() => {
    void refresh();
  });

  async function choose(b: BackupEntry) {
    const path = app.localPath;
    if (!path || !app.model) return;
    selected = b.name;
    detail = null;
    reading = true;
    try {
      const { text } = await desktop.readBackup(path, b.name);
      if (selected !== b.name) return;
      const persons = countRecords(parseGedcom(text)).INDI;
      const summary = summarizeDiff(diffRecords(text, serializeGedcom(app.model.file)));
      detail = { name: b.name, text, persons, summary };
    } catch (e) {
      error = errorText(e);
    } finally {
      reading = false;
    }
  }

  function openCopy(b: BackupEntry) {
    if (!detail || detail.name !== b.name) return;
    const base = app.fileName.replace(/\.ged$/i, "");
    const label = `${base} (${b.date} ${b.time.slice(0, 2)}.${b.time.slice(2)}).ged`;
    const text = detail.text;
    // Die Kopie gehört zu keiner Datei: Baum-Einstellungen nicht in die Begleitdatei des Originals schreiben
    treeSettings.close();
    app.load(text, label);
    app.notice = t.copyOpened(when(b));
    onclose();
  }

  async function restore(b: BackupEntry) {
    const path = app.localPath;
    if (!path) return;
    if (!(await ask(t.restoreAsk(when(b), app.dirty)))) return;
    busy = true;
    error = null;
    try {
      await desktop.restoreBackup(path, b.name);
      const failed = await app.reloadLocal();
      if (failed) {
        error = failed;
        return;
      }
      app.notice = t.restored(when(b));
      onclose();
      await offerMovedMedia();
    } catch (e) {
      error = errorText(e);
    } finally {
      busy = false;
    }
  }

  async function showFolder() {
    const path = app.localPath;
    if (!path || backups.length === 0) return;
    try {
      const dir = await desktop.backupDir(path);
      const sep = dir.includes("\\") && !dir.includes("/") ? "\\" : "/";
      await desktop.revealInFolder(`${dir}${sep}${(chosen ?? backups[0]).name}`);
    } catch (e) {
      error = errorText(e);
    }
  }

  async function deleteAll() {
    const path = app.localPath;
    if (!path || backups.length === 0) return;
    if (!(await ask(t.deleteAsk(backups.length)))) return;
    busy = true;
    error = null;
    try {
      const count = await desktop.deleteBackups(path);
      selected = null;
      detail = null;
      await refresh();
      await message(t.deleted(count));
    } catch (e) {
      error = errorText(e);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={t.title(app.fileName)} {onclose} size="lg">
  <p class="hint">{t.intro}</p>

  {#if !prefs.value.autoBackup}
    <div class="off" role="status">
      <span>{t.off}</span>
      <button onclick={() => prefs.set("autoBackup", true)} data-action="backup-turn-on">{t.turnOn}</button>
    </div>
  {/if}

  {#if error}<p class="error" role="alert">{error}</p>{/if}

  {#if !app.localPath}
    <p class="muted">{t.notLocal}</p>
  {:else if loading}
    <p class="muted">{i18n.t.common.loading}</p>
  {:else if backups.length === 0}
    <EmptyState icon={ArchiveRestore} title={t.none} text={t.noneText} />
  {:else}
    <div class="layout">
      <ul class="list" aria-label={t.colSaved} data-backups-list>
        {#each backups as b (b.name)}
          <li>
            <button class="entry" class:chosen={b.name === selected} aria-pressed={b.name === selected} onclick={() => choose(b)} data-backup={b.name}>
              <span class="when">{when(b)}</span>
              <span class="meta">
                {kb(b.size)}
                {#if b.keep}<span class="badge" title={t.keepTitle}><Shield size={11} /> {t.keep}</span>{/if}
              </span>
            </button>
          </li>
        {/each}
      </ul>
      <section class="detail" aria-live="polite">
        {#if !chosen}
          <p class="muted">{t.choose}</p>
        {:else}
          <h3>{when(chosen)}</h3>
          {#if reading}
            <p class="muted">{t.reading}</p>
          {:else if detail && detail.name === chosen.name}
            <p data-backup-persons>{t.persons(detail.persons)} · {kb(chosen.size)}</p>
            <p class="since">{t.since}</p>
            <p data-backup-summary>{detail.summary}</p>
            <div class="actions">
              <button class="primary" onclick={() => restore(chosen)} disabled={busy} title={t.restoreTitle} data-action="backup-restore">
                <ArchiveRestore size={14} /> {t.restore}
              </button>
              <button onclick={() => openCopy(chosen)} disabled={busy} title={t.openCopyTitle} data-action="backup-open-copy">
                <Copy size={14} /> {t.openCopy}
              </button>
            </div>
          {/if}
        {/if}
      </section>
    </div>
  {/if}

  <p class="hint">{t.privacy}</p>

  {#snippet footer()}
    <button onclick={showFolder} disabled={busy || backups.length === 0} data-action="backup-folder"><FolderOpen size={14} /> {t.showFolder}</button>
    <button class="danger" onclick={deleteAll} disabled={busy || backups.length === 0} data-action="backup-delete-all"><Trash size={14} /> {t.deleteAll}</button>
    <span class="spacer"></span>
    <button onclick={onclose}>{i18n.t.common.close}</button>
  {/snippet}
</Dialog>

<style>
  p {
    margin: 0;
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .muted {
    color: var(--muted);
  }
  .off {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    justify-content: space-between;
    padding: 0.5rem 0.75rem;
    border-radius: var(--r-md);
    background: var(--warn-soft);
    color: var(--warn-text);
    border: 1px solid var(--warn-border);
    font-size: var(--fs-sm);
  }
  .layout {
    display: grid;
    grid-template-columns: minmax(14rem, 1fr) 1.4fr;
    gap: 1rem;
    min-height: 16rem;
  }
  .list {
    list-style: none;
    margin: 0;
    padding: 0;
    max-height: 22rem;
    overflow-y: auto;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .list li + li {
    border-top: 1px solid var(--border);
  }
  .entry {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 0.1rem;
    width: 100%;
    border: 0;
    border-radius: 0;
    background: none;
    text-align: left;
    padding: 0.45rem 0.7rem;
  }
  /* Nicht `active`: die globale Regel `button.active` setzte weiße Schrift auf hellem Grund */
  .entry.chosen {
    background: var(--accent-soft);
    box-shadow: inset 3px 0 0 var(--accent);
  }
  .when {
    font-weight: 600;
  }
  .meta {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: var(--fs-xs);
    color: var(--muted);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.2rem;
    font-weight: 600;
    padding: 0 0.45rem;
    border-radius: 999px;
    background: var(--accent);
    color: var(--on-accent);
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  .detail h3 {
    margin: 0;
    font-size: var(--fs-md, 1rem);
  }
  .since {
    font-size: var(--fs-sm);
    color: var(--muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }
  .spacer {
    flex: 1;
  }
  .error {
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  @media (max-width: 40rem) {
    .layout {
      grid-template-columns: 1fr;
    }
  }
</style>
