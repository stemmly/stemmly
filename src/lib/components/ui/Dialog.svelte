<script lang="ts">
  /**
   * Einheitlicher Dialog: Titelzeile mit Schließen-Knopf, scrollender Inhalt,
   * optionale Fußzeile für die Aktionen. Escape und ein Klick neben den
   * Dialog schließen ihn; der Tastaturfokus bleibt im Dialog und kehrt beim
   * Schließen an die auslösende Stelle zurück.
   */
  import { onMount, type Snippet } from "svelte";
  import X from "@lucide/svelte/icons/x";
  import { i18n } from "../../i18n.svelte";
  import { isTopDialog, popDialog, pushDialog } from "./dialog-stack";

  let {
    title,
    onclose,
    size = "md",
    subtitle,
    dismissable = true,
    children,
    footer,
    header,
  }: {
    title: string;
    onclose: () => void;
    /** Breite: sm 26rem, md 34rem, lg 48rem, xl 62rem. */
    size?: "sm" | "md" | "lg" | "xl";
    subtitle?: string;
    /** false: nur der Schließen-Knopf schließt (kein Escape, kein Klick daneben). */
    dismissable?: boolean;
    children: Snippet;
    /** Aktionen unten (Hauptaktion rechts, Klasse `primary`). */
    footer?: Snippet;
    /** Zusätzliche Elemente in der Titelzeile, links vom Schließen-Knopf. */
    header?: Snippet;
  } = $props();

  let panel: HTMLDivElement;
  const uid = $props.id();

  const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  onMount(() => {
    const id = pushDialog();
    const before = document.activeElement as HTMLElement | null;
    // erstes Eingabefeld im Inhalt, sonst der Dialog selbst
    const first = panel.querySelector<HTMLElement>(".dialog-body [autofocus], .dialog-body input, .dialog-body select, .dialog-body textarea");
    (first ?? panel).focus();

    const onKey = (e: KeyboardEvent) => {
      if (!isTopDialog(id)) return;
      if (e.key === "Escape" && dismissable) {
        e.stopPropagation();
        onclose();
      } else if (e.key === "Tab") {
        const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
        if (items.length === 0) return;
        const active = document.activeElement;
        const firstItem = items[0];
        const lastItem = items[items.length - 1];
        if (!panel.contains(active)) {
          e.preventDefault();
          firstItem.focus();
        } else if (e.shiftKey && (active === firstItem || active === panel)) {
          e.preventDefault();
          lastItem.focus();
        } else if (!e.shiftKey && active === lastItem) {
          e.preventDefault();
          firstItem.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      popDialog(id);
      before?.focus?.();
    };
  });
</script>

<!-- svelte-ignore a11y_click_events_have_key_events -->
<div
  class="dialog-backdrop"
  role="presentation"
  onmousedown={(e) => {
    if (dismissable && e.target === e.currentTarget) onclose();
  }}
>
  <div class="dialog {size}" role="dialog" aria-modal="true" aria-labelledby="{uid}-title" tabindex="-1" bind:this={panel}>
    <header class="dialog-head">
      <div class="titles">
        <h2 id="{uid}-title">{title}</h2>
        {#if subtitle}<p class="subtitle">{subtitle}</p>{/if}
      </div>
      {#if header}{@render header()}{/if}
      <button class="ghost icon close" onclick={onclose} title={i18n.t.common.close} aria-label={i18n.t.common.close}>
        <X size={18} />
      </button>
    </header>
    <div class="dialog-body">
      {@render children()}
    </div>
    {#if footer}
      <footer class="dialog-foot">
        {@render footer()}
      </footer>
    {/if}
  </div>
</div>

<style>
  .dialog-backdrop {
    position: fixed;
    inset: 0;
    background: var(--overlay);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.5rem;
    z-index: 200;
  }
  .dialog {
    background: var(--panel);
    color: var(--text);
    border: 1px solid var(--border);
    border-radius: var(--r-lg);
    box-shadow: var(--shadow-2);
    width: 100%;
    max-height: 100%;
    display: flex;
    flex-direction: column;
    outline: none;
  }
  .dialog.sm {
    max-width: 26rem;
  }
  .dialog.md {
    max-width: 34rem;
  }
  .dialog.lg {
    max-width: 48rem;
  }
  .dialog.xl {
    max-width: 62rem;
  }
  .dialog-head {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
    padding: 1rem 1rem 0.75rem 1.25rem;
  }
  .titles {
    flex: 1;
    min-width: 0;
  }
  h2 {
    margin: 0.15rem 0 0;
    font-size: 1.1rem;
  }
  .subtitle {
    margin: 0.2rem 0 0;
    color: var(--muted);
    font-size: var(--fs-sm);
  }
  .close {
    margin: -0.15rem 0 0;
    color: var(--muted);
  }
  .dialog-body {
    padding: 0.25rem 1.25rem 1.25rem;
    overflow-y: auto;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
  }
  .dialog-foot {
    display: flex;
    justify-content: flex-end;
    align-items: center;
    gap: 0.5rem;
    padding: 0.75rem 1.25rem;
    border-top: 1px solid var(--border);
    background: var(--panel-2);
    border-radius: 0 0 var(--r-lg) var(--r-lg);
  }
  /* Aktionen links (z. B. „Löschen“) vom Rest trennen: <span class="spacer"> */
  .dialog-foot :global(.spacer) {
    flex: 1;
  }
</style>
