<script lang="ts">
  /** Umschalter Deutsch/Englisch (gespeichert, gilt sofort). */
  import { LOCALES, type Locale } from "@stemmly/gedcom-core";
  import { i18n } from "../i18n.svelte";
</script>

<select
  class="lang"
  value={i18n.locale}
  aria-label={i18n.t.language.label}
  title={i18n.t.language.label}
  onchange={(e) => i18n.set(e.currentTarget.value as Locale)}
>
  {#each LOCALES as l (l)}<option value={l}>{i18n.t.language[l]}</option>{/each}
</select>
