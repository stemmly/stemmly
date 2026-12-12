/**
 * Zielplattform des Builds. `vite --mode desktop` (Tauri) setzt MODE auf
 * "desktop"; Vite ersetzt den Ausdruck beim Build durch eine Konstante, sodass
 * der jeweils andere Zweig wegoptimiert wird.
 */
export const IS_DESKTOP: boolean = import.meta.env.MODE === "desktop";
