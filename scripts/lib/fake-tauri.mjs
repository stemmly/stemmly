// Nachbildung der Tauri-IPC für Browser-Tests des Desktop-Frontends
// (siehe smoke-desktop-ui.mjs, smoke-features.mjs).

/** Läuft im Browser vor dem App-Code: Fake-Tauri + Fake-Dateisystem. */
export function installFakeTauri({ gedPath, gedText, gedBytes = null, startupPath = null, update = null }) {
  let startup = startupPath;
  // gedBytes (Zahlen-Array): Datei mit Rohbytes, z. B. ANSEL oder ANSI
  const fs = new Map([[gedPath, gedBytes ? Uint8Array.from(gedBytes) : gedText]]);
  const stamps = new Map([[gedPath, 1]]);
  let stampCounter = 1;
  const calls = [];
  const callbacks = new Map();
  const listeners = new Map();
  const stampOf = (p) => (fs.has(p) ? `s${stamps.get(p)}` : null);
  const write = (p, text) => {
    fs.set(p, text);
    stamps.set(p, ++stampCounter);
  };
  // wie der Rust-Teil: `code`/`detail` benennen die Meldung sprachunabhängig
  const err = (kind, message, code, detail) => Promise.reject({ kind, message, code, detail });

  // Sicherungsarchiv wie `archive.rs` (ohne Ausdünnen): Kopien unter
  // `<ordner>/Stemmly-Backups/<name>.ged__JJJJ-MM-TT_HHMM[-N][__keep].ged`
  const archiveDir = (p) => p.replace(/[^/]*$/, "") + "Stemmly-Backups/";
  const archivePrefix = (p) => `${archiveDir(p)}${p.split("/").pop()}__`;
  const backups = (p) => {
    const prefix = archivePrefix(p);
    return [...fs.keys()]
      .filter((k) => k.startsWith(prefix))
      .map((k) => {
        const m = /^(\d{4}-\d{2}-\d{2})_(\d{4})(?:-(\d+))?(__keep)?\.ged$/.exec(k.slice(prefix.length));
        const v = fs.get(k);
        return m && { name: k.slice(archiveDir(p).length), date: m[1], time: m[2], seq: Number(m[3] ?? 1), keep: !!m[4], size: typeof v === "string" ? new TextEncoder().encode(v).length : v.length };
      })
      .filter(Boolean)
      .sort((a, b) => (`${b.date}${b.time}${String(b.seq).padStart(3, "0")}` > `${a.date}${a.time}${String(a.seq).padStart(3, "0")}` ? 1 : -1));
  };
  const createBackup = (p, content, now, keep) => {
    let seq = 1;
    const name = (s, k) => `${archivePrefix(p)}${now}${s === 1 ? "" : `-${s}`}${k ? "__keep" : ""}.ged`;
    while (fs.has(name(seq, false)) || fs.has(name(seq, true))) seq++;
    fs.set(name(seq, keep), content);
    return name(seq, keep).slice(archiveDir(p).length);
  };
  const written = new Map(); // Pfad → zuletzt von der App geschriebener Inhalt

  window.__fake = {
    fs,
    calls,
    dialogQueue: [], // Antworten für plugin:dialog|open/save
    opened: [], // im Browser des Systems geöffnete Adressen
    revealed: [], // im Dateimanager gezeigte Dateien
    // Updates: { mode: "self" | "manual", version (null = aktuell), checkFails,
    // downloadFails, installFails, hold (Download hält bei 40 % an) }; null = Installation ohne Updates
    update,
    installed: 0, // eingespielte Updates
    restarted: 0, // Neustarts der App
    externalChange(p) {
      write(p, fs.get(p) + "");
    },
    emit(event, payload) {
      for (const id of listeners.get(event) ?? []) callbacks.get(id)?.({ event, id, payload });
    },
  };

  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    convertFileSrc: (p, protocol) => `${location.origin}/__${protocol}/${encodeURIComponent(p)}`,
    transformCallback(cb, once) {
      const id = Math.floor(Math.random() * 2 ** 31);
      callbacks.set(id, (d) => {
        if (once) callbacks.delete(id);
        cb?.(d);
      });
      return id;
    },
    unregisterCallback: (id) => callbacks.delete(id),
    async invoke(cmd, args = {}, options = {}) {
      calls.push({ cmd, args, options });
      switch (cmd) {
        case "plugin:event|listen":
          if (!listeners.has(args.event)) listeners.set(args.event, []);
          listeners.get(args.event).push(args.handler);
          return args.handler;
        case "plugin:event|unlisten":
          return null;
        case "plugin:dialog|open":
        case "plugin:dialog|save":
          return window.__fake.dialogQueue.shift() ?? null;
        case "plugin:dialog|message":
          // ask() mit eigenen Buttons: Rückgabe = Beschriftung des gewählten Buttons
          if (args.buttons?.OkCancelCustom) return args.buttons.OkCancelCustom[0];
          if (args.buttons?.OkCustom) return args.buttons.OkCustom;
          return "Ok";
        case "plugin:window|set_title":
        case "plugin:window|destroy":
          return null;
        case "startup_file": {
          const p = startup;
          startup = null;
          return p;
        }
        case "open_gedcom": {
          if (!fs.has(args.path)) return err("io", "Datei konnte nicht gelesen werden: Datei nicht gefunden", "readFailed", "notFound");
          let text = fs.get(args.path);
          if (text instanceof Uint8Array) {
            try {
              text = new TextDecoder("utf-8", { fatal: true }).decode(text);
            } catch {
              return err("encoding", "Die Datei ist nicht UTF-8-kodiert.", "notUtf8");
            }
          }
          return { path: args.path, name: args.path.split("/").pop(), text, stamp: stampOf(args.path) };
        }
        // --- KI mit eigenem Schlüssel: je Anbieter nur „hinterlegt ja/nein“ (beim eigenen Dienst mit Adresse) ---
        case "ai_key_status": {
          const k = (window.__fake.aiKeys ??= {})[args.provider];
          return { stored: !!k, url: k?.url ?? null };
        }
        case "ai_key_set": {
          const key = (args.key ?? "").trim();
          const ok = { anthropic: /^sk-ant-\S{12,}$/, openai: /^sk-\S{17,}$/, google: /^\S{20,}$/, mistral: /^\S{20,}$/, custom: /^\S*$/ }[args.provider];
          if (!ok?.test(key) || (args.provider !== "custom" && !key)) return err("invalid", "Das sieht nicht wie ein API-Schlüssel dieses Anbieters aus.", "aiKeyInvalid");
          let url;
          if (args.provider === "custom") {
            url = (args.url ?? "").trim().replace(/\/+$/, "");
            if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)[:/])/.test(url)) return err("invalid", "Ungültige Adresse", "aiUrlInvalid");
            // wie der Systemdialog im Rust-Teil: Frage festhalten, Antwort aus __fake.aiConfirm (Vorgabe: ja)
            (window.__fake.aiConfirms ??= []).push(`${args.confirm}\n\n${url}`);
            if (window.__fake.aiConfirm === false) return err("cancelled", "Die Adresse wurde nicht bestätigt.", "aiUrlDeclined");
          }
          (window.__fake.aiKeys ??= {})[args.provider] = { key, url };
          return null;
        }
        case "ai_key_delete":
          delete (window.__fake.aiKeys ??= {})[args.provider];
          return null;
        case "ai_fetch": {
          const provider = options.headers?.["x-provider"] ?? "anthropic";
          const stored = (window.__fake.aiKeys ??= {})[provider];
          if (!stored) return err("invalid", "Es ist kein API-Schlüssel hinterlegt.", "aiKeyMissing");
          const url = decodeURIComponent(options.headers?.["x-url"] ?? "");
          const base = { anthropic: "https://api.anthropic.com/v1/", openai: "https://api.openai.com/v1/", google: "https://generativelanguage.googleapis.com/v1beta/openai/", mistral: "https://api.mistral.ai/v1/" }[provider] ?? `${stored.url}/`;
          if (!url.startsWith(base)) return err("invalid", "Diese Adresse gehört nicht zum gewählten KI-Anbieter.", "aiUrlBlocked");
          const json = (o, status = 200) => ({ status, headers: [["content-type", "application/json"]], body: JSON.stringify(o) });
          const reply = window.__fake.aiReply ?? "Keine Vorschläge.\n\n```json\n{\"stemmly\": 1, \"proposals\": []}\n```";
          if (provider !== "anthropic") {
            if (window.__fake.aiStatus) return json({ error: { message: "Incorrect API key provided" } }, window.__fake.aiStatus);
            if (url.endsWith("/models")) return json({ object: "list", data: [{ id: "llama3.3" }, { id: "qwen3" }] });
            const req = JSON.parse(new TextDecoder().decode(args));
            return json({
              id: "chatcmpl-fake", object: "chat.completion", model: req.model,
              choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: reply } }],
              usage: { prompt_tokens: 2000, completion_tokens: 800, total_tokens: 2800 },
            });
          }
          if (url.includes("/v1/messages/count_tokens")) return json({ input_tokens: 2345 });
          if (/\/v1\/models(\?|$)/.test(url)) return json({ data: [{ id: "claude-opus-5-5", type: "model", display_name: "Claude Opus 5.5", created_at: "2026-01-01T00:00:00Z" }], has_more: false, first_id: "claude-opus-5-5", last_id: "claude-opus-5-5" });
          return json({
            id: "msg_fake", type: "message", role: "assistant", model: "claude-opus-5-5",
            content: [{ type: "text", text: reply }], stop_reason: "end_turn", stop_sequence: null,
            usage: { input_tokens: 2345, output_tokens: 1200 },
          });
        }
        case "mcp_install_bridge":
          window.__fake.mcpBridge = args.script;
          return "/fake/appdata/app.stemmly.Stemmly/mcp-bridge.js";
        // --- Zugang für KI-Programme (MCP): Antworten der App landen in __fake.mcpResponses ---
        case "mcp_start":
          window.__fake.mcpToken = args.token;
          return 4711;
        case "mcp_stop":
          window.__fake.mcpToken = null;
          return null;
        case "mcp_respond":
          (window.__fake.mcpResponses ??= {})[args.id] = args.body;
          return null;
        case "read_media": {
          // wie der Rust-Befehl: Bytes aus dem Medienordner (hier über die Testroute)
          const res = await fetch(`${location.origin}/__gedmedia/${encodeURIComponent(args.rel)}`, { headers: { "x-fake-ipc": "1" } });
          if (!res.ok) return err("io", "Datei nicht gefunden", "readFailed", "notFound");
          return res.arrayBuffer();
        }
        case "read_gedcom_raw": {
          if (!fs.has(args.path)) return err("io", "Datei konnte nicht gelesen werden: Datei nicht gefunden", "readFailed", "notFound");
          const v = fs.get(args.path);
          const bytes = v instanceof Uint8Array ? v : new TextEncoder().encode(v);
          return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        }
        case "save_gedcom": {
          const cur = stampOf(args.path);
          if (args.expectedStamp && cur && cur !== args.expectedStamp)
            return err("conflict", "Die Datei wurde außerhalb der App geändert.", "changedOutside");
          const a = args.archive;
          let backup;
          if (cur) {
            if (window.__fake.backupFails && a.mode !== "skip") return err("backup", "Sicherungskopie fehlgeschlagen", "backupFailed", "permissionDenied");
            const disk = fs.get(args.path);
            const newest = backups(args.path)[0];
            const last = written.get(args.path);
            const need =
              a.mode === "skip" ? false
              : !args.expectedStamp ? true
              : a.mode === "off" ? false
              : a.force || a.keep || !newest || newest.date !== a.now.slice(0, 10) || (last !== undefined && last !== disk);
            const same = newest && fs.get(archiveDir(args.path) + newest.name) === disk && (newest.keep || !a.keep);
            if (need && !same) backup = createBackup(args.path, disk, a.now, a.keep);
          }
          write(args.path, args.text);
          written.set(args.path, args.text);
          return { stamp: stampOf(args.path), backup };
        }
        case "list_backups":
          return backups(args.path);
        case "read_backup": {
          const v = fs.get(archiveDir(args.path) + args.name);
          if (v === undefined) return err("invalid", "Unbekannte Sicherung", "backupUnknown");
          const bytes = typeof v === "string" ? new TextEncoder().encode(v) : v;
          return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        }
        case "restore_backup": {
          const v = fs.get(archiveDir(args.path) + args.name);
          if (v === undefined) return err("invalid", "Unbekannte Sicherung", "backupUnknown");
          if (fs.has(args.path)) createBackup(args.path, fs.get(args.path), args.now, true);
          write(args.path, v);
          written.set(args.path, v);
          return stampOf(args.path);
        }
        case "delete_backups": {
          const list = backups(args.path);
          for (const b of list) fs.delete(archiveDir(args.path) + b.name);
          return list.length;
        }
        case "backup_dir":
          return archiveDir(args.path).replace(/\/$/, "");
        case "read_settings":
          return fs.get(args.gedPath + ".stemmly.json") ?? fs.get(args.gedPath + ".stammbaum.json") ?? null;
        case "write_settings":
          fs.set(args.gedPath + ".stemmly.json", args.text);
          return null;
        case "file_stamp":
          return stampOf(args.path);
        case "download_media": {
          const name = new URL(args.url).pathname.split("/").pop().replace(/[^\w.\-]/g, "_");
          return `medien/${name}`;
        }
        case "import_media": {
          const dir = args.gedPath.replace(/[^/]*$/, "");
          const rel = args.target ?? `medien/${args.source.split("/").pop()}`;
          if (args.target && fs.has(dir + rel)) return err("invalid", "Dort liegt schon eine Datei", "mediaTargetExists", rel);
          if (fs.has(args.source)) fs.set(dir + rel, fs.get(args.source));
          return rel;
        }
        // --- „Medien sortieren…“ wie `media_move.rs` (Abbruch per __fake.moveFails = "copy" | "finish") ---
        case "media_folder_info": {
          const dir = args.gedPath.replace(/[^/]*$/, "");
          const trees = [...fs.keys()].filter((k) => k.startsWith(dir) && !k.slice(dir.length).includes("/") && /\.ged$/i.test(k) && k !== args.gedPath).map((k) => k.slice(dir.length));
          return { log: fs.get(`${dir}medien/umbenennungen.csv`) ?? null, trees, base: dir.length };
        }
        case "media_copy": {
          const dir = args.gedPath.replace(/[^/]*$/, "");
          if (window.__fake.moveFails === "copy") return err("io", "Datenträger voll", "mediaMoveFailed", "Datenträger voll");
          for (const m of args.moves) {
            if (!fs.has(dir + m.from)) return err("io", "fehlt", "mediaMissing", m.from);
            if (fs.has(dir + m.to)) return err("invalid", "belegt", "mediaTargetExists", m.to);
          }
          for (const m of args.moves) fs.set(dir + m.to, fs.get(dir + m.from));
          return null;
        }
        case "media_discard": {
          const dir = args.gedPath.replace(/[^/]*$/, "");
          for (const m of args.moves) if (fs.has(dir + m.from)) fs.delete(dir + m.to);
          return null;
        }
        case "media_finish": {
          const dir = args.gedPath.replace(/[^/]*$/, "");
          if (window.__fake.moveFails === "finish") return err("io", "gesperrt", "mediaMoveFailed", "gesperrt");
          const log = `${dir}medien/umbenennungen.csv`;
          let text = fs.get(log) ?? "zeitpunkt;aktion;alt;neu\r\n";
          for (const m of args.moves) {
            text += `${args.time};${args.undo ? "zurueck" : "sortiert"};${m.from};${m.to}\r\n`;
            fs.delete(dir + m.from);
          }
          fs.set(log, text);
          return { left: [] };
        }
        case "open_media":
          (window.__fake.openedMedia ??= []).push(args.rel);
          return null;
        case "scan_media": {
          // wie der Rust-Teil: relative Pfade im Ordner der Datei, absolute außerhalb
          const gedDir = args.gedPath.replace(/[^/]*$/, "");
          const status = args.refs.map((r) => {
            const clean = r.trim().replace(/\\/g, "/");
            if (clean.startsWith("/") || /^[A-Za-z]:\//.test(clean)) return fs.has(clean) ? "outside" : "missing";
            return fs.has(gedDir + clean.replace(/^\.\//, "")) ? "ok" : "missing";
          });
          const files = [...fs.keys()]
            .filter((k) => k.startsWith(`${gedDir}medien/`) && /\.(jpe?g|png|gif|webp|bmp|tiff?|pdf)$/i.test(k))
            .map((k) => k.slice(gedDir.length))
            .sort();
          return { status, files };
        }
        case "find_media_files": {
          const out = {};
          const wanted = new Set(args.names.map((n) => n.toLowerCase()));
          for (const k of [...fs.keys()].sort()) {
            const name = k.split("/").pop().toLowerCase();
            if (k.startsWith(args.dir.replace(/\/?$/, "/")) && wanted.has(name) && !(name in out)) out[name] = k;
          }
          return out;
        }
        case "write_binary_file":
          fs.set(decodeURIComponent(options.headers["x-path"]), args);
          return null;
        case "write_text_file":
          fs.set(args.path, args.text);
          return null;
        case "read_package": {
          if (!/\.(stemmly|gdz)$/i.test(args.path)) return err("invalid", "Dateityp wird nicht unterstützt.", "unsupportedFileType", args.path.split(".").pop());
          if (!fs.has(args.path)) return err("io", "Datei konnte nicht gelesen werden: Datei nicht gefunden", "readFailed", "notFound");
          const bytes = fs.get(args.path);
          return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        }
        case "import_media_bytes": {
          // wie der Rust-Teil: nur der Dateiname zählt, bereinigt und eindeutig im Ordner medien/
          const gedDir = decodeURIComponent(options.headers["x-ged-path"]).replace(/[^/]*$/, "");
          const base = decodeURIComponent(options.headers["x-name"]).split(/[\\/]/).pop().replace(/[^A-Za-z0-9_.-]/g, "_").replace(/^\.+/, "");
          if (!/\.(jpe?g|png|gif|webp|bmp|tiff?|pdf)$/i.test(base)) return err("invalid", "Dateityp wird nicht unterstützt.", "unsupportedFileType", base.split(".").pop());
          let name = base;
          for (let i = 1; fs.has(`${gedDir}medien/${name}`); i++) name = base.replace(/(\.[^.]*)$/, `-${i}$1`);
          fs.set(`${gedDir}medien/${name}`, new Uint8Array(args));
          return `medien/${name}`;
        }
        case "plugin:opener|reveal_item_in_dir":
          window.__fake.revealed.push(args.paths ?? args.path);
          return null;
        case "install_sample":
          // die Beispiel-Familie ist die Datei des Fake-Dateisystems
          return gedPath;
        case "plugin:opener|open_url":
          window.__fake.opened.push(args.url);
          return null;
        case "open_custom_url": {
          // wie der Rust-Teil: nur HTTPS; ein neuer Rechner wird einmal bestätigt (Frage in __fake.hostConfirms)
          const u = new URL(args.url);
          if (u.protocol !== "https:") return err("invalid", "Nur HTTPS-Adressen lassen sich öffnen.", "urlInvalid");
          const hosts = (window.__fake.allowedHosts ??= []);
          if (!hosts.includes(u.host)) {
            (window.__fake.hostConfirms ??= []).push(`${args.confirm}\n\n${u.host}`);
            hosts.push(u.host);
          }
          window.__fake.opened.push(args.url);
          return null;
        }
        case "update_mode":
          return window.__fake.update?.mode ?? "none";
        case "plugin:updater|check": {
          const u = window.__fake.update;
          if (!u || u.checkFails) return Promise.reject("error sending request");
          if (!u.version) return null;
          return { rid: 7, currentVersion: "0.1.0", version: u.version, date: null, body: null, rawJson: {} };
        }
        case "plugin:updater|download": {
          const u = window.__fake.update;
          // wie der Rust-Teil: Ereignisse über den Kanal, in fester Reihenfolge
          const send = (index, message) => callbacks.get(args.onEvent.id)?.({ index, message });
          send(0, { event: "Started", data: { contentLength: 1000 } });
          send(1, { event: "Progress", data: { chunkLength: 400 } });
          while (u.hold) await new Promise((r) => setTimeout(r, 20));
          if (u.downloadFails) return Promise.reject("signature verification failed");
          send(2, { event: "Progress", data: { chunkLength: 600 } });
          send(3, { event: "Finished" });
          return 8;
        }
        case "plugin:updater|install":
          if (window.__fake.update.installFails) return Promise.reject("permission denied");
          window.__fake.installed++;
          return null;
        case "plugin:process|restart":
          window.__fake.restarted++;
          return null;
        case "plugin:resources|close":
          return null;
        default:
          return err("invalid", `unbekannter Befehl ${cmd}`);
      }
    },
  };
}

/**
 * Beantwortet `gedmedia:`-Anfragen der nachgebildeten Desktop-App mit den
 * Dateien neben der geöffneten GEDCOM-Datei (z. B. Fotos der Musterfamilie);
 * fehlende Dateien → 404.
 */
export async function serveMedia(page, gedFile) {
  const { existsSync, readFileSync } = await import("node:fs");
  const { dirname, resolve, sep } = await import("node:path");
  const base = dirname(gedFile);
  await page.route("**/__gedmedia/**", (route) => {
    // Wie in der echten App: `fetch` auf gedmedia: scheitert an CSP und CORS, nur <img> und der
    // Befehl `read_media` (oben) kommen durch – so fallen falsche Ladewege in den Tests auf.
    const req = route.request();
    if (req.resourceType() !== "image" && req.headers()["x-fake-ipc"] !== "1") return route.abort("accessdenied");
    const rel = decodeURIComponent(new URL(req.url()).pathname.replace("/__gedmedia/", ""));
    const file = resolve(base, rel);
    if (!file.startsWith(base + sep) || !existsSync(file)) return route.fulfill({ status: 404, body: "" });
    return route.fulfill({ status: 200, body: readFileSync(file), contentType: file.endsWith(".png") ? "image/png" : file.endsWith(".pdf") ? "application/pdf" : "image/jpeg" });
  });
}
