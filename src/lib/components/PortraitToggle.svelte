<script lang="ts">
  /** Schalter „Fotos“: Porträts in Stammbaum, Ahnentafel und Personenliste (gemerkt je Gerät). */
  import { prefs } from "../prefs.svelte";
  import { i18n } from "../i18n.svelte";
  import ImageIcon from "@lucide/svelte/icons/image";

  const on = $derived(prefs.value.chartPortraits);
</script>

<button
  class="portrait-toggle"
  class:on
  aria-pressed={on}
  title={i18n.t.charts.portraitsTitle}
  data-action="portraits"
  onclick={() => prefs.set("chartPortraits", !on)}
>
  <ImageIcon size={15} />{i18n.t.charts.portraits}
</button>

<style>
  .portrait-toggle.on {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent-text);
  }
</style>
