<script lang="ts">
  /**
   * Prüfregeln der Plausibilitätsprüfung (Plan 1.6): Regeln ein-/ausschalten
   * und Grenzwerte anpassen. Gespeichert in den Baum-Einstellungen — bei
   * Server-Bäumen für alle Nutzer, am Desktop in der Begleitdatei.
   */
  import {
    DEFAULT_LIMITS,
    limitLabels,
    ruleLabel,
    PLAUSIBILITY_RULES,
    effectiveLimits,
    ruleEnabled,
    type PlausibilityLimits,
  } from "@stemmly/gedcom-core";
  import { treeSettings } from "../settings.svelte";
  import { i18n } from "../i18n.svelte";
  import Dialog from "./ui/Dialog.svelte";
  import OctagonExclamationPoint from "@lucide/svelte/icons/octagon-exclamation-point";
  import RotateCcw from "@lucide/svelte/icons/rotate-ccw";
  import TriangleExclamationPoint from "@lucide/svelte/icons/triangle-exclamation-point";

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
    else if (Number.isFinite(value) && value >= 0 && value <= limitLabels()[key].max) next[key] = value;
    else return; // ungültig: Eingabe wird beim nächsten Rendern zurückgesetzt
    save({ limits: next });
  }

  function reset() {
    save({ limits: {}, enabled: {} });
  }
</script>

{#snippet limitInput(key: keyof PlausibilityLimits)}
  <label class="limit">
    <span class="name">{limitLabels()[key].label}</span>
    <input
      type="number"
      min="0"
      max={limitLabels()[key].max}
      step="1"
      value={limits[key]}
      class:changed={limits[key] !== DEFAULT_LIMITS[key]}
      onchange={(e) => setLimit(key, e.currentTarget.value)}
      aria-label={limitLabels()[key].label}
    />
    <span class="unit">{limitLabels()[key].unit}</span>
    {#if limits[key] !== DEFAULT_LIMITS[key]}<span class="default">{i18n.t.rulesDialog.defaultValue(DEFAULT_LIMITS[key])}</span>{/if}
  </label>
{/snippet}

<Dialog title={i18n.t.rulesDialog.title} subtitle={i18n.t.rulesDialog.hint(treeSettings.shared)} onclose={onClose} size="lg">
  {#if generalLimits.length}
    <section>
      <h3>{i18n.t.rulesDialog.general}</h3>
      <div class="general">
        {#each generalLimits as key (key)}{@render limitInput(key)}{/each}
      </div>
    </section>
  {/if}

  <section>
    <h3>{i18n.t.rulesDialog.rules}</h3>
    <ul>
      {#each ruleCodes as code (code)}
        {@const rule = PLAUSIBILITY_RULES[code]}
        {@const on = ruleEnabled(code, settings.enabled)}
        <li class:off={!on}>
          <label class="rule">
            <input type="checkbox" checked={on} onchange={(e) => setEnabled(code, e.currentTarget.checked)} />
            <span class="text">{ruleLabel(code)}</span>
            <span class="badge {rule.severity}">
              {#if rule.severity === "error"}<OctagonExclamationPoint size={13} />{:else}<TriangleExclamationPoint size={13} />{/if}{rule.severity === "error"
                ? i18n.t.researchView.severityError
                : i18n.t.researchView.severityWarning}</span>
          </label>
          {#if rule.limits && on}
            <div class="limits">
              {#each rule.limits as key (key)}{@render limitInput(key)}{/each}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  </section>
  {#if treeSettings.error}<p class="error" role="alert">{treeSettings.error}</p>{/if}

  {#snippet footer()}
    <button onclick={reset} disabled={!customized}><RotateCcw size={15} />{i18n.t.rulesDialog.reset}</button>
    <span class="spacer"></span>
    <button class="primary" onclick={onClose}>{i18n.t.rulesDialog.done}</button>
  {/snippet}
</Dialog>

<style>
  section {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }
  h3 {
    margin: 0;
    font-size: var(--fs-xs);
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .general {
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
    padding: 0.5rem 0.75rem;
    background: var(--panel-2);
    border: 1px solid var(--border);
    border-radius: var(--r-md);
  }
  ul {
    list-style: none;
    margin: 0;
    padding: 0;
  }
  li {
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--border);
  }
  li:last-child {
    border-bottom: none;
  }
  li.off .text {
    color: var(--muted);
  }
  .rule {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    cursor: pointer;
  }
  .rule .text {
    flex: 1;
    min-width: 0;
  }
  .limits {
    margin: 0.5rem 0 0 1.5rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }
  .limit {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: var(--fs-sm);
  }
  .limit .name {
    flex: 0 1 15rem;
  }
  /* Eingabefelder bündig mit denen im Kasten „Allgemein“ */
  .limits .name {
    flex-basis: 14.25rem;
  }
  .limit input {
    width: 5rem;
    font-size: var(--fs-sm);
    padding: 0.25rem 0.5rem;
  }
  .limit input.changed {
    border-color: var(--accent-text);
    background: var(--accent-soft);
  }
  .unit,
  .default {
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .badge {
    display: inline-flex;
    align-items: center;
    gap: 0.3rem;
    font-size: var(--fs-xs);
    font-weight: 600;
    border-radius: var(--r-sm);
    padding: 0.15rem 0.45rem;
    border: 1px solid transparent;
    white-space: nowrap;
  }
  .badge.error {
    background: var(--danger-soft);
    color: var(--danger-text);
  }
  .badge.warning {
    background: var(--warn-soft);
    color: var(--warn-text);
    border-color: var(--warn-border);
  }
  li.off .badge {
    opacity: 0.6;
  }
  .error {
    margin: 0;
    color: var(--danger-text);
    font-size: var(--fs-sm);
  }
</style>
