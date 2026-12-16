<script lang="ts">
  /** Einstellungen des Geräts: Darstellung, Schriftgröße, Sprache, Namensanzeige, Suchziele, Updates. */
  import { LOCALES, orderedSearchTargets, type Locale } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";
  import { FONT_SIZES, prefs, THEMES } from "../prefs.svelte";
  import { updater } from "../updater.svelte";
  import { IS_DESKTOP } from "../platform";
  import { desktop, errorText } from "../platform/desktop";
  import { openExternal } from "../links";
  import Dialog from "./ui/Dialog.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.settings);

  /** Alle Suchziele in Menü-Reihenfolge, getrennt nach Personen- und Ortssuche. */
  const targets = $derived(orderedSearchTargets(i18n.locale));
  const targetGroups = $derived([
    { title: t.webSearchPersons, items: targets.filter((x) => x.kind === "person") },
    { title: t.webSearchPlaces, items: targets.filter((x) => x.kind === "place") },
  ]);

  // --- Eigener KI-Schlüssel (nur Desktop; der Schlüssel selbst kommt nie hierher zurück) ---
  let keyStored = $state<boolean | null>(null);
  let keyInput = $state("");
  let keyMessage = $state<{ text: string; error: boolean } | null>(null);
  $effect(() => {
    if (IS_DESKTOP && prefs.value.aiEnabled && keyStored === null) {
      desktop.aiKeyStatus().then((s) => (keyStored = s), () => (keyStored = false));
    }
  });
  async function saveKey() {
    try {
      await desktop.aiKeySet(keyInput);
      keyInput = "";
      keyStored = true;
      keyMessage = { text: i18n.t.aiSettings.keySaved, error: false };
    } catch (e) {
      keyMessage = { text: errorText(e), error: true };
    }
  }
  async function deleteKey() {
    try {
      await desktop.aiKeyDelete();
      keyStored = false;
      keyMessage = { text: i18n.t.aiSettings.keyDeleted, error: false };
    } catch (e) {
      keyMessage = { text: errorText(e), error: true };
    }
  }

  function setTarget(id: string, shown: boolean) {
    const hidden = new Set(prefs.value.hiddenSearchTargets);
    if (shown) hidden.delete(id);
    else hidden.add(id);
    prefs.set("hiddenSearchTargets", [...hidden]);
  }
</script>

<Dialog title={t.title} {onclose} size="md">
  <section>
    <h3>{t.appearance}</h3>
    <div class="row">
      <span class="label" id="set-theme">{t.theme}</span>
      <span class="segmented" role="radiogroup" aria-labelledby="set-theme">
        {#each THEMES as theme (theme)}
          <button
            role="radio"
            aria-checked={prefs.value.theme === theme}
            class:active={prefs.value.theme === theme}
            data-theme-option={theme}
            onclick={() => prefs.set("theme", theme)}
          >
            {t.themes[theme]}
          </button>
        {/each}
      </span>
    </div>
    <div class="row">
      <span class="label" id="set-size">{t.fontSize}</span>
      <span class="segmented" role="radiogroup" aria-labelledby="set-size">
        {#each FONT_SIZES as size (size)}
          <button
            role="radio"
            aria-checked={prefs.value.fontSize === size}
            class:active={prefs.value.fontSize === size}
            data-size-option={size}
            onclick={() => prefs.set("fontSize", size)}
          >
            {t.fontSizes[size]}
          </button>
        {/each}
      </span>
    </div>
    <div class="row">
      <label class="label" for="set-language">{t.language}</label>
      <select id="set-language" value={i18n.locale} onchange={(e) => i18n.set(e.currentTarget.value as Locale)}>
        {#each LOCALES as l (l)}<option value={l}>{i18n.t.language[l]}</option>{/each}
      </select>
    </div>
  </section>

  <section>
    <h3>{t.names}</h3>
    <label class="check">
      <input
        type="checkbox"
        checked={prefs.value.highlightCallName}
        onchange={(e) => prefs.set("highlightCallName", e.currentTarget.checked)}
      />
      {t.highlightCallName}
    </label>
    <label class="check">
      <input
        type="checkbox"
        checked={prefs.value.sortIgnorePrefix}
        onchange={(e) => prefs.set("sortIgnorePrefix", e.currentTarget.checked)}
      />
      {t.sortIgnorePrefix}
    </label>
  </section>

  <section>
    <h3>{t.webSearch}</h3>
    <p class="hint top" id="set-search-hint">{t.webSearchHint}</p>
    <div class="targets">
      {#each targetGroups as g (g.title)}
        <fieldset aria-describedby="set-search-hint">
          <legend>{g.title}</legend>
          {#each g.items as target (target.id)}
            <label class="check" title={target.host}>
              <input
                type="checkbox"
                data-search-target={target.id}
                checked={!prefs.value.hiddenSearchTargets.includes(target.id)}
                onchange={(e) => setTarget(target.id, e.currentTarget.checked)}
              />
              {target.name}
            </label>
          {/each}
        </fieldset>
      {/each}
    </div>
  </section>

  <section>
    <h3>{i18n.t.aiSettings.title}</h3>
    <label class="check">
      <input
        type="checkbox"
        checked={prefs.value.aiEnabled}
        data-setting="ai-enabled"
        aria-describedby="set-ai-hint"
        onchange={(e) => prefs.set("aiEnabled", e.currentTarget.checked)}
      />
      {i18n.t.aiSettings.enable}
    </label>
    <p class="hint" id="set-ai-hint">{i18n.t.aiSettings.hint}</p>
    {#if IS_DESKTOP && prefs.value.aiEnabled}
      <div class="ai-key" data-setting="ai-key">
        <h4>{i18n.t.aiSettings.keyTitle}</h4>
        <p class="hint">{i18n.t.aiSettings.keyHint}</p>
        <p class="key-status">{keyStored ? i18n.t.aiSettings.keyStored : i18n.t.aiSettings.keyNone}</p>
        <div class="key-row">
          <input
            type="password"
            autocomplete="off"
            spellcheck="false"
            placeholder="sk-ant-…"
            aria-label={i18n.t.aiSettings.keyField}
            bind:value={keyInput}
          />
          <button onclick={saveKey} disabled={!keyInput.trim()}>{i18n.t.aiSettings.keySave}</button>
          {#if keyStored}<button onclick={deleteKey}>{i18n.t.aiSettings.keyDelete}</button>{/if}
        </div>
        {#if keyMessage}<p class="hint" class:error={keyMessage.error} role="status">{keyMessage.text}</p>{/if}
        <button class="link" onclick={() => void openExternal("https://console.anthropic.com/settings/keys")}>{i18n.t.aiSettings.keyGet}</button>
      </div>
    {/if}
  </section>

  {#if updater.supported}
    <section>
      <h3>{i18n.t.update.settingsTitle}</h3>
      <label class="check">
        <input
          type="checkbox"
          checked={prefs.value.updateCheck}
          data-setting="update-check"
          aria-describedby="set-update-hint"
          onchange={(e) => prefs.set("updateCheck", e.currentTarget.checked)}
        />
        {i18n.t.update.autoCheck}
      </label>
      <p class="hint" id="set-update-hint">{i18n.t.update.autoCheckHint}</p>
    </section>
  {/if}

  <p class="hint">{t.deviceHint}</p>
</Dialog>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
  }
  section + section {
    border-top: 1px solid var(--border);
    padding-top: 0.9rem;
    margin-top: 0.25rem;
  }
  h3 {
    margin: 0 0 0.1rem;
    font-size: var(--fs-xs);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .row {
    display: flex;
    align-items: center;
    gap: 1rem;
  }
  .label {
    width: 8rem;
    flex-shrink: 0;
  }
  .segmented {
    display: inline-flex;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
    overflow: hidden;
  }
  .segmented button {
    border: none;
    border-radius: 0;
    background: var(--panel);
  }
  .segmented button + button {
    border-left: 1px solid var(--border);
  }
  .segmented button.active {
    background: var(--accent);
    color: var(--on-accent);
  }
  .check {
    display: flex;
    gap: 0.55rem;
    align-items: flex-start;
  }
  .targets {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1rem;
  }
  fieldset {
    border: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }
  legend {
    padding: 0;
    margin-bottom: 0.35rem;
    font-weight: 600;
  }
  .hint.top {
    margin: 0;
  }
  .hint {
    margin: 0.25rem 0 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }

  .ai-key {
    margin-top: 0.75rem;
    padding: 0.6rem 0.75rem;
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }

  .ai-key h4 {
    margin: 0 0 0.25rem;
    font-size: var(--fs-sm);
  }

  .key-status {
    margin: 0.25rem 0;
    font-size: var(--fs-sm);
    font-weight: 600;
  }

  .key-row {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .key-row input {
    flex: 1;
    min-width: 12rem;
  }

  .hint.error {
    color: var(--danger-text);
  }
</style>
