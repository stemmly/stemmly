<script lang="ts">
  /** Einstellungen des Geräts: Darstellung, Schriftgröße, Sprache, Namensanzeige, Suchziele, Updates. */
  import { LOCALES, orderedSearchTargets, searchTargetVisible, type Locale, type SearchTarget } from "@stemmly/gedcom-core";
  import { ui, type SettingsTab } from "../ui.svelte";
  import { searchTargetOptions } from "../expert-settings";
  import AdvancedSettings from "./AdvancedSettings.svelte";
  import { i18n } from "../i18n.svelte";
  import { FONT_SIZES, prefs, THEMES } from "../prefs.svelte";
  import { updater } from "../updater.svelte";
  import { IS_DESKTOP, ask } from "../platform";
  import { app } from "../state.svelte";
  import { desktop, errorText } from "../platform/desktop";
  import { APP_VERSION, openExternal } from "../links";
  import { saveBinaryFile } from "../platform";
  import { mcp } from "../mcp.svelte";
  import { mcpBridgeScript, mcpBundle } from "@stemmly/gedcom-core";
  import { AI_PROVIDERS, aiProvider, type AiProviderId } from "../ai-providers";
  import { chosenModel, listModels, loadAiConfig } from "../ai-assistant";
  import Dialog from "./ui/Dialog.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.settings);

  /** Alle Suchziele in Menü-Reihenfolge, getrennt nach Personen- und Ortssuche. */
  const targetOptions = $derived(searchTargetOptions(prefs.value));
  const targets = $derived(orderedSearchTargets(i18n.locale, [], { ...targetOptions, all: true }));
  const visible = (target: SearchTarget) => searchTargetVisible(target, { ...targetOptions, hidden: prefs.value.hiddenSearchTargets });
  const targetGroups = $derived([
    { title: t.webSearchPersons, items: targets.filter((x) => x.kind === "person") },
    { title: t.webSearchPlaces, items: targets.filter((x) => x.kind === "place") },
  ]);

  /** Sicherungen ausschalten nur nach Sicherheitshinweis; einschalten sofort. */
  async function toggleAutoBackup(e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget;
    if (input.checked) {
      prefs.set("autoBackup", true);
      return;
    }
    if (await ask(i18n.t.backupSettings.offAsk)) prefs.set("autoBackup", false);
    else input.checked = true;
  }

  // --- Eigener KI-Schlüssel (nur Desktop; der Schlüssel selbst kommt nie hierher zurück) ---
  const provider = $derived(aiProvider(prefs.value.aiProvider));
  const providerName = (id: AiProviderId) => (id === "custom" ? i18n.t.aiSettings.customProvider : aiProvider(id).name);
  let keyStatus = $state<{ stored: boolean; url: string | null } | null>(null);
  let keyInput = $state("");
  let urlInput = $state("");
  let keyMessage = $state<{ text: string; error: boolean } | null>(null);
  let models = $state<string[]>([]);
  let modelMessage = $state<{ text: string; error: boolean } | null>(null);
  let loadingModels = $state(false);
  async function refreshKeyStatus(id: AiProviderId) {
    try {
      const s = await desktop.aiKeyStatus(id);
      if (prefs.value.aiProvider === id) keyStatus = s;
    } catch {
      keyStatus = { stored: false, url: null };
    }
  }
  $effect(() => {
    const id = provider.id;
    if (IS_DESKTOP && prefs.value.aiEnabled) {
      keyStatus = null;
      models = [];
      modelMessage = null;
      void refreshKeyStatus(id);
    }
  });
  function chooseProvider(id: AiProviderId) {
    keyInput = "";
    urlInput = "";
    keyMessage = null;
    prefs.set("aiProvider", id);
  }
  async function saveKey() {
    const id = provider.id;
    try {
      if (id === "custom") await desktop.aiKeySet(id, keyInput, urlInput, i18n.t.aiSettings.customConfirm);
      else await desktop.aiKeySet(id, keyInput);
      keyInput = "";
      urlInput = "";
      await refreshKeyStatus(id);
      keyMessage = { text: i18n.t.aiSettings.keySaved, error: false };
    } catch (e) {
      keyMessage = { text: errorText(e), error: true };
    }
  }
  async function deleteKey() {
    const id = provider.id;
    try {
      await desktop.aiKeyDelete(id);
      await refreshKeyStatus(id);
      models = [];
      keyMessage = { text: i18n.t.aiSettings.keyDeleted, error: false };
    } catch (e) {
      keyMessage = { text: errorText(e), error: true };
    }
  }
  function setModel(model: string) {
    prefs.set("aiModels", { ...prefs.value.aiModels, [provider.id]: model.trim() });
  }
  async function loadModels() {
    loadingModels = true;
    modelMessage = null;
    try {
      const { config } = await loadAiConfig();
      if (!config) return;
      models = await listModels(config);
      modelMessage = { text: i18n.t.aiSettings.modelsLoaded(models.length), error: false };
    } catch (e) {
      modelMessage = { text: e instanceof Error ? e.message : String(e), error: true };
    } finally {
      loadingModels = false;
    }
  }

  let bundleMessage = $state<string | null>(null);
  async function saveBundle() {
    if (await saveBinaryFile("stemmly.mcpb", mcpBundle(APP_VERSION), "application/zip", "MCP Bundle")) {
      bundleMessage = i18n.t.mcp.bundleSaved;
    }
  }
  /** Eintrag für die MCP-Einstellungen anderer Programme (nach dem Ablegen der Brücke). */
  let mcpEntry = $state<string | null>(null);
  let mcpEntryCopied = $state(false);
  let mcpEntryError = $state<string | null>(null);
  async function setUpOther() {
    mcpEntryError = null;
    try {
      const path = await desktop.mcpInstallBridge(mcpBridgeScript(APP_VERSION));
      mcpEntry = JSON.stringify({ mcpServers: { stemmly: { command: "node", args: [path] } } }, null, 2);
      mcpEntryCopied = false;
    } catch (e) {
      mcpEntryError = errorText(e);
    }
  }
  async function copyMcpEntry() {
    if (!mcpEntry) return;
    await navigator.clipboard.writeText(mcpEntry);
    mcpEntryCopied = true;
  }
  const timeOf = (d: Date) => d.toLocaleTimeString(i18n.intl, { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  /** Ein- oder ausblenden; ein Ziel außerhalb der Forschungsländer wird ausdrücklich eingeblendet. */
  function setTarget(target: SearchTarget, show: boolean) {
    const hidden = new Set(prefs.value.hiddenSearchTargets);
    const shown = new Set(prefs.value.shownSearchTargets);
    if (show) {
      hidden.delete(target.id);
      if (!searchTargetVisible(target, { ...targetOptions, hidden: [...hidden] })) shown.add(target.id);
    } else {
      hidden.add(target.id);
      shown.delete(target.id);
    }
    prefs.set("hiddenSearchTargets", [...hidden]);
    if (prefs.value.advancedSettings) prefs.set("shownSearchTargets", [...shown]);
  }

  const tabs = $derived<SettingsTab[]>(prefs.value.advancedSettings ? ["general", "research", "ai", "advanced"] : ["general", "research", "ai"]);
  $effect(() => {
    if (!tabs.includes(ui.settingsTab)) ui.settingsTab = "general";
  });
  /** Pfeiltasten zwischen den Bereichen (WAI-ARIA Tabs). */
  function tabKey(e: KeyboardEvent) {
    const i = tabs.indexOf(ui.settingsTab);
    const next = e.key === "ArrowRight" ? (i + 1) % tabs.length : e.key === "ArrowLeft" ? (i - 1 + tabs.length) % tabs.length : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    ui.settingsTab = tabs[next];
    queueMicrotask(() => document.getElementById(`set-tab-${tabs[next]}`)?.focus());
  }
</script>

<Dialog title={t.title} {onclose} size="md">
  <div class="tabs" role="tablist" aria-label={i18n.t.settingsTabs.label}>
    {#each tabs as tab (tab)}
      <button
        role="tab"
        id="set-tab-{tab}"
        aria-selected={ui.settingsTab === tab}
        aria-controls="set-panel"
        tabindex={ui.settingsTab === tab ? 0 : -1}
        class:active={ui.settingsTab === tab}
        data-settings-tab={tab}
        onclick={() => (ui.settingsTab = tab)}
        onkeydown={tabKey}
      >
        {i18n.t.settingsTabs[tab]}
      </button>
    {/each}
  </div>

  <div class="panel" id="set-panel" role="tabpanel" aria-labelledby="set-tab-{ui.settingsTab}">
  {#if ui.settingsTab === "general"}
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
  {#if IS_DESKTOP}
    <section>
      <h3>{i18n.t.backupSettings.title}</h3>
      <label class="check">
        <input
          type="checkbox"
          checked={prefs.value.autoBackup}
          data-setting="auto-backup"
          aria-describedby="set-backup-hint"
          onchange={toggleAutoBackup}
        />
        {i18n.t.backupSettings.auto}
      </label>
      <p class="hint" id="set-backup-hint">{i18n.t.backupSettings.hint}</p>
      {#if app.localPath}
        <button class="link manage" onclick={() => ui.open("backups")} data-action="manage-backups">{i18n.t.backupSettings.manage}</button>
      {/if}
    </section>
  {/if}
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

  <section>
    <label class="check">
      <input
        type="checkbox"
        checked={prefs.value.advancedSettings}
        data-setting="advanced"
        aria-describedby="set-advanced-hint"
        onchange={(e) => prefs.set("advancedSettings", e.currentTarget.checked)}
      />
      {i18n.t.advanced.enable}
    </label>
    <p class="hint" id="set-advanced-hint">{i18n.t.advanced.enableHint}</p>
  </section>
  <p class="hint">{t.deviceHint}</p>
  {:else if ui.settingsTab === "research"}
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
                checked={visible(target)}
                onchange={(e) => setTarget(target, e.currentTarget.checked)}
              />
              {target.name}
            </label>
          {/each}
        </fieldset>
      {/each}
    </div>
  </section>
  {:else if ui.settingsTab === "ai"}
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
        <label class="field">
          {i18n.t.aiSettings.provider}
          <select value={provider.id} data-setting="ai-provider" onchange={(e) => chooseProvider(e.currentTarget.value as AiProviderId)}>
            {#each AI_PROVIDERS as p (p.id)}
              <option value={p.id}>{providerName(p.id)}</option>
            {/each}
          </select>
        </label>
        {#if provider.id === "custom"}<p class="hint">{i18n.t.aiSettings.customHint}</p>{/if}
        <p class="key-status">
          {#if keyStatus?.stored}
            {provider.id === "custom" && keyStatus.url ? i18n.t.aiSettings.customStored(keyStatus.url) : i18n.t.aiSettings.keyStored}
          {:else}
            {i18n.t.aiSettings.keyNone}
          {/if}
        </p>
        {#if provider.id === "custom"}
          <input
            type="url"
            spellcheck="false"
            placeholder="http://localhost:11434/v1"
            aria-label={i18n.t.aiSettings.customUrl}
            data-field="ai-url"
            bind:value={urlInput}
          />
        {/if}
        <div class="key-row">
          <input
            type="password"
            autocomplete="off"
            spellcheck="false"
            placeholder={provider.id === "custom" ? i18n.t.aiSettings.customKeyOptional : provider.keyPlaceholder}
            aria-label={provider.id === "custom" ? i18n.t.aiSettings.customKeyOptional : i18n.t.aiSettings.keyField}
            bind:value={keyInput}
          />
          {#if provider.id === "custom"}
            <button onclick={saveKey} disabled={!urlInput.trim()}>{i18n.t.aiSettings.customSave}</button>
          {:else}
            <button onclick={saveKey} disabled={!keyInput.trim()}>{i18n.t.aiSettings.keySave}</button>
          {/if}
          {#if keyStatus?.stored}<button onclick={deleteKey}>{provider.id === "custom" ? i18n.t.aiSettings.customDelete : i18n.t.aiSettings.keyDelete}</button>{/if}
        </div>
        {#if keyMessage}<p class="hint" class:error={keyMessage.error} role="status">{keyMessage.text}</p>{/if}
        {#if provider.keyUrl}
          <button class="link" onclick={() => void openExternal(provider.keyUrl!)}>{i18n.t.aiSettings.keyGet(provider.vendor)}</button>
        {/if}
        {#if keyStatus?.stored}
          <label class="field" for="ai-model">{i18n.t.aiSettings.model}</label>
            <div class="key-row">
              <input
                id="ai-model"
                type="text"
                spellcheck="false"
                list="ai-models"
                value={chosenModel(provider.id)}
                placeholder={provider.defaultModel ?? ""}
                data-field="ai-model"
                onchange={(e) => setModel(e.currentTarget.value)}
              />
              <button onclick={loadModels} disabled={loadingModels} data-action="ai-models">{i18n.t.aiSettings.modelLoad}</button>
            </div>
          <datalist id="ai-models">
            {#each models as m (m)}<option value={m}></option>{/each}
          </datalist>
          <p class="hint" class:error={modelMessage?.error} role="status">{modelMessage?.text ?? i18n.t.aiSettings.modelHint}</p>
          {#if !provider.webSearch}<p class="hint">{i18n.t.aiSettings.webSearchOnlyClaude}</p>{/if}
        {/if}
      </div>
      <div class="ai-key" data-setting="mcp">
        <h4>{i18n.t.mcp.title}</h4>
        <p class="hint">{i18n.t.mcp.hint}</p>
        <label class="check">
          <input
            type="checkbox"
            checked={prefs.value.mcpEnabled}
            data-setting="mcp-enabled"
            onchange={(e) => prefs.set("mcpEnabled", e.currentTarget.checked)}
          />
          {i18n.t.mcp.enable}
        </label>
        <p class="key-status" role="status">{mcp.running ? i18n.t.mcp.running(mcp.client) : (mcp.error ?? i18n.t.mcp.stopped)}</p>
        {#if prefs.value.mcpEnabled}
          <button onclick={saveBundle} data-action="mcp-bundle">{i18n.t.mcp.bundle}</button>
          <p class="hint">{bundleMessage ?? i18n.t.mcp.bundleHint}</p>
          <button onclick={setUpOther} data-action="mcp-other">{i18n.t.mcp.other}</button>
          {#if mcpEntryError}<p class="hint error" role="alert">{mcpEntryError}</p>{/if}
          {#if mcpEntry}
            <p class="hint">{i18n.t.mcp.otherHint}</p>
            <pre class="mcp-entry" data-field="mcp-entry">{mcpEntry}</pre>
            <button onclick={copyMcpEntry}>{mcpEntryCopied ? i18n.t.mcp.otherCopied : i18n.t.mcp.otherCopy}</button>
          {/if}
          <details class="mcp-log">
            <summary>{i18n.t.mcp.log} ({mcp.log.length})</summary>
            {#if mcp.log.length === 0}
              <p class="hint">{i18n.t.mcp.logEmpty}</p>
            {:else}
              <ul>
                {#each mcp.log.slice(0, 15) as entry, i (i)}
                  <li><span class="muted">{timeOf(entry.time)}</span> {entry.tool}{#if entry.detail} · {entry.detail}{/if}</li>
                {/each}
              </ul>
            {/if}
          </details>
        {/if}
      </div>
    {/if}
  </section>

  {:else}
    <AdvancedSettings />
  {/if}
  </div>
</Dialog>

<style>
  .tabs {
    display: flex;
    gap: 0.25rem;
    border-bottom: 1px solid var(--border);
    margin: -0.25rem 0 1rem;
  }
  .tabs button {
    border: none;
    border-bottom: 2px solid transparent;
    border-radius: 0;
    background: none;
    padding: 0.4rem 0.75rem;
    color: var(--muted);
    margin-bottom: -1px;
  }
  .tabs button:hover:not(:disabled) {
    background: var(--hover);
    border-color: transparent;
    border-bottom-color: var(--border-strong);
  }
  .tabs button.active {
    color: var(--text);
    border-bottom-color: var(--accent);
    font-weight: 600;
  }
  .panel {
    display: flex;
    flex-direction: column;
  }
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

  .ai-key .field {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    margin: 0.5rem 0 0.25rem;
    font-size: var(--fs-sm);
  }

  .ai-key input[type="url"] {
    width: 100%;
    box-sizing: border-box;
    margin-bottom: 0.5rem;
  }

  .mcp-entry {
    margin: 0.25rem 0 0.5rem;
    padding: 0.5rem;
    background: var(--panel-2);
    border-radius: var(--r-sm, 4px);
    font-size: var(--fs-xs);
    white-space: pre-wrap;
    word-break: break-all;
  }

  .mcp-log {
    margin-top: 0.5rem;
    font-size: var(--fs-sm);
  }

  .mcp-log ul {
    margin: 0.25rem 0 0;
    padding-left: 1rem;
    font-family: var(--font-mono);
  }
  .manage {
    align-self: flex-start;
  }
</style>
