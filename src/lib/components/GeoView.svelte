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
    display: flex;
    gap: 0.25rem;
    padding: 0.5rem 1rem 0;
    border-bottom: 1px solid var(--border);
  }
  .tabs button {
    border-bottom-left-radius: 0;
    border-bottom-right-radius: 0;
    border-bottom: none;
  }
  .tabs button.active {
    background: var(--accent);
    border-color: var(--accent);
    color: #fff;
  }
  .body {
    flex: 1;
    min-height: 0;
  }
</style>
