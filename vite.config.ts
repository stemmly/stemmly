import { cpSync, createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import { configDefaults } from 'vitest/config'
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

/** Dateien der Beispiel-Familie, die die Online-Demo neben der Seite erwartet. */
const sampleDir = fileURLToPath(new URL('./testdata/', import.meta.url))
const SAMPLE_FILES = ['musterfamilie.ged', 'medien/musterfamilie']
const SAMPLE_TYPES: Record<string, string> = { '.ged': 'text/plain; charset=utf-8', '.png': 'image/png', '.jpg': 'image/jpeg' }

/**
 * Online-Demo (`--mode demo`): legt die erfundene Beispiel-Familie samt Fotos
 * neben die Seite (Build) bzw. liefert sie im Dev-Server aus, und nimmt die
 * Seite aus den Suchmaschinen (sie hat keinen eigenen Inhalt).
 */
function demoSample(): Plugin {
  let outDir = ''
  return {
    name: 'demo-sample',
    configResolved(config) {
      outDir = config.build.outDir
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = normalize(decodeURIComponent((req.url ?? '').split('?')[0])).replace(/^[/\\]+/, '')
        const wanted = SAMPLE_FILES.some((f) => path === f || path.startsWith(f + sep))
        const file = join(sampleDir, path)
        if (!wanted || !existsSync(file) || !statSync(file).isFile()) return next()
        res.setHeader('Content-Type', SAMPLE_TYPES[extname(file)] ?? 'application/octet-stream')
        createReadStream(file).pipe(res)
      })
    },
    transformIndexHtml(html) {
      return html
        .replace('<title>Stemmly</title>', '<title>Stemmly – Online-Demo</title>\n    <meta name="robots" content="noindex" />')
    },
    closeBundle() {
      for (const f of SAMPLE_FILES) cpSync(join(sampleDir, f), join(outDir, f), { recursive: true })
    },
  }
}

// https://vite.dev/config/
// `--mode desktop` baut das Frontend für die Tauri-Desktop-App
// (apps/desktop): eigenes Ausgabeverzeichnis, fester Dev-Port für Tauri.
// `--mode demo` baut die Online-Demo der Homepage: ohne Server, mit der
// Beispiel-Familie, unter beliebigem Pfad lauffähig (relative Adressen).
export default defineConfig(({ mode }) => {
  const desktop = mode === 'desktop'
  const demo = mode === 'demo'
  return {
    base: demo ? './' : undefined,
    plugins: desktop ? [svelte()] : demo ? [svelte(), stubDesktopPlatform(), demoSample()] : [svelte(), stubDesktopPlatform()],
    define: { __APP_VERSION__: JSON.stringify(appVersion) },
    clearScreen: !desktop,
    // Der Flatpak-Bauordner (packaging/flatpak) enthält einen Link auf /run:
    // ohne die Ausnahme sucht Vitest dort endlos nach Tests
    test: { exclude: [...configDefaults.exclude, '.flatpak-build/**'] },
    build: desktop ? { outDir: 'dist-desktop', emptyOutDir: true } : demo ? { outDir: 'dist-demo', emptyOutDir: true } : undefined,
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
