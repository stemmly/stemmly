<script lang="ts">
  /** Ansicht „Karte": Familienkarte und Orts-Bereinigung als Reiter. */
  import MapPanel from "./MapPanel.svelte";
  import PlacesPanel from "./PlacesPanel.svelte";
  import { i18n } from "../i18n.svelte";

  let tab = $state<"map" | "places">("map");
</script>

<div class="geo">
  <div class="tabs" role="tablist">
    <button role="tab" aria-selected={tab === "map"} class:active={tab === "map"} onclick={() => (tab = "map")}>{i18n.t.geoView.tabMap}</button>
    <button role="tab" aria-selected={tab === "places"} class:active={tab === "places"} onclick={() => (tab = "places")}>
      {i18n.t.geoView.tabPlaces}
    </button>
  </div>
  <div class="body">
    {#if tab === "map"}
      <MapPanel ongotoPlaces={() => (tab = "places")} />
    {:else}
      <PlacesPanel />
    {/if}
  </div>
</div>

<style>
  .geo {
    height: 100%;
    display: flex;
    flex-direction: column;
  }
  .tabs {
    padding: 1rem 1rem 0.75rem;
  }
  .body {
    flex: 1;
    min-height: 0;
  }
</style>
