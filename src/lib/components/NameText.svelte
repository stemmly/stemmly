<script lang="ts">
  /**
   * Personenname mit unterstrichenem Rufname (`_RUFNAME`, abschaltbar in den
   * Anzeige-Einstellungen), z. B. „Johann <u>Georg</u> Brenner“.
   */
  import { givenWithCallName, type PersonName } from "@stemmly/gedcom-core";
  import { prefs } from "../prefs.svelte";
  import { i18n } from "../i18n.svelte";

  let { name }: { name: PersonName } = $props();

  const words = $derived(prefs.value.highlightCallName && name.callName ? givenWithCallName(name) : null);
</script>

{#if words}{#if name.prefix}{name.prefix}{" "}{/if}{#each words as w, i (i)}{#if w.call}<u class="call" title={i18n.t.nameText.callName}>{w.text}</u>{:else}{w.text}{/if}{/each}{#if name.surnamePrefix || name.surname}{" "}{[name.surnamePrefix, name.surname].filter(Boolean).join(" ")}{/if}{#if name.suffix}{" "}{name.suffix}{/if}{:else}{name.full}{/if}

<style>
  .call {
    text-decoration-thickness: 1.5px;
    text-underline-offset: 2px;
  }
</style>
