//! Eigener KI-Schlüssel (Plan 6C): Der Anthropic-API-Schlüssel liegt im
//! Schlüsselbund des Systems und verlässt den Rust-Teil nie. Das Frontend
//! (offizielles TypeScript-SDK) schickt seine Anfragen über `ai_fetch`; hier
//! wird der Schlüssel eingesetzt und nur `https://api.anthropic.com/v1/…`
//! angefragt.

use std::time::Duration;

use serde::Serialize;

use crate::commands::{CmdError, CmdResult};

const SERVICE: &str = "app.stemmly.Stemmly";
const ACCOUNT: &str = "anthropic-api-key";
const API_HOST: &str = "api.anthropic.com";
/** Kopfzeilen, die der Rust-Teil selbst setzt bzw. nie weitergibt. */
const BLOCKED_HEADERS: [&str; 5] = ["x-api-key", "authorization", "host", "content-length", "cookie"];

fn entry() -> CmdResult<keyring::Entry> {
    keyring::Entry::new(SERVICE, ACCOUNT).map_err(|e| CmdError::new("keyring", "keyringFailed", e.to_string()))
}

fn stored_key() -> CmdResult<Option<String>> {
    match entry()?.get_password() {
        Ok(k) => Ok(Some(k)),
        Err(keyring::Error::NoEntry) => Ok(None),
        Err(e) => Err(CmdError::new("keyring", "keyringFailed", e.to_string())),
    }
}

/// Ist ein Schlüssel hinterlegt? (Der Schlüssel selbst geht nie ans Frontend.)
#[tauri::command]
pub fn ai_key_status() -> CmdResult<bool> {
    Ok(stored_key()?.is_some())
}

/// Speichert den Schlüssel im Schlüsselbund.
#[tauri::command]
pub fn ai_key_set(key: String) -> CmdResult<()> {
    let key = key.trim();
    if !key.starts_with("sk-ant-") || key.len() < 20 || key.chars().any(char::is_whitespace) {
        return Err(CmdError::new("invalid", "aiKeyInvalid", "Das sieht nicht wie ein Anthropic-API-Schlüssel aus."));
    }
    entry()?.set_password(key).map_err(|e| CmdError::new("keyring", "keyringFailed", e.to_string()))
}

/// Entfernt den Schlüssel aus dem Schlüsselbund.
#[tauri::command]
pub fn ai_key_delete() -> CmdResult<()> {
    match entry()?.delete_credential() {
        Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
        Err(e) => Err(CmdError::new("keyring", "keyringFailed", e.to_string())),
    }
}

#[derive(Serialize)]
pub struct AiResponse {
    status: u16,
    headers: Vec<(String, String)>,
    body: String,
}

/// Prüft die Adresse: nur HTTPS zu api.anthropic.com, Pfad unter /v1/.
pub fn allowed_url(url: &str) -> bool {
    match reqwest::Url::parse(url) {
        Ok(u) => u.scheme() == "https" && u.host_str() == Some(API_HOST) && u.port().is_none() && u.path().starts_with("/v1/"),
        Err(_) => false,
    }
}

/// Führt eine Anfrage des SDK aus. Adresse, Methode und Kopfzeilen kommen als
/// Kopfzeilen der IPC-Anfrage, der Inhalt als roher Body.
#[tauri::command]
pub async fn ai_fetch(request: tauri::ipc::Request<'_>) -> CmdResult<AiResponse> {
    let header = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .map(|v| percent_encoding::percent_decode_str(v).decode_utf8_lossy().to_string())
    };
    let url = header("x-url").unwrap_or_default();
    if !allowed_url(&url) {
        return Err(CmdError::new("invalid", "aiUrlBlocked", "Nur Anfragen an api.anthropic.com sind erlaubt."));
    }
    let method = header("x-method").unwrap_or_else(|| "POST".into());
    let extra: Vec<(String, String)> = header("x-headers").and_then(|h| serde_json::from_str(&h).ok()).unwrap_or_default();
    let body = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes.clone(),
        tauri::ipc::InvokeBody::Json(v) if v.is_null() => Vec::new(),
        tauri::ipc::InvokeBody::Json(v) => v.to_string().into_bytes(),
    };
    let key = stored_key()?.ok_or_else(|| CmdError::new("invalid", "aiKeyMissing", "Es ist kein API-Schlüssel hinterlegt."))?;

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(600))
        .build()
        .map_err(|e| CmdError::new("network", "aiNetwork", e.to_string()))?;
    let method = reqwest::Method::from_bytes(method.as_bytes()).unwrap_or(reqwest::Method::POST);
    let mut req = client.request(method, &url).header("x-api-key", key);
    for (name, value) in extra {
        if !BLOCKED_HEADERS.contains(&name.to_ascii_lowercase().as_str()) {
            req = req.header(name, value);
        }
    }
    if !body.is_empty() {
        req = req.body(body);
    }
    let res = req.send().await.map_err(|e| CmdError::new("network", "aiNetwork", e.to_string()))?;
    let status = res.status().as_u16();
    let headers = res
        .headers()
        .iter()
        .filter_map(|(k, v)| v.to_str().ok().map(|v| (k.as_str().to_string(), v.to_string())))
        .collect();
    let body = res.text().await.map_err(|e| CmdError::new("network", "aiNetwork", e.to_string()))?;
    Ok(AiResponse { status, headers, body })
}

#[cfg(test)]
mod tests {
    use super::allowed_url;

    #[test]
    fn nur_die_anthropic_api() {
        assert!(allowed_url("https://api.anthropic.com/v1/messages"));
        assert!(allowed_url("https://api.anthropic.com/v1/messages/count_tokens?beta=true"));
        assert!(!allowed_url("http://api.anthropic.com/v1/messages"));
        assert!(!allowed_url("https://api.anthropic.com.evil.example/v1/messages"));
        assert!(!allowed_url("https://evil.example/v1/messages"));
        assert!(!allowed_url("https://api.anthropic.com:8443/v1/messages"));
        assert!(!allowed_url("https://api.anthropic.com/admin"));
    }
}
