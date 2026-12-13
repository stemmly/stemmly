<script lang="ts">
  /** „Über Stemmly“: Version, Lizenz, Datenschutz und der Weg zum Unterstützen. */
  import Heart from "@lucide/svelte/icons/heart";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import RefreshCw from "@lucide/svelte/icons/refresh-cw";
  import { i18n } from "../i18n.svelte";
  import { IS_DESKTOP } from "../platform";
  import { APP_VERSION, LICENSES_URL, openExternal, REPO_URL, SUPPORT_URL, WEBSITE_URL } from "../links";
  import { updater } from "../updater.svelte";
  import Dialog from "./ui/Dialog.svelte";
  import Logo from "./ui/Logo.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.about);
  const u = $derived(i18n.t.update);

  /** Ergebnis der Suche nach Updates, wie es unter der Version steht. */
  const updateState = $derived.by(() => {
    if (updater.status === "checking") return u.checking;
    if (updater.status === "current") return u.current;
    if (updater.status === "checkFailed") return u.checkFailed;
    if (updater.version && updater.status !== "idle") return u.availableShort(updater.version);
    return "";
  });

  /** Hinweis-Karte (wieder) zeigen und diesen Dialog schließen. */
  function showUpdate() {
    updater.dismissed = false;
    onclose();
  }

  const links = $derived([
    { label: t.website, url: WEBSITE_URL },
    { label: t.sourceCode, url: REPO_URL },
    { label: t.thirdParty, url: LICENSES_URL },
  ]);
</script>

<Dialog title={t.title} {onclose} size="sm">
  <div class="head">
    <Logo size={56} />
    <div>
      <p class="name">Stemmly</p>
      <p class="version">{t.version(APP_VERSION)}</p>
    </div>
  </div>
  <p class="tagline">{t.tagline}</p>

  {#if updater.supported}
    <div class="update">
      <button
        class="link"
        data-action="update-check"
        disabled={["checking", "downloading", "installing"].includes(updater.status)}
        onclick={() => void updater.check()}
      >
        <RefreshCw size={14} />
        {u.check}
      </button>
      <span role="status" data-update-state={updater.status}>
        {updateState}
        {#if updater.version && updater.status !== "idle" && updater.dismissed}
          <button class="link" data-action="update-show" onclick={showUpdate}>{u.show}</button>
        {/if}
      </span>
    </div>
  {/if}

  {#if IS_DESKTOP}<p>{t.privacy}{#if updater.supported}{" "}{u.privacy}{/if}</p>{/if}
  <p>{t.license}</p>

  <ul class="links">
    {#each links as link (link.url)}
      <li>
        <a
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          onclick={(e) => {
            e.preventDefault();
            void openExternal(link.url);
          }}
        >
          {link.label} <ExternalLink size={13} />
        </a>
      </li>
    {/each}
  </ul>

  <p class="credits">{t.credits}</p>

  <div class="support">
    <div>
      <p class="support-title">{t.supportTitle}</p>
      <p class="support-text">{t.supportText}</p>
    </div>
    <button onclick={() => void openExternal(SUPPORT_URL)} data-action="support">
      <Heart size={16} />
      {t.support}
    </button>
  </div>
</Dialog>

<style>
  p {
    margin: 0;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 1rem;
  }
  .name {
    font-size: 1.4rem;
    font-weight: 700;
    letter-spacing: -0.01em;
  }
  .version {
    color: var(--muted);
  }
  .tagline {
    font-size: var(--fs-lg);
  }
  .update {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.9rem;
    font-size: var(--fs-sm);
  }
  .update button {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .update [role="status"] {
    color: var(--muted);
  }
  .links {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
  }
  .links a {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
  }
  .credits {
    color: var(--muted);
    font-size: var(--fs-xs);
  }
  .support {
    display: flex;
    align-items: center;
    gap: 1rem;
    border-top: 1px solid var(--border);
    padding-top: 0.9rem;
    margin-top: 0.25rem;
  }
  .support-title {
    font-weight: 600;
  }
  .support-text {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .support button {
    flex-shrink: 0;
  }
</style>
