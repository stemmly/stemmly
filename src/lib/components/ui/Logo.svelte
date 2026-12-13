<script lang="ts">
  /** Bildmarke von Stemmly: ein Spross mit drei Knoten (Stamm und Verzweigung). */
  let { size = 24 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" focusable="false">
  <rect width="64" height="64" rx="15" fill="#2f6f4f" />
  <g fill="none" stroke="#fff" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M32 53V27" />
    <path d="M32 43c0-9-5-13-12.500-14" />
    <path d="M32 37c0-8 5-12 12.500-13.500" />
  </g>
  <circle cx="32" cy="19.500" r="6.500" fill="#fff" />
  <circle cx="16.500" cy="26.500" r="5.500" fill="#fff" />
  <circle cx="47.500" cy="21" r="5.500" fill="#fff" />
</svg>
