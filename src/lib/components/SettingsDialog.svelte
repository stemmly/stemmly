<script lang="ts">
  /** Einstellungen des Geräts: Darstellung, Schriftgröße, Sprache, Namensanzeige, Updates. */
  import { LOCALES, type Locale } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";
  import { FONT_SIZES, prefs, THEMES } from "../prefs.svelte";
  import { updater } from "../updater.svelte";
  import Dialog from "./ui/Dialog.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const t = $derived(i18n.t.settings);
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
  .hint {
    margin: 0.25rem 0 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
</style>
