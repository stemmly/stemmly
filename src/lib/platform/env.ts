/**
 * Zielplattform des Builds. `vite --mode desktop` (Tauri) setzt MODE auf
 * "desktop", `vite --mode demo` (Online-Demo der Homepage) auf "demo"; Vite
 * ersetzt die Ausdrücke beim Build durch Konstanten, sodass die jeweils
 * anderen Zweige wegoptimiert werden.
 */
export const IS_DESKTOP: boolean = import.meta.env.MODE === "desktop";

/**
 * Online-Demo: die Web-App ohne Server und ohne Anmeldung, mit der erfundenen
 * Beispiel-Familie. Alles läuft im Browser; nichts wird übertragen.
 */
export const IS_DEMO: boolean = import.meta.env.MODE === "demo";
