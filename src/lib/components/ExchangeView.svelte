<script lang="ts">
  /** Bereich „Familie“: Funde senden, Paket öffnen, bisheriger Austausch. */
  import Send from "@lucide/svelte/icons/send";
  import PackageOpen from "@lucide/svelte/icons/package-open";
  import FolderOutput from "@lucide/svelte/icons/folder-output";
  import ShieldCheck from "@lucide/svelte/icons/shield-check";
  import UserRound from "@lucide/svelte/icons/user-round";
  import Users from "@lucide/svelte/icons/users";
  import { app } from "../state.svelte";
  import { exchange } from "../exchange.svelte";
  import { i18n } from "../i18n.svelte";
  import { ui } from "../ui.svelte";
  import { IS_DESKTOP } from "../platform";
  import { desktop, errorText } from "../platform/desktop";
  import EmptyState from "./ui/EmptyState.svelte";
  import ExchangeReview from "./ExchangeReview.svelte";
  import { sendPreset } from "./ExchangeSendDialog.svelte";

  const t = $derived(i18n.t.exchangeView);

  let error = $state<string | null>(null);
  let opening = $state(false);
  let fileInput = $state<HTMLInputElement>();

  const busy = $derived(opening || exchange.busy);

  const latest = (c: { lastSent?: string; lastReceived?: string }) =>
    (c.lastSent ?? "") > (c.lastReceived ?? "") ? (c.lastSent ?? "") : (c.lastReceived ?? "");
  /** Kontakte, der jüngste Austausch zuerst. */
  const contacts = $derived(
    [...exchange.settings.contacts].sort((a, b) => latest(b).localeCompare(latest(a)) || a.name.localeCompare(b.name, i18n.intl)),
  );

  const fmt = (iso: string) => new Date(iso).toLocaleDateString(i18n.intl, { dateStyle: "medium" });

  function send(recipient = "") {
    sendPreset.recipient = recipient;
    ui.open("exchangeSend");
  }

  async function run(action: () => Promise<string | null>) {
    opening = true;
    error = null;
    try {
      error = await action();
    } catch (e) {
      error = errorText(e);
    } finally {
      opening = false;
    }
  }

  function openPackage() {
    if (!IS_DESKTOP) {
      fileInput?.click();
      return;
    }
    void run(async () => {
      const path = await desktop.pickPackage();
      return path ? exchange.openPath(path) : null;
    });
  }

  function onFile(e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    // zurücksetzen, damit dieselbe Datei noch einmal gewählt werden kann
    input.value = "";
    if (file) void run(async () => exchange.openBytes(new Uint8Array(await file.arrayBuffer()), file.name));
  }
</script>

{#if exchange.incoming}
  <ExchangeReview />
{:else}
  <div class="family">
    <div class="hero">
      <span class="mark"><Users size={30} strokeWidth={1.75} /></span>
      <h1>{t.title}</h1>
      <p class="lead">{t.lead}</p>
    </div>

    <section aria-labelledby="exchange-steps">
      <h2 id="exchange-steps">{t.stepsHeading}</h2>
      <ol class="steps">
        <li>
          <span class="num" aria-hidden="true">1</span>
          <span class="step"><strong>{t.step1Title}</strong><span>{t.step1Text}</span></span>
        </li>
        <li>
          <span class="num" aria-hidden="true">2</span>
          <span class="step"><strong>{t.step2Title}</strong><span>{t.step2Text}</span></span>
        </li>
        <li>
          <span class="num" aria-hidden="true">3</span>
          <span class="step"><strong>{t.step3Title}</strong><span>{t.step3Text}</span></span>
        </li>
      </ol>
      <p class="promise"><ShieldCheck size={18} /> <span>{t.promise}</span></p>
    </section>

    <div class="actions">
      <button class="card" data-action="exchange-send" onclick={() => send()}>
        <span class="icon accent"><Send size={26} strokeWidth={1.75} /></span>
        <span class="title">{t.send}</span>
        <span class="text">{t.sendText}</span>
      </button>
      <button
        class="card"
        data-action="exchange-open"
        onclick={openPackage}
        disabled={busy || !app.canEdit}
        aria-describedby={app.canEdit ? undefined : "exchange-readonly"}
      >
        <span class="icon"><PackageOpen size={26} strokeWidth={1.75} /></span>
        <span class="title">{t.open}</span>
        <span class="text">{t.openText}</span>
      </button>
      <button class="card" data-action="excerpt" onclick={() => ui.openExcerpt()}>
        <span class="icon"><FolderOutput size={26} strokeWidth={1.75} /></span>
        <span class="title">{i18n.t.excerptDialog.openCard}</span>
        <span class="text">{i18n.t.excerptDialog.openCardText}</span>
      </button>
    </div>
    {#if !IS_DESKTOP}
      <input bind:this={fileInput} type="file" accept=".stemmly" hidden aria-label={t.fileInputLabel} onchange={onFile} />
    {/if}
    {#if !app.canEdit}<p class="note" id="exchange-readonly">{t.openReadOnly}</p>{/if}
    {#if error}<p class="error" role="alert">{error}</p>{/if}

    <section class="history" aria-labelledby="exchange-history">
      <h2 id="exchange-history">{t.history}</h2>
      {#if contacts.length > 0}
        <ul>
          {#each contacts as c, i (i)}
            <li data-contact={c.name}>
              <span class="who-icon"><UserRound size={18} /></span>
              <span class="who">
                <span class="name">{c.name}</span>
                <span class="meta">
                  <span>{c.lastSent ? t.lastSent(fmt(c.lastSent)) : t.neverSent}</span>
                  <span aria-hidden="true">·</span>
                  <span>{c.lastReceived ? t.lastReceived(fmt(c.lastReceived)) : t.neverReceived}</span>
                </span>
              </span>
              <button aria-label={t.sendAgainTo(c.name)} onclick={() => send(c.name)}><Send size={15} /> {t.sendAgain}</button>
            </li>
          {/each}
        </ul>
      {:else}
        <div class="empty">
          <EmptyState compact icon={Users} title={t.emptyTitle} text={t.emptyText} />
        </div>
      {/if}
    </section>

    {#if IS_DESKTOP}<p class="drop-hint">{t.dropHint}</p>{/if}
  </div>
{/if}

<style>
  .family {
    max-width: 54rem;
    margin: 0 auto;
    padding: 2.5rem 1.5rem 2rem;
    height: 100%;
    overflow-y: auto;
  }
  .hero {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.5rem;
    margin-bottom: 2rem;
  }
  .mark {
    display: inline-flex;
    padding: 0.75rem;
    border-radius: 50%;
    background: var(--accent-soft);
    color: var(--accent-text);
  }
  h1 {
    margin: 0.25rem 0 0;
    font-size: var(--fs-2xl);
    letter-spacing: -0.01em;
  }
  .lead {
    margin: 0;
    max-width: 38rem;
    color: var(--muted);
    font-size: var(--fs-lg);
    line-height: 1.45;
  }
  h2 {
    margin: 0 0 0.5rem;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .steps {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
  }
  .steps li {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
  }
  .num {
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 1.75rem;
    height: 1.75rem;
    border-radius: 50%;
    background: var(--hover);
    color: var(--text);
    font-weight: 600;
  }
  .step {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    min-width: 0;
  }
  .step span {
    color: var(--muted);
    font-size: var(--fs-sm);
    line-height: 1.4;
  }
  .promise {
    display: flex;
    align-items: flex-start;
    gap: 0.6rem;
    margin: 1rem 0 0;
    padding: 0.6rem 0.9rem;
    background: var(--info-soft);
    border: 1px solid var(--info-border);
    border-radius: var(--r-md);
  }
  .promise :global(svg) {
    flex-shrink: 0;
    margin-top: 0.1rem;
    color: var(--info-text);
  }
  .actions {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
    margin-top: 1.5rem;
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
  .note {
    margin: 0.75rem 0 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .error {
    margin: 1rem 0 0;
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  .history {
    margin-top: 2.25rem;
  }
  ul,
  .empty {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
    overflow: hidden;
  }
  ul li {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.65rem 0.9rem;
  }
  ul li + li {
    border-top: 1px solid var(--border);
  }
  .who-icon {
    display: inline-flex;
    color: var(--muted);
  }
  .who {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .name {
    font-weight: 600;
    overflow-wrap: anywhere;
  }
  .meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.4rem;
    font-size: var(--fs-xs);
    color: var(--muted);
  }
  .drop-hint {
    margin: 1.5rem 0 0;
    text-align: center;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  @media (max-width: 760px) {
    .steps,
    .actions {
      grid-template-columns: 1fr;
    }
  }
</style>
