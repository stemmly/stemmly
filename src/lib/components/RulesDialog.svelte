<script lang="ts">
  /**
   * Prüfregeln der Plausibilitätsprüfung (Plan 1.6): Regeln ein-/ausschalten
   * und Grenzwerte anpassen. Gespeichert in den Baum-Einstellungen — bei
   * Server-Bäumen für alle Nutzer, am Desktop in der Begleitdatei.
   */
  import {
    DEFAULT_LIMITS,
    LIMIT_LABELS_DE,
    PLAUSIBILITY_RULES,
    effectiveLimits,
    ruleEnabled,
    type PlausibilityLimits,
  } from "@stemmly/gedcom-core";
  import { treeSettings } from "../settings.svelte";

  let { onClose }: { onClose: () => void } = $props();

  const settings = $derived(treeSettings.data.plausibility);
  const limits = $derived(effectiveLimits(settings.limits));
  const ruleCodes = Object.keys(PLAUSIBILITY_RULES);
  const limitKeys = Object.keys(DEFAULT_LIMITS) as (keyof PlausibilityLimits)[];
  /** Grenzwerte, die keiner Regel zugeordnet sind (z. B. Spielraum), stehen oben. */
  const generalLimits = limitKeys.filter((k) => !ruleCodes.some((c) => PLAUSIBILITY_RULES[c].limits?.includes(k)));
  const customized = $derived(
    Object.keys(settings.limits).length > 0 || Object.keys(settings.enabled).length > 0,
  );

  function save(next: { limits?: Record<string, number>; enabled?: Record<string, boolean> }) {
    void treeSettings.update({
      plausibility: { limits: next.limits ?? settings.limits, enabled: next.enabled ?? settings.enabled },
    });
  }

  function setEnabled(code: string, on: boolean) {
    const enabled = { ...settings.enabled };
    if (on === PLAUSIBILITY_RULES[code].enabled) delete enabled[code];
    else enabled[code] = on;
    save({ enabled });
  }

  function setLimit(key: keyof PlausibilityLimits, raw: string) {
    const value = Number(raw.replace(",", "."));
    const next = { ...settings.limits };
    if (raw.trim() === "" || value === DEFAULT_LIMITS[key]) delete next[key];
    else if (Number.isFinite(value) && value >= 0 && value <= LIMIT_LABELS_DE[key].max) next[key] = value;
    else return; // ungültig: Eingabe wird beim nächsten Rendern zurückgesetzt
    save({ limits: next });
  }

  function reset() {
    save({ limits: {}, enabled: {} });
  }
</script>

{#snippet limitInput(key: keyof PlausibilityLimits)}
  <label class="limit">
    <span>{LIMIT_LABELS_DE[key].label}</span>
    <input
      type="number"
      min="0"
      max={LIMIT_LABELS_DE[key].max}
      step="1"
      value={limits[key]}
      class:changed={limits[key] !== DEFAULT_LIMITS[key]}
      onchange={(e) => setLimit(key, e.currentTarget.value)}
      aria-label={LIMIT_LABELS_DE[key].label}
    />
    <span class="unit">{LIMIT_LABELS_DE[key].unit}</span>
    {#if limits[key] !== DEFAULT_LIMITS[key]}<span class="default">Standard {DEFAULT_LIMITS[key]}</span>{/if}
  </label>
{/snippet}

<div
  class="backdrop"
  onclick={(e) => e.target === e.currentTarget && onClose()}
  onkeydown={(e) => e.key === "Escape" && onClose()}
  role="presentation"
>
  <div class="dialog" role="dialog" aria-modal="true" aria-label="Prüfregeln">
    <div class="head">
      <h2>Prüfregeln</h2>
      {#if customized}<button onclick={reset}>Standard wiederherstellen</button>{/if}
      <button class="close" onclick={onClose} title="Schließen">×</button>
    </div>
    <p class="hint">
      {treeSettings.shared
        ? "Änderungen gelten für alle, die diesen Baum bearbeiten."
        : "Änderungen gelten für diesen Baum."}
      Ungenaue Daten lösen nur dann einen Befund aus, wenn der Widerspruch sicher ist.
    </p>

    <div class="general">
      {#each generalLimits as key (key)}{@render limitInput(key)}{/each}
    </div>

    <ul>
      {#each ruleCodes as code (code)}
        {@const rule = PLAUSIBILITY_RULES[code]}
        {@const on = ruleEnabled(code, settings.enabled)}
        <li class:off={!on}>
          <label class="rule">
            <input type="checkbox" checked={on} onchange={(e) => setEnabled(code, e.currentTarget.checked)} />
            <span class="badge {rule.severity}">{rule.severity === "error" ? "Fehler" : "Hinweis"}</span>
            {rule.label}
          </label>
          {#if rule.limits && on}
            <div class="limits">
              {#each rule.limits as key (key)}{@render limitInput(key)}{/each}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    {#if treeSettings.error}<p class="error">{treeSettings.error}</p>{/if}
  </div>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgba(0, 0, 0, 0.4);
    display: flex;
    align-items: center;
    justify-content: center;
    z-index: 100;
  }
  .dialog {
    width: 40rem;
    max-width: calc(100vw - 2rem);
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    padding: 1.5rem;
    max-height: calc(100vh - 4rem);
    overflow-y: auto;
  }
  .head {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
  }
  .head h2 {
    margin: 0;
    flex: 1;
    font-size: 1.1rem;
  }
  .head button:not(.close) {
    font-size: 0.8rem;
    padding: 0.2rem 0.6rem;
  }
  .close {
    border: none;
    background: none;
    font-size: 1.4rem;
    line-height: 1;
    cursor: pointer;
    color: var(--muted);
  }
  .hint {
    font-size: 0.8rem;
    color: var(--muted);
    margin: 0 0 0.75rem;
  }
  .general {
    padding: 0.5rem 0.75rem;
    background: var(--neutral);
    border-radius: 8px;
    margin-bottom: 0.5rem;
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--neutral);
  }
  li.off .rule {
    color: var(--muted);
  }
  .rule {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
  }
  .limits {
    margin: 0.3rem 0 0.1rem 1.6rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .limit {
    display: flex;
    align-items: center;
    gap: 0.4rem;
    font-size: 0.85rem;
  }
  .limit > span:first-child {
    min-width: 15rem;
  }
  .limit input {
    width: 4.5rem;
    font: inherit;
    padding: 0.15rem 0.35rem;
    border: 1px solid var(--border);
    border-radius: 6px;
  }
  .limit input.changed {
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .unit,
  .default {
    color: var(--muted);
    font-size: 0.8rem;
  }
  .badge {
    font-size: 0.7rem;
    border-radius: 6px;
    padding: 0.05rem 0.4rem;
  }
  .badge.error {
    background: #fde2e1;
    color: #9b1c15;
  }
  .badge.warning {
    background: #fff1cc;
    color: #7a5600;
  }
  .error {
    color: #9b1c15;
    font-size: 0.85rem;
  }
</style>
