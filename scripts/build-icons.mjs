// Erzeugt die App-Icons der Desktop-App aus der Bildmarke (public/favicon.svg):
// rendert ein PNG mit 1024 px und lässt `tauri icon` daraus alle Größen bauen.
//
//   CHROMIUM_PATH=… npm run icons:build
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = fileURLToPath(new URL("..", import.meta.url));
const svg = readFileSync(join(root, "public/favicon.svg"), "utf8");
const dir = mkdtempSync(join(tmpdir(), "stemmly-icon-"));
const png = join(dir, "stemmly.png");

const browser = await chromium.launch({ args: ["--no-sandbox"], executablePath: process.env.CHROMIUM_PATH || undefined });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
// etwas Rand um die Marke: Betriebssysteme erwarten Luft um das Symbol
await page.setContent(
  `<body style="margin:0;background:transparent"><div style="width:1024px;height:1024px;display:flex;align-items:center;justify-content:center"><div style="width:880px;height:880px">${svg}</div></div></body>`,
);
await page.screenshot({ path: png, omitBackground: true });
await browser.close();

const icons = join(root, "apps/desktop/src-tauri/icons");
execFileSync("npm", ["run", "tauri", "-w", "@stemmly/desktop", "--", "icon", png], { cwd: root, stdio: "inherit" });
// nur Desktop: Symbole für Android und iOS werden nicht gebraucht
for (const extra of ["android", "ios"]) rmSync(join(icons, extra), { recursive: true, force: true });
rmSync(dir, { recursive: true, force: true });
console.log(`Icons erzeugt in ${icons}`);
