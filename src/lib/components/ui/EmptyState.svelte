<script lang="ts">
  /**
   * Leerer Zustand einer Ansicht oder Liste: sagt, was hier erscheinen wird,
   * und bietet den nächsten Schritt an.
   */
  import type { Component, Snippet } from "svelte";

  let {
    icon: Icon,
    title,
    text,
    children,
    compact = false,
    positive = false,
  }: {
    icon?: Component<{ size?: number | string; strokeWidth?: number | string }>;
    title: string;
    text?: string;
    /** Aktion(en), z. B. ein Knopf der Klasse `primary`. */
    children?: Snippet;
    /** Kleinere Fassung für Listen und Seitenleisten. */
    compact?: boolean;
    /** „Leer“ ist hier die gute Nachricht (z. B. keine Unstimmigkeiten): Symbol in Akzentfarbe. */
    positive?: boolean;
  } = $props();
</script>

<div class="empty" class:compact class:positive>
  {#if Icon}<span class="icon"><Icon size={compact ? 24 : 36} strokeWidth={1.5} /></span>{/if}
  <p class="title">{title}</p>
  {#if text}<p class="text">{text}</p>{/if}
  {#if children}<div class="actions">{@render children()}</div>{/if}
</div>

<style>
  .empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 0.4rem;
    padding: 3rem 1.5rem;
    max-width: 42rem;
    margin: 0 auto;
  }
  .empty.compact {
    padding: 1.25rem 1rem;
  }
  .icon {
    color: var(--faint);
    margin-bottom: 0.3rem;
  }
  .positive .icon {
    color: var(--accent-text);
  }
  .title {
    margin: 0;
    font-weight: 600;
    font-size: var(--fs-lg);
  }
  .compact .title {
    font-size: var(--fs-md);
  }
  .text {
    margin: 0;
    max-width: 30rem;
    color: var(--muted);
    font-size: var(--fs-md);
  }
  .compact .text {
    font-size: var(--fs-sm);
  }
  .actions {
    display: flex;
    gap: 0.5rem;
    flex-wrap: wrap;
    justify-content: center;
    margin-top: 0.75rem;
  }
</style>
