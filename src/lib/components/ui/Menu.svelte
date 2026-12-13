<script lang="ts" module>
  import type { Component } from "svelte";

  export interface MenuItem {
    label: string;
    icon?: Component<{ size?: number | string }>;
    onselect?: () => void;
    disabled?: boolean;
    danger?: boolean;
    /** Trennlinie vor diesem Eintrag. */
    separator?: boolean;
    /** Rechts angezeigter Hinweis, z. B. ein Tastaturkürzel. */
    hint?: string;
    /** Markiert die aktuelle Auswahl (Häkchen). */
    checked?: boolean;
  }
</script>

<script lang="ts">
  /**
   * Aufklappmenü an einem Knopf. Bedienung mit Maus oder Tastatur
   * (Pfeiltasten, Eingabe, Escape); schließt bei Klick daneben.
   */
  import type { Snippet } from "svelte";
  import Check from "@lucide/svelte/icons/check";

  let {
    items,
    label,
    trigger,
    align = "end",
    placement = "bottom",
    triggerClass = "ghost icon",
  }: {
    items: MenuItem[];
    /** Beschriftung des Knopfs für Tooltip und Screenreader. */
    label: string;
    /** Inhalt des Knopfs (Icon und/oder Text). */
    trigger: Snippet;
    align?: "start" | "end";
    placement?: "bottom" | "top";
    triggerClass?: string;
  } = $props();

  let open = $state(false);
  let root: HTMLDivElement;
  let list = $state<HTMLDivElement>();

  const focusItem = (dir: 1 | -1 | 0) => {
    const els = [...(list?.querySelectorAll<HTMLButtonElement>("button:not(:disabled)") ?? [])];
    if (els.length === 0) return;
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    const next = dir === 0 ? 0 : (i + dir + els.length) % els.length;
    els[next].focus();
  };

  function toggle() {
    open = !open;
    if (open) queueMicrotask(() => focusItem(0));
  }

  function close(refocus = true) {
    open = false;
    if (refocus) root.querySelector<HTMLButtonElement>("button")?.focus();
  }

  function onKeydown(e: KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      focusItem(1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      focusItem(-1);
    } else if (e.key === "Tab") {
      close(false);
    }
  }
</script>

<svelte:window
  onmousedown={(e) => {
    if (open && !root.contains(e.target as Node)) close(false);
  }}
/>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="menu" bind:this={root} onkeydown={onKeydown}>
  <button class={triggerClass} onclick={toggle} title={label} aria-label={label} aria-haspopup="menu" aria-expanded={open}>
    {@render trigger()}
  </button>
  {#if open}
    <div class="list {align} {placement}" role="menu" bind:this={list}>
      {#each items as item (item.label)}
        {#if item.separator}<hr />{/if}
        <button
          role="menuitem"
          class:danger={item.danger}
          disabled={item.disabled}
          onclick={() => {
            close();
            item.onselect?.();
          }}
        >
          <span class="ico">
            {#if item.checked}<Check size={16} />{:else if item.icon}<item.icon size={16} />{/if}
          </span>
          <span class="text">{item.label}</span>
          {#if item.hint}<kbd>{item.hint}</kbd>{/if}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .menu {
    position: relative;
    display: inline-flex;
  }
  .list {
    position: absolute;
    z-index: 150;
    min-width: 14rem;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-2);
    padding: 0.3rem;
    display: flex;
    flex-direction: column;
  }
  .list.bottom {
    top: calc(100% + 0.3rem);
  }
  .list.top {
    bottom: calc(100% + 0.3rem);
  }
  .list.end {
    right: 0;
  }
  .list.start {
    left: 0;
  }
  .list button {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    border: none;
    background: none;
    text-align: left;
    padding: 0.42rem 0.6rem;
    border-radius: var(--r-md);
    white-space: nowrap;
  }
  .list button:hover:not(:disabled),
  .list button:focus-visible {
    background: var(--hover);
    box-shadow: none;
  }
  .list button.danger {
    color: var(--danger-text);
  }
  .ico {
    width: 1rem;
    display: inline-flex;
    color: var(--muted);
  }
  .text {
    flex: 1;
  }
  hr {
    border: none;
    border-top: 1px solid var(--border);
    margin: 0.3rem 0.2rem;
  }
</style>
