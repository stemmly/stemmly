<script lang="ts">
  /** Umschalter Deutsch/Englisch (gespeichert, gilt sofort). */
  import { LOCALES, type Locale } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";
</script>

<label class="lang" title={i18n.t.language.label}>
  <span class="sr-only">{i18n.t.language.label}</span>
  <select value={i18n.locale} onchange={(e) => i18n.set(e.currentTarget.value as Locale)}>
    {#each LOCALES as l (l)}<option value={l}>{i18n.t.language[l]}</option>{/each}
  </select>
</label>

<style>
  .lang select {
    font-size: 0.85rem;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
