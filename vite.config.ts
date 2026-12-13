import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { svelte } from '@sveltejs/vite-plugin-svelte'

const desktopModule = fileURLToPath(new URL('./src/lib/platform/desktop.ts', import.meta.url))
const desktopWebStub = fileURLToPath(new URL('./src/lib/platform/desktop.web.ts', import.meta.url))

/** Programmversion: die der Desktop-App (eine Quelle für „Über Stemmly“ und die Installationspakete). */
const appVersion: string = JSON.parse(
  readFileSync(fileURLToPath(new URL('./apps/desktop/src-tauri/tauri.conf.json', import.meta.url)), 'utf8'),
).version

/** Web-Build: ersetzt die Tauri-Schicht durch einen Stub (kein Tauri-Code im Bundle). */
function stubDesktopPlatform(): Plugin {
  return {
    name: 'stub-desktop-platform',
    enforce: 'pre',
    async resolveId(source, importer, options) {
      if (!source.endsWith('desktop')) return null
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
      return resolved?.id === desktopModule ? desktopWebStub : null
    },
  }
}

// https://vite.dev/config/
// `--mode desktop` baut das Frontend für die Tauri-Desktop-App
// (apps/desktop): eigenes Ausgabeverzeichnis, fester Dev-Port für Tauri.
export default defineConfig(({ mode }) => {
  const desktop = mode === 'desktop'
  return {
    plugins: desktop ? [svelte()] : [svelte(), stubDesktopPlatform()],
    define: { __APP_VERSION__: JSON.stringify(appVersion) },
    clearScreen: !desktop,
    build: desktop ? { outDir: 'dist-desktop', emptyOutDir: true } : undefined,
    server: desktop
      ? { port: 1420, strictPort: true }
      : {
          fs: {
            allow: ['..'],
          },
          // Leitet API-Aufrufe an das Node-Backend weiter (Cookies bleiben so
          // gleicher Origin, kein CORS nötig).
          proxy: {
            '/api': {
              target: 'http://localhost:3001',
              changeOrigin: true,
            },
          },
        },
  }
})
