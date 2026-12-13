<script lang="ts" module>
  /**
   * Vorbelegung für das nächste Öffnen des Dialogs (z. B. „Erneut senden“ in
   * der Übersicht): wird beim Öffnen übernommen und wieder geleert.
   */
  export const sendPreset = $state({ recipient: "" });
</script>

<script lang="ts">
  /** Dialog „Funde senden“: auswählen, was verschickt wird, und das Paket speichern. */
  import { branchOf, lifespanOf, nameOf, personsChangedSince, withCloseRelatives, type ExchangeContentOptions, type ExchangeLiving } from "@stemmly/gedcom-core";
  import ChevronRight from "@lucide/svelte/icons/chevron-right";
  import CircleCheck from "@lucide/svelte/icons/circle-check";
  import Info from "@lucide/svelte/icons/info";
  import Mail from "@lucide/svelte/icons/mail";
  import Save from "@lucide/svelte/icons/save";
  import { app } from "../state.svelte";
  import { exchange, type CreatedPackage } from "../exchange.svelte";
  import { filters } from "../filters.svelte";
  import { i18n } from "../i18n.svelte";
  import { IS_DESKTOP } from "../platform";
  import { errorText } from "../platform/desktop";
  import Dialog from "./ui/Dialog.svelte";
  import PersonPicker from "./PersonPicker.svelte";

  let { onclose }: { onclose: () => void } = $props();

  type Scope = "changed" | "branch" | "filter" | "all";

  const t = $derived(i18n.t.exchangeSend);
  const uid = $props.id();

  // --- 1. An wen, von wem ---------------------------------------------------
  let recipient = $state(sendPreset.recipient);
  sendPreset.recipient = "";
  let sender = $state(exchange.settings.senderName);
  let senderMissing = $state(false);
  let senderInput = $state<HTMLInputElement>();

  const contacts = $derived(exchange.settings.contacts);
  /** Bekannter Kontakt zum eingegebenen Namen (Groß-/Kleinschreibung egal). */
  const contact = $derived.by(() => {
    const key = recipient.trim().toLocaleLowerCase();
    if (!key) return null;
    // gleichnamige Kontakte (zwei Stammbäume, ein Name): den nehmen, an den schon gesendet wurde
    const same = contacts.filter((c) => c.name.trim().toLocaleLowerCase() === key);
    return same.find((c) => c.lastSent) ?? same[0] ?? null;
  });
  const lastSent = $derived(contact?.lastSent ?? null);

  // --- 2. Umfang ------------------------------------------------------------
  /** Ausdrückliche Wahl; ohne sie gilt die Vorbelegung (Änderungen seit dem letzten Mal, sonst ein Zweig). */
  let chosen = $state<Scope | null>(null);
  const hasFilters = $derived(filters.saved.length > 0);
  /** Ob es seit dem letzten Paket an diesen Kontakt überhaupt Änderungen gibt. */
  const changedSinceLast = $derived(!!lastSent && !!app.model && personsChangedSince(app.model, new Date(lastSent)).size > 0);
  const scope: Scope = $derived(
    chosen && (chosen !== "changed" || lastSent) && (chosen !== "filter" || hasFilters) ? chosen : changedSinceLast ? "changed" : "branch",
  );

  let personXref = $state<string | null>(app.detailXref ?? app.focusXref);
  let picking = $state(false);
  let ancestors = $state<number | null>(3);
  let descendants = $state<number | null>(1);
  let filterId = $state<string | null>(filters.activeId);

  const person = $derived(personXref ? app.model?.individual(personXref) : undefined);
  const filter = $derived(filters.byId(filterId) ?? filters.saved[0] ?? null);
  const generations = (v: number | null) => Math.min(10, Math.max(0, Math.trunc(Number(v)) || 0));

  const persons = $derived.by((): Set<string> | null => {
    const m = app.model;
    if (!m) return new Set();
    if (scope === "all") return null;
    if (scope === "changed") return lastSent ? withCloseRelatives(m, personsChangedSince(m, new Date(lastSent))) : new Set();
    if (scope === "filter") return filter ? filters.apply(filter) : new Set();
    return person ? withCloseRelatives(m, branchOf(m, person.xref!, { ancestors: generations(ancestors), descendants: generations(descendants) })) : new Set();
  });

  // --- 3./4. Lebende Personen, weitere Optionen ------------------------------
  let living = $state<ExchangeLiving>("anonymize");
  let includeMedia = $state(true);
  let includeNotes = $state(true);
  let includeSources = $state(true);
  /** „Weitere Optionen“: von selbst offen, sobald dort etwas abgewählt ist. */
  let more = $state(false);
  const moreOpen = $derived(more || !includeMedia || !includeNotes || !includeSources);

  // --- 5. Nachricht ----------------------------------------------------------
  let message = $state("");

  // --- 6. Zusammenfassung ----------------------------------------------------
  const content: ExchangeContentOptions = $derived({ persons, living, includeNotes, includeSources, includeMedia });
  const draft = $derived.by(() => {
    try {
      return exchange.preview(content);
    } catch {
      return null;
    }
  });
  const empty = $derived(!draft || draft.persons === 0);
  const missingIds = $derived(app.canEdit ? exchange.missingUids() : 0);

  // --- 7. Erstellen ----------------------------------------------------------
  let busy = $state(false);
  let error = $state<string | null>(null);
  let idsAdded = $state(false);
  let done = $state.raw<{ created: CreatedPackage; byMail: boolean; path: string | null } | null>(null);

  const fmt = (iso: string) => new Date(iso).toLocaleDateString(i18n.intl, { dateStyle: "long" });

  async function send(byMail: boolean) {
    error = null;
    if (!sender.trim()) {
      senderMissing = true;
      senderInput?.focus();
      return;
    }
    if (empty || busy) return;
    busy = true;
    try {
      if (missingIds > 0) idsAdded = true;
      // bekannter Kontakt: in seiner gespeicherten Schreibweise, damit er in der Übersicht derselbe bleibt
      const created = await exchange.create({ ...content, senderName: sender, recipient: contact?.name ?? recipient, message });
      const result = byMail ? await exchange.mail(created) : await exchange.save(created);
      // null = im Speichern-Dialog abgebrochen: das Formular bleibt, wie es ist
      if (result) done = { created, byMail, path: typeof result === "string" ? result : null };
    } catch (e) {
      error = errorText(e);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title={t.title} {onclose} size="lg">
  {#if done}
    <div class="done" data-done role="status">
      <span class="done-icon"><CircleCheck size={36} strokeWidth={1.5} /></span>
      <h3>{t.doneTitle}</h3>
      <p class="file">
        <span class="muted">{t.doneFile}</span>
        <strong>{done.path?.split(/[\\/]/).pop() || done.created.fileName}</strong>
        {#if done.path}<span class="path muted">{done.path}</span>{/if}
      </p>
      <p>{done.byMail ? (IS_DESKTOP ? t.doneNextMailDesktop : t.doneNextMailWeb) : t.doneNextSave}</p>
      {#if idsAdded && app.dirty}
        <p class="notice"><Info size={16} /> <span>{t.doneSaveTree}</span></p>
      {/if}
      {#if done.created.skippedMedia.length > 0}
        <div class="skipped">
          <p>{t.skipped(done.created.skippedMedia.length)}</p>
          <ul>
            {#each done.created.skippedMedia as path (path)}<li>{path}</li>{/each}
          </ul>
        </div>
      {/if}
    </div>
  {:else}
    <p class="muted intro">{t.intro}</p>

    <section>
      <fieldset>
        <legend>{t.whoHeading}</legend>
        <div class="who">
          <label class="field">
            <span class="label">{t.recipient}</span>
            <input
              type="text"
              data-field="recipient"
              list="{uid}-contacts"
              autocomplete="off"
              maxlength="120"
              placeholder={t.recipientPlaceholder}
              bind:value={recipient}
            />
            <span class="hint">{t.recipientHint}</span>
          </label>
          <datalist id="{uid}-contacts">
            {#each new Set(contacts.map((c) => c.name)) as name (name)}<option value={name}></option>{/each}
          </datalist>
          <label class="field">
            <span class="label">{t.sender}</span>
            <input
              type="text"
              data-field="sender"
              autocomplete="name"
              maxlength="120"
              required
              aria-invalid={senderMissing}
              aria-describedby="{uid}-sender-hint"
              bind:this={senderInput}
              bind:value={sender}
              oninput={() => (senderMissing = false)}
            />
            {#if senderMissing}
              <span class="hint invalid" id="{uid}-sender-hint" role="alert">{t.senderMissing}</span>
            {:else}
              <span class="hint" id="{uid}-sender-hint">{t.senderHint}</span>
            {/if}
          </label>
        </div>
      </fieldset>
    </section>

    <section>
      <fieldset>
        <legend>{t.scopeHeading}</legend>
        {#if lastSent && contact}
          <label class="choice">
            <input type="radio" name="{uid}-scope" data-scope="changed" checked={scope === "changed"} onchange={() => (chosen = "changed")} />
            <span>
              {t.scopeChanged(contact.name)}
              <span class="hint">{t.scopeChangedHint(fmt(lastSent))}</span>
            </span>
          </label>
        {/if}
        <label class="choice">
          <input type="radio" name="{uid}-scope" data-scope="branch" checked={scope === "branch"} onchange={() => (chosen = "branch")} />
          <span>
            {t.scopeBranch}
            <span class="hint">{t.scopeBranchHint}</span>
          </span>
        </label>
        {#if scope === "branch"}
          <div class="sub">
            <span class="inline">
              <span class="muted">{t.person}</span>
              {#if person}
                <strong>{nameOf(person).full}</strong>
                <span class="muted">{lifespanOf(person)}</span>
                <button data-action="exchange-pick-person" onclick={() => (picking = true)}>{i18n.t.common.change}</button>
              {:else}
                <span class="muted">{t.noPerson}</span>
                <button data-action="exchange-pick-person" onclick={() => (picking = true)}>{t.pickPerson}</button>
              {/if}
            </span>
            <label class="inline">
              {t.ancestors}
              <input type="number" min="0" max="10" step="1" data-field="ancestors" bind:value={ancestors} />
              {t.generations}
            </label>
            <label class="inline">
              {t.descendants}
              <input type="number" min="0" max="10" step="1" data-field="descendants" bind:value={descendants} />
              {t.generations}
            </label>
          </div>
        {/if}
        {#if hasFilters}
          <label class="choice">
            <input type="radio" name="{uid}-scope" data-scope="filter" checked={scope === "filter"} onchange={() => (chosen = "filter")} />
            <span>{t.scopeFilter}</span>
          </label>
          {#if scope === "filter"}
            <div class="sub">
              <label class="inline">
                <span class="muted">{t.filter}</span>
                <select data-field="filter" value={filter?.id ?? ""} onchange={(e) => (filterId = e.currentTarget.value || null)}>
                  {#each filters.saved as f (f.id)}<option value={f.id}>{f.name}</option>{/each}
                </select>
              </label>
            </div>
          {/if}
        {/if}
        <label class="choice">
          <input type="radio" name="{uid}-scope" data-scope="all" checked={scope === "all"} onchange={() => (chosen = "all")} />
          <span>{t.scopeAll}</span>
        </label>
        {#if scope === "changed" || scope === "branch"}
          <p class="hint">{t.relativesHint}</p>
        {/if}
      </fieldset>
    </section>

    <section>
      <fieldset>
        <legend>{t.livingHeading}</legend>
        <label class="choice">
          <input type="radio" name="{uid}-living" data-living="anonymize" bind:group={living} value="anonymize" />
          <span>{t.livingAnonymize} <span class="hint">{t.livingAnonymizeHint}</span></span>
        </label>
        <label class="choice">
          <input type="radio" name="{uid}-living" data-living="remove" bind:group={living} value="remove" />
          <span>{t.livingRemove} <span class="hint">{t.livingRemoveHint}</span></span>
        </label>
        <label class="choice">
          <input type="radio" name="{uid}-living" data-living="keep" bind:group={living} value="keep" />
          <span>{t.livingKeep} <span class="hint">{t.livingKeepHint}</span></span>
        </label>
      </fieldset>
    </section>

    <details open={moreOpen} ontoggle={(e) => (more = e.currentTarget.open)}>
      <summary><ChevronRight size={16} /> {t.more}</summary>
      <fieldset class="more">
        <legend class="sr-only">{t.alsoSend}</legend>
        <div class="checks">
          <label class="choice"><input type="checkbox" data-field="media" bind:checked={includeMedia} /> {t.media}</label>
          <label class="choice"><input type="checkbox" data-field="notes" bind:checked={includeNotes} /> {t.notes}</label>
          <label class="choice"><input type="checkbox" data-field="sources" bind:checked={includeSources} /> {t.sources}</label>
        </div>
      </fieldset>
    </details>

    <section>
      <label class="field">
        <span class="legend">{t.message}</span>
        <textarea data-field="message" rows="3" maxlength="2000" placeholder={t.messagePlaceholder} bind:value={message}></textarea>
      </label>
    </section>

    {#if missingIds > 0 && !empty}
      <p class="hint ids"><Info size={15} /> <span>{t.idsHint}</span></p>
    {/if}

    <!-- bleibt beim Scrollen sichtbar: was gesendet wird, soll man bei jeder Wahl sehen -->
    <div class="bottom">
      {#if error}<p class="error" role="alert">{error}</p>{/if}
      <section class="summary" class:empty data-summary aria-live="polite">
        <h3>{t.summaryHeading}</h3>
        {#if !draft || empty}
          <p>{scope === "branch" && !person ? t.emptyNoPerson : scope === "changed" ? t.emptyChanged : t.emptyOther}</p>
        {:else}
          <p class="counts">{t.summary(draft.persons, draft.families, draft.mediaPaths.length)}</p>
          {#if draft.living > 0}
            <p class="hint">
              {living === "anonymize"
                ? t.summaryPlaceholders(draft.living)
                : living === "remove"
                  ? t.summaryLivingRemoved(draft.living)
                  : t.summaryLivingKept(draft.living)}
            </p>
          {/if}
        {/if}
      </section>
    </div>
  {/if}

  {#snippet footer()}
    {#if done}
      <button class="primary" data-action="exchange-done" onclick={onclose}>{t.done}</button>
    {:else}
      {#if busy}<span class="muted" role="status">{t.creating}</span><span class="spacer"></span>{/if}
      <button onclick={onclose} disabled={busy}>{i18n.t.common.cancel}</button>
      <button data-action="exchange-mail" onclick={() => send(true)} disabled={busy || empty}><Mail size={16} /> {t.mail}</button>
      <button class="primary" data-action="exchange-save" onclick={() => send(false)} disabled={busy || empty}><Save size={16} /> {t.save}</button>
    {/if}
  {/snippet}
</Dialog>

{#if picking}
  <PersonPicker
    title={t.pickerTitle}
    allowCreate={false}
    onpick={(x) => {
      personXref = x;
      picking = false;
    }}
    oncancel={() => (picking = false)}
  />
{/if}

<style>
  p {
    margin: 0;
  }
  fieldset {
    border: none;
    margin: 0;
    padding: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  /* Trennlinie am umgebenden Abschnitt: am fieldset würde die Legende sie verdecken */
  section,
  details {
    border-top: 1px solid var(--border);
    padding-top: 0.75rem;
  }
  legend,
  .legend,
  h3 {
    width: 100%;
    margin: 0;
    padding: 0 0 0.5rem;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
    font-weight: 600;
  }
  .who {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem 1rem;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    min-width: 0;
  }
  .label {
    font-weight: 600;
  }
  .choice {
    display: flex;
    gap: 0.5rem;
    align-items: flex-start;
  }
  .choice input {
    margin-top: 0.2rem;
    flex-shrink: 0;
  }
  .hint {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .choice .hint {
    display: block;
  }
  .hint.invalid {
    color: var(--danger-text);
  }
  .sub {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1.5rem;
    margin: 0 0 0.25rem 1.6rem;
    padding: 0.6rem 0.75rem;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  .inline {
    display: inline-flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .sub > .inline:first-child {
    flex-basis: 100%;
  }
  .sub > label.inline:only-child {
    flex-basis: auto;
  }
  input[type="number"] {
    width: 4.25rem;
  }
  select {
    max-width: 18rem;
  }
  .checks {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1.5rem;
  }
  summary {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    cursor: pointer;
    list-style: none;
    font-weight: 600;
    border-radius: var(--r-sm);
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary :global(svg) {
    transition: transform 0.12s;
  }
  details[open] summary :global(svg) {
    transform: rotate(90deg);
  }
  .more {
    padding-top: 0.75rem;
  }
  /* Felder, die mit Tab angesprungen werden, nicht unter der haftenden Zusammenfassung verstecken */
  :global(.dialog-body:has(> .bottom)) {
    scroll-padding-bottom: 9rem;
  }
  /* Haftet am unteren Rand des Dialoginhalts und deckt dessen Innenabstand (1.25rem) mit ab,
     damit darunter nichts durchscheint. */
  .bottom {
    position: sticky;
    bottom: -1.25rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
    margin: -0.25rem 0 -1.25rem;
    padding: 0.25rem 0 1.25rem;
    background: var(--panel);
  }
  .summary {
    display: flex;
    flex-direction: column;
    gap: 0.15rem;
    padding: 0.6rem 0.9rem;
    background: var(--accent-soft);
    border: 1px solid var(--border-strong);
    border-radius: var(--r-md);
    box-shadow: var(--shadow-1);
  }
  .summary.empty {
    background: var(--warn-soft);
    border-color: var(--warn-border);
  }
  .summary h3 {
    padding-bottom: 0;
    color: var(--text);
  }
  .summary .hint {
    color: var(--text);
  }
  .counts {
    font-size: var(--fs-lg);
    font-weight: 600;
  }
  .ids {
    display: flex;
    align-items: flex-start;
    gap: 0.4rem;
  }
  .ids :global(svg),
  .notice :global(svg) {
    flex-shrink: 0;
    margin-top: 0.15rem;
  }
  .error {
    color: var(--danger-text);
    background: var(--danger-soft);
    border-radius: var(--r-md);
    padding: 0.5rem 0.75rem;
  }
  .done {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.75rem;
    padding: 1.5rem 1rem 0.5rem;
    max-width: 36rem;
    margin: 0 auto;
  }
  .done-icon {
    display: inline-flex;
    color: var(--accent-text);
  }
  .done h3 {
    padding: 0;
    font-size: var(--fs-xl);
    text-transform: none;
    letter-spacing: 0;
    color: var(--text);
  }
  .file {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 0 0.4rem;
    overflow-wrap: anywhere;
  }
  .path {
    flex-basis: 100%;
    font-size: var(--fs-sm);
  }
  .notice {
    display: flex;
    align-items: flex-start;
    gap: 0.5rem;
    text-align: left;
    padding: 0.6rem 0.9rem;
    background: var(--info-soft);
    border: 1px solid var(--info-border);
    border-radius: var(--r-md);
  }
  .skipped {
    align-self: stretch;
    text-align: left;
    padding: 0.6rem 0.9rem;
    background: var(--warn-soft);
    border: 1px solid var(--warn-border);
    border-radius: var(--r-md);
  }
  .skipped ul {
    margin: 0.35rem 0 0;
    padding-left: 1.25rem;
    max-height: 8rem;
    overflow-y: auto;
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  @media (max-width: 640px) {
    .who {
      grid-template-columns: 1fr;
    }
  }
</style>
