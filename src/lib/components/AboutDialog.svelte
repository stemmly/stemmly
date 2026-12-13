<script lang="ts">
  /** „Über Stemmly“: Version, Lizenz, Datenschutz und der Weg zum Unterstützen. */
  import Heart from "@lucide/svelte/icons/heart";
  import ExternalLink from "@lucide/svelte/icons/external-link";
  import { i18n } from "../i18n.svelte";
  import { IS_DESKTOP } from "../platform";
  import { APP_VERSION, LICENSES_URL, openExternal, REPO_URL, SUPPORT_URL, WEBSITE_URL } from "../links";
  import Dialog from "./ui/Dialog.svelte";
  import Logo from "./ui/Logo.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.about);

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

  {#if IS_DESKTOP}<p>{t.privacy}</p>{/if}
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
