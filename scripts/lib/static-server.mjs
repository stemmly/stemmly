// Kleiner Server für fertig gebaute Seiten (Online-Demo, Homepage) in den
// Smoke-Tests: liefert Dateien eines Ordners unter einem Pfad-Präfix aus,
// `index.html` für Ordner, `404.html` (falls vorhanden) für Unbekanntes.
import { createServer } from "node:http";
import { existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, resolve, sep } from "node:path";

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".ged": "text/plain; charset=utf-8",
  ".woff2": "font/woff2",
};

/**
 * Startet den Server. `mounts`: [{ prefix: "/demo/", dir }] — der längste
 * passende Präfix gewinnt. Liefert { url, requests, close }.
 */
export async function serveStatic(mounts, { port = 0 } = {}) {
  const sorted = [...mounts].map((m) => ({ prefix: m.prefix, dir: resolve(m.dir) })).sort((a, b) => b.prefix.length - a.prefix.length);
  const requests = [];
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    requests.push(path);
    const mount = sorted.find((m) => path.startsWith(m.prefix));
    const send = (status, file) => {
      res.writeHead(status, { "Content-Type": TYPES[extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
      res.end(readFileSync(file));
    };
    if (mount) {
      let file = normalize(join(mount.dir, path.slice(mount.prefix.length)));
      if (file !== mount.dir && !file.startsWith(mount.dir + sep)) return res.writeHead(403).end();
      if (existsSync(file) && statSync(file).isDirectory()) {
        // wie GitHub Pages: Ordner ohne Schrägstrich leiten weiter
        if (!path.endsWith("/")) return res.writeHead(301, { Location: `${path}/` }).end();
        file = join(file, "index.html");
      }
      if (existsSync(file) && statSync(file).isFile()) return send(200, file);
    }
    const root = sorted.find((m) => m.prefix === "/");
    const notFound = root && join(root.dir, "404.html");
    if (notFound && existsSync(notFound)) return send(404, notFound);
    res.writeHead(404, { "Content-Type": "text/plain" }).end("404");
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    requests,
    close: () => new Promise((r) => server.close(r)),
  };
}
