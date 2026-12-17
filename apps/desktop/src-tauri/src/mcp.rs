//! Lokaler Zugang für KI-Programme (Plan 6B, Model Context Protocol).
//!
//! Solange Stemmly läuft und der Nutzer den Zugriff eingeschaltet hat, nimmt
//! ein winziger HTTP-Endpunkt auf `127.0.0.1` JSON-RPC-Nachrichten entgegen
//! (`POST /mcp`, `Authorization: Bearer <Token>`) und reicht sie als Ereignis
//! `mcp-request` an die Oberfläche weiter; dort beantworten die Werkzeuge sie
//! auf dem geöffneten Stammbaum (`mcp_respond`). Port und Token stehen in
//! `<App-Daten>/mcp.json` (nur für den Nutzer lesbar); dort liest sie die
//! Brücke der Erweiterung für Claude Desktop.
//!
//! Schutz: nur Loopback, zufälliges Token, Anfragen mit `Origin`-Kopf (aus
//! einem Browser) oder fremdem `Host` (DNS-Rebinding) werden abgewiesen.

use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{mpsc, Arc, Mutex};
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager, State};

use crate::commands::{CmdError, CmdResult};

/// Höchstgröße einer Nachricht (Vorschläge mit Transkriptionen bleiben weit darunter).
const MAX_BODY: usize = 4 * 1024 * 1024;
/// So lange wartet der Endpunkt auf die Antwort der Oberfläche.
const ANSWER_TIMEOUT: Duration = Duration::from_secs(150);

#[derive(Default)]
pub struct McpState {
    running: Mutex<Option<Running>>,
    pending: Arc<Mutex<HashMap<u64, mpsc::Sender<String>>>>,
    next: Arc<AtomicU64>,
}

struct Running {
    port: u16,
    stop: Arc<AtomicBool>,
    file: Option<PathBuf>,
}

#[derive(Clone, Serialize)]
struct McpRequest {
    id: u64,
    body: String,
}

/// Prüft eine Anfrage; Err mit HTTP-Status.
pub fn check_request(method: &str, path: &str, headers: &HashMap<String, String>, port: u16, token: &str) -> Result<(), u16> {
    if path != "/mcp" {
        return Err(404);
    }
    if method != "POST" {
        return Err(405);
    }
    // Browser schicken Origin mit – Webseiten dürfen den Endpunkt nicht ansprechen
    if headers.contains_key("origin") {
        return Err(403);
    }
    let host = headers.get("host").map(String::as_str).unwrap_or_default();
    if host != format!("127.0.0.1:{port}") && host != format!("localhost:{port}") {
        return Err(403);
    }
    let auth = headers.get("authorization").map(String::as_str).unwrap_or_default();
    let expected = format!("Bearer {token}");
    if !constant_time_eq(auth.as_bytes(), expected.as_bytes()) {
        return Err(401);
    }
    Ok(())
}

fn constant_time_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

fn respond(stream: &mut TcpStream, status: u16, body: &str) {
    let reason = match status {
        200 => "OK",
        202 => "Accepted",
        400 => "Bad Request",
        401 => "Unauthorized",
        403 => "Forbidden",
        404 => "Not Found",
        405 => "Method Not Allowed",
        413 => "Payload Too Large",
        _ => "Service Unavailable",
    };
    let head = format!(
        "HTTP/1.1 {status} {reason}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        body.len()
    );
    let _ = stream.write_all(head.as_bytes());
    let _ = stream.write_all(body.as_bytes());
    let _ = stream.flush();
}

fn handle(mut stream: TcpStream, app: AppHandle, port: u16, token: String, pending: Arc<Mutex<HashMap<u64, mpsc::Sender<String>>>>, next: Arc<AtomicU64>) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(30)));
    let mut reader = BufReader::new(match stream.try_clone() {
        Ok(s) => s,
        Err(_) => return,
    });
    let mut line = String::new();
    if reader.read_line(&mut line).is_err() {
        return;
    }
    let mut parts = line.split_whitespace();
    let method = parts.next().unwrap_or_default().to_string();
    let path = parts.next().unwrap_or_default().to_string();
    let mut headers = HashMap::new();
    loop {
        let mut h = String::new();
        if reader.read_line(&mut h).is_err() || h.trim().is_empty() {
            break;
        }
        if let Some((k, v)) = h.split_once(':') {
            headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
    }
    if let Err(status) = check_request(&method, &path, &headers, port, &token) {
        return respond(&mut stream, status, "");
    }
    let len: usize = headers.get("content-length").and_then(|v| v.parse().ok()).unwrap_or(0);
    if len > MAX_BODY {
        return respond(&mut stream, 413, "");
    }
    let mut body = vec![0u8; len];
    if reader.read_exact(&mut body).is_err() {
        return respond(&mut stream, 400, "");
    }
    let Ok(body) = String::from_utf8(body) else {
        return respond(&mut stream, 400, "");
    };
    let id = next.fetch_add(1, Ordering::SeqCst);
    let (tx, rx) = mpsc::channel();
    pending.lock().unwrap().insert(id, tx);
    if app.emit_to("main", "mcp-request", McpRequest { id, body }).is_err() {
        pending.lock().unwrap().remove(&id);
        return respond(&mut stream, 503, "");
    }
    let answer = rx.recv_timeout(ANSWER_TIMEOUT);
    pending.lock().unwrap().remove(&id);
    match answer {
        Ok(a) if a.is_empty() => respond(&mut stream, 202, ""),
        Ok(a) => respond(&mut stream, 200, &a),
        Err(_) => respond(&mut stream, 503, ""),
    }
}

fn config_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("mcp.json"))
}

fn write_config(path: &PathBuf, port: u16, token: &str) -> std::io::Result<()> {
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir)?;
    }
    let text = serde_json::json!({ "port": port, "token": token, "pid": std::process::id() }).to_string();
    let tmp = path.with_extension("json.tmp");
    {
        let mut opts = std::fs::OpenOptions::new();
        opts.write(true).create(true).truncate(true);
        #[cfg(unix)]
        {
            use std::os::unix::fs::OpenOptionsExt;
            opts.mode(0o600);
        }
        let mut f = opts.open(&tmp)?;
        f.write_all(text.as_bytes())?;
    }
    std::fs::rename(&tmp, path)
}

fn stop_running(r: Running) {
    r.stop.store(true, Ordering::SeqCst);
    // accept() aufwecken
    let _ = TcpStream::connect(("127.0.0.1", r.port));
    if let Some(f) = r.file {
        let _ = std::fs::remove_file(f);
    }
}

/// Startet den Endpunkt (ein laufender wird ersetzt) und liefert den Port.
#[tauri::command]
pub fn mcp_start(token: String, app: AppHandle, state: State<'_, McpState>) -> CmdResult<u16> {
    if token.len() < 32 || !token.chars().all(|c| c.is_ascii_hexdigit()) {
        return Err(CmdError::new("invalid", "mcpFailed", "Ungültiges Token."));
    }
    if let Some(r) = state.running.lock().unwrap().take() {
        stop_running(r);
    }
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|e| CmdError::new("io", "mcpFailed", e.to_string()))?;
    let port = listener.local_addr().map_err(|e| CmdError::new("io", "mcpFailed", e.to_string()))?.port();
    let file = config_file(&app);
    if let Some(f) = &file {
        write_config(f, port, &token).map_err(|e| CmdError::new("io", "mcpFailed", e.to_string()))?;
    }
    let stop = Arc::new(AtomicBool::new(false));
    let (pending, next, stop2) = (state.pending.clone(), state.next.clone(), stop.clone());
    std::thread::spawn(move || {
        for conn in listener.incoming() {
            if stop2.load(Ordering::SeqCst) {
                break;
            }
            if let Ok(stream) = conn {
                let (app, token, pending, next) = (app.clone(), token.clone(), pending.clone(), next.clone());
                std::thread::spawn(move || handle(stream, app, port, token, pending, next));
            }
        }
    });
    *state.running.lock().unwrap() = Some(Running { port, stop, file });
    Ok(port)
}

/// Legt die Brücke für andere MCP-Programme (ohne MCP-Bundle) als
/// `<App-Daten>/mcp-bridge.js` ab und liefert den Pfad für deren Einstellungen.
#[tauri::command]
pub fn mcp_install_bridge(script: String, app: AppHandle) -> CmdResult<String> {
    if !script.starts_with("#!/usr/bin/env node") || script.len() > 512 * 1024 {
        return Err(CmdError::new("invalid", "mcpFailed", "Ungültige Brücke."));
    }
    let dir = app.path().app_data_dir().map_err(|e| CmdError::new("io", "mcpFailed", e.to_string()))?;
    std::fs::create_dir_all(&dir).map_err(|e| CmdError::new("io", "mcpFailed", e.to_string()))?;
    let path = dir.join("mcp-bridge.js");
    let tmp = dir.join("mcp-bridge.js.tmp");
    std::fs::write(&tmp, script).and_then(|_| std::fs::rename(&tmp, &path)).map_err(|e| CmdError::new("io", "mcpFailed", e.to_string()))?;
    Ok(path.to_string_lossy().into_owned())
}

/// Beendet den Endpunkt und entfernt `mcp.json`.
#[tauri::command]
pub fn mcp_stop(state: State<'_, McpState>) {
    if let Some(r) = state.running.lock().unwrap().take() {
        stop_running(r);
    }
}

/// Antwort der Oberfläche auf `mcp-request` (leer = keine Antwort, z. B. bei Benachrichtigungen).
#[tauri::command]
pub fn mcp_respond(id: u64, body: String, state: State<'_, McpState>) {
    if let Some(tx) = state.pending.lock().unwrap().remove(&id) {
        let _ = tx.send(body);
    }
}

/// Beim Beenden der App: Endpunkt schließen, Zugangsdatei entfernen.
pub fn shutdown(app: &AppHandle) {
    if let Some(r) = app.state::<McpState>().running.lock().unwrap().take() {
        stop_running(r);
    }
}

#[cfg(test)]
mod tests {
    use super::{check_request, constant_time_eq};
    use std::collections::HashMap;

    fn headers(pairs: &[(&str, &str)]) -> HashMap<String, String> {
        pairs.iter().map(|(k, v)| (k.to_string(), v.to_string())).collect()
    }

    #[test]
    fn nur_mit_token_host_und_ohne_origin() {
        let ok = headers(&[("host", "127.0.0.1:4711"), ("authorization", "Bearer abc")]);
        assert_eq!(check_request("POST", "/mcp", &ok, 4711, "abc"), Ok(()));
        assert_eq!(check_request("GET", "/mcp", &ok, 4711, "abc"), Err(405));
        assert_eq!(check_request("POST", "/", &ok, 4711, "abc"), Err(404));
        assert_eq!(check_request("POST", "/mcp", &ok, 4711, "xyz"), Err(401));
        let browser = headers(&[("host", "127.0.0.1:4711"), ("authorization", "Bearer abc"), ("origin", "https://evil.example")]);
        assert_eq!(check_request("POST", "/mcp", &browser, 4711, "abc"), Err(403));
        let rebinding = headers(&[("host", "evil.example:4711"), ("authorization", "Bearer abc")]);
        assert_eq!(check_request("POST", "/mcp", &rebinding, 4711, "abc"), Err(403));
        let local = headers(&[("host", "localhost:4711"), ("authorization", "Bearer abc")]);
        assert_eq!(check_request("POST", "/mcp", &local, 4711, "abc"), Ok(()));
    }

    #[test]
    fn vergleich_in_konstanter_zeit() {
        assert!(constant_time_eq(b"abc", b"abc"));
        assert!(!constant_time_eq(b"abc", b"abd"));
        assert!(!constant_time_eq(b"abc", b"abcd"));
    }
}
