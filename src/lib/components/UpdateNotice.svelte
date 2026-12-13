<script lang="ts">
  /**
   * Hinweis auf eine neue Version (Desktop-App): unaufdringliche Karte unten
   * rechts. Geladen und neu gestartet wird erst auf Knopfdruck.
   */
  import Download from "@lucide/svelte/icons/download";
  import X from "@lucide/svelte/icons/x";
  import { i18n } from "../i18n.svelte";
  import { openExternal, releaseUrl } from "../links";
  import { updater } from "../updater.svelte";

  const t = $derived(i18n.t.update);
  const version = $derived(updater.version ?? "");
  const percent = $derived(updater.progress === null ? null : Math.round(updater.progress * 100));
  const busy = $derived(updater.status === "downloading" || updater.status === "installing");
  const openRelease = () => void openExternal(releaseUrl(version));
</script>

{#if updater.visible}
  <section class="notice" aria-label={t.label} data-update={updater.status}>
    <div class="badge" aria-hidden="true"><Download size={18} /></div>
    <div class="body">
      <!-- Statuswechsel (geladen, bereit, Fehler) werden vorgelesen -->
      <div role="status">
        {#if updater.status === "available"}
          <p class="title">{t.available(version)}</p>
          <p class="text">{updater.mode === "self" ? t.availableText : t.manualText}</p>
        {:else if updater.status === "downloading"}
          <p class="title">{percent === null ? t.downloading : t.downloadingPercent(percent)}</p>
        {:else if updater.status === "ready"}
          <p class="title">{t.ready(version)}</p>
          <p class="text">{t.readyText}</p>
        {:else if updater.status === "installing"}
          <p class="title">{t.installing}</p>
        {:else}
          <p class="title">{t.failed}</p>
          <p class="text">{t.failedText}</p>
        {/if}
      </div>

      {#if busy}
        <progress max="100" value={updater.status === "downloading" ? (percent ?? undefined) : undefined} aria-label={t.downloading}
        ></progress>
      {:else}
        <div class="actions">
          {#if updater.status === "available" && updater.mode === "self"}
            <button class="primary" data-action="update-install" onclick={() => void updater.download()}>{t.install}</button>
          {:else if updater.status === "available"}
            <button class="primary" data-action="update-download-page" onclick={openRelease}>{t.openDownload}</button>
          {:else if updater.status === "ready"}
            <button class="primary" data-action="update-restart" onclick={() => void updater.installAndRestart()}>{t.restart}</button>
          {:else}
            <button class="primary" data-action="update-retry" onclick={() => void updater.retry()}>{t.retry}</button>
            <button data-action="update-download-page" onclick={openRelease}>{t.openDownload}</button>
          {/if}
          {#if updater.status === "available" && updater.mode === "self"}
            <button class="link" data-action="update-notes" onclick={openRelease}>{t.whatsNew}</button>
          {/if}
        </div>
      {/if}
    </div>
    {#if !busy}
      <button class="icon close" title={t.later} aria-label={t.later} data-action="update-later" onclick={() => updater.dismiss()}>
        <X size={16} />
      </button>
    {/if}
  </section>
{/if}

<style>
  .notice {
    position: fixed;
    right: 1rem;
    bottom: 1rem;
    /* über dem Inhalt, unter Menüs und Dialogen */
    z-index: 120;
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    width: min(24rem, calc(100vw - 2rem));
    padding: 0.85rem 0.6rem 0.85rem 0.9rem;
    background: var(--panel);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-2);
  }
  .badge {
    display: grid;
    place-items: center;
    flex-shrink: 0;
    width: 2rem;
    height: 2rem;
    border-radius: 50%;
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  .body {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
  }
  p {
    margin: 0;
  }
  .title {
    font-weight: 600;
  }
  .text {
    margin-top: 0.15rem;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 0.75rem;
  }
  progress {
    width: 100%;
    height: 0.4rem;
    accent-color: var(--accent-text);
  }
  .close {
    flex-shrink: 0;
  }
</style>
