//! Eigener KI-Schlüssel (Plan 6C) für mehrere Anbieter: Anthropic (Claude),
//! OpenAI, Google (Gemini), Mistral und ein eigener Dienst mit
//! OpenAI-kompatibler Schnittstelle (z. B. Ollama oder LM Studio auf diesem
//! Rechner). Jeder Schlüssel liegt im Schlüsselbund des Systems und verlässt
//! den Rust-Teil nie. Das Frontend schickt seine Anfragen über `ai_fetch`;
//! hier wird der Schlüssel eingesetzt – und nur an die Adresse seines
//! Anbieters geschickt. Die Adresse eines eigenen Dienstes liegt zusammen mit
//! seinem Schlüssel im Schlüsselbund und muss beim Speichern in einem
//! Systemdialog bestätigt werden; die Webansicht allein kann sie nicht ändern.

use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::AppHandle;
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};

use crate::commands::{CmdError, CmdResult};

const SERVICE: &str = "app.stemmly.Stemmly";
/** Kopfzeilen, die der Rust-Teil selbst setzt bzw. nie weitergibt. */
const BLOCKED_HEADERS: [&str; 6] = ["x-api-key", "authorization", "x-goog-api-key", "host", "content-length", "cookie"];

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Provider {
    Anthropic,
    OpenAi,
    Google,
    Mistral,
    Custom,
}

impl Provider {
    pub fn parse(id: &str) -> CmdResult<Self> {
        Ok(match id {
            "anthropic" => Self::Anthropic,
            "openai" => Self::OpenAi,
            "google" => Self::Google,
            "mistral" => Self::Mistral,
            "custom" => Self::Custom,
            _ => return Err(CmdError::new("invalid", "aiProviderUnknown", format!("Unbekannter KI-Anbieter: {id}"))),
        })
    }

    /// Eintrag im Schlüsselbund (der für Anthropic heißt wie in Beta 3).
    fn account(self) -> &'static str {
        match self {
            Self::Anthropic => "anthropic-api-key",
            Self::OpenAi => "openai-api-key",
            Self::Google => "google-api-key",
            Self::Mistral => "mistral-api-key",
            Self::Custom => "custom-ai-endpoint",
        }
    }

    /// Feste Adresse der Schnittstelle (ohne `/` am Ende); `None` beim eigenen Dienst.
    pub fn fixed_base(self) -> Option<&'static str> {
        match self {
            Self::Anthropic => Some("https://api.anthropic.com/v1"),
            Self::OpenAi => Some("https://api.openai.com/v1"),
            Self::Google => Some("https://generativelanguage.googleapis.com/v1beta/openai"),
            Self::Mistral => Some("https://api.mistral.ai/v1"),
            Self::Custom => None,
        }
    }

    /// Grobe Formprüfung, damit ein vertauschter oder unvollständiger Schlüssel gleich auffällt.
    pub fn key_plausible(self, key: &str) -> bool {
        if key.chars().any(|c| c.is_whitespace() || c.is_control()) || key.len() > 1024 {
            return false;
        }
        match self {
            Self::Anthropic => key.starts_with("sk-ant-") && key.len() >= 20,
            Self::OpenAi => key.starts_with("sk-") && key.len() >= 20,
            Self::Google | Self::Mistral => key.len() >= 20,
            // Dienste auf dem eigenen Rechner brauchen oft gar keinen Schlüssel
            Self::Custom => true,
        }
    }
}

/// Was im Schlüsselbund steht: bei festen Anbietern nur der Schlüssel, beim
/// eigenen Dienst Adresse und (eventuell leerer) Schlüssel als JSON.
#[derive(Serialize, Deserialize)]
struct CustomEntry {
    url: String,
    key: String,
}

struct Stored {
    base: String,
    key: String,
}

fn entry(provider: Provider) -> CmdResult<keyring::Entry> {
    keyring::Entry::new(SERVICE, provider.account()).map_err(|e| CmdError::new("keyring", "keyringFailed", e.to_string()))
}

fn stored(provider: Provider) -> CmdResult<Option<Stored>> {
    let raw = match entry(provider)?.get_password() {
        Ok(k) => k,
        Err(keyring::Error::NoEntry) => return Ok(None),
        Err(e) => return Err(CmdError::new("keyring", "keyringFailed", e.to_string())),
    };
    Ok(match provider.fixed_base() {
        Some(base) => Some(Stored { base: base.to_string(), key: raw }),
        None => serde_json::from_str::<CustomEntry>(&raw).ok().map(|c| Stored { base: c.url, key: c.key }),
    })
}

/// Prüft und vereinheitlicht die Adresse eines eigenen Dienstes: HTTPS, oder
/// HTTP nur zu diesem Rechner; ohne Zugangsdaten, Abfrage und Anker.
pub fn normalize_custom_url(url: &str) -> Option<String> {
    let u = reqwest::Url::parse(url.trim()).ok()?;
    let local = matches!(u.host_str(), Some("localhost" | "127.0.0.1" | "[::1]"));
    let scheme_ok = u.scheme() == "https" || (u.scheme() == "http" && local);
    if !scheme_ok || u.host_str().is_none() || !u.username().is_empty() || u.password().is_some() || u.query().is_some() || u.fragment().is_some() {
        return None;
    }
    Some(u.as_str().trim_end_matches('/').to_string())
}

/// Liegt `url` unter der Adresse `base` (gleiches Schema, gleicher Rechner,
/// gleicher Port, Pfad darunter)?
pub fn allowed_url(base: &str, url: &str) -> bool {
    let (Ok(b), Ok(u)) = (reqwest::Url::parse(&format!("{}/", base.trim_end_matches('/'))), reqwest::Url::parse(url)) else {
        return false;
    };
    u.scheme() == b.scheme()
        && u.host_str() == b.host_str()
        && u.port_or_known_default() == b.port_or_known_default()
        && u.username().is_empty()
        && u.password().is_none()
        && u.path().starts_with(b.path())
        && !u.path().contains("/../")
}

#[derive(Serialize)]
pub struct AiKeyStatus {
    stored: bool,
    /// Adresse des eigenen Dienstes (kein Geheimnis), sonst `None`.
    url: Option<String>,
}

/// Ist für den Anbieter ein Schlüssel hinterlegt? (Der Schlüssel selbst geht nie ans Frontend.)
#[tauri::command]
pub fn ai_key_status(provider: String) -> CmdResult<AiKeyStatus> {
    let provider = Provider::parse(&provider)?;
    let s = stored(provider)?;
    Ok(AiKeyStatus {
        stored: s.is_some(),
        url: if provider == Provider::Custom { s.map(|s| s.base) } else { None },
    })
}

/// Speichert den Schlüssel im Schlüsselbund. Beim eigenen Dienst zusätzlich
/// die Adresse – erst nach Bestätigung im Systemdialog (`confirm` ist der
/// Fragetext in der Sprache der Oberfläche, die Adresse setzt Rust darunter).
#[tauri::command]
pub async fn ai_key_set(
    app: AppHandle,
    provider: String,
    key: String,
    url: Option<String>,
    confirm: Option<String>,
) -> CmdResult<()> {
    let provider = Provider::parse(&provider)?;
    let key = key.trim().to_string();
    if !provider.key_plausible(&key) || (provider != Provider::Custom && key.is_empty()) {
        return Err(CmdError::new("invalid", "aiKeyInvalid", "Das sieht nicht wie ein API-Schlüssel dieses Anbieters aus."));
    }
    let value = if provider == Provider::Custom {
        let url = url
            .as_deref()
            .and_then(normalize_custom_url)
            .ok_or_else(|| CmdError::new("invalid", "aiUrlInvalid", "Die Adresse muss mit https:// beginnen (http:// nur für Dienste auf diesem Rechner)."))?;
        let question = confirm.unwrap_or_else(|| "Sollen Anfragen der KI-Unterstützung an diese Adresse gehen?".into());
        let dialog = app
            .dialog()
            .message(format!("{question}\n\n{url}"))
            .title("Stemmly")
            .kind(MessageDialogKind::Warning)
            .buttons(MessageDialogButtons::OkCancel);
        let ok = tauri::async_runtime::spawn_blocking(move || dialog.blocking_show()).await.unwrap_or(false);
        if !ok {
            return Err(CmdError::new("cancelled", "aiUrlDeclined", "Die Adresse wurde nicht bestätigt."));
        }
        serde_json::to_string(&CustomEntry { url, key }).map_err(|e| CmdError::new("invalid", "aiUrlInvalid", e.to_string()))?
    } else {
        key
    };
    entry(provider)?.set_password(&value).map_err(|e| CmdError::new("keyring", "keyringFailed", e.to_string()))
}

/// Entfernt den Schlüssel (beim eigenen Dienst auch die Adresse) aus dem Schlüsselbund.
#[tauri::command]
pub fn ai_key_delete(provider: String) -> CmdResult<()> {
    let provider = Provider::parse(&provider)?;
    match entry(provider)?.delete_credential() {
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

/// Führt eine Anfrage an den KI-Anbieter aus. Anbieter, Adresse, Methode und
/// Kopfzeilen kommen als Kopfzeilen der IPC-Anfrage, der Inhalt als roher Body.
#[tauri::command]
pub async fn ai_fetch(request: tauri::ipc::Request<'_>) -> CmdResult<AiResponse> {
    let header = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .map(|v| percent_encoding::percent_decode_str(v).decode_utf8_lossy().to_string())
    };
    // Ohne Angabe: Anthropic (so fragte Beta 3)
    let provider = Provider::parse(&header("x-provider").unwrap_or_else(|| "anthropic".into()))?;
    let stored = stored(provider)?.ok_or_else(|| CmdError::new("invalid", "aiKeyMissing", "Es ist kein API-Schlüssel hinterlegt."))?;
    let url = header("x-url").unwrap_or_default();
    if !allowed_url(&stored.base, &url) {
        return Err(CmdError::new("invalid", "aiUrlBlocked", "Diese Adresse gehört nicht zum gewählten KI-Anbieter."));
    }
    let method = header("x-method").unwrap_or_else(|| "POST".into());
    let extra: Vec<(String, String)> = header("x-headers").and_then(|h| serde_json::from_str(&h).ok()).unwrap_or_default();
    let body = match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => bytes.clone(),
        tauri::ipc::InvokeBody::Json(v) if v.is_null() => Vec::new(),
        tauri::ipc::InvokeBody::Json(v) => v.to_string().into_bytes(),
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(600))
        .build()
        .map_err(|e| CmdError::new("network", "aiNetwork", e.to_string()))?;
    let method = reqwest::Method::from_bytes(method.as_bytes()).unwrap_or(reqwest::Method::POST);
    let mut req = client.request(method, &url);
    req = match provider {
        Provider::Anthropic => req.header("x-api-key", &stored.key),
        _ if stored.key.is_empty() => req,
        _ => req.bearer_auth(&stored.key),
    };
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
    use super::{allowed_url, normalize_custom_url, Provider};

    #[test]
    fn nur_die_adresse_des_anbieters() {
        let a = Provider::Anthropic.fixed_base().unwrap();
        assert!(allowed_url(a, "https://api.anthropic.com/v1/messages"));
        assert!(allowed_url(a, "https://api.anthropic.com/v1/messages/count_tokens?beta=true"));
        assert!(!allowed_url(a, "http://api.anthropic.com/v1/messages"));
        assert!(!allowed_url(a, "https://api.anthropic.com.evil.example/v1/messages"));
        assert!(!allowed_url(a, "https://evil.example/v1/messages"));
        assert!(!allowed_url(a, "https://api.anthropic.com:8443/v1/messages"));
        assert!(!allowed_url(a, "https://api.anthropic.com/admin"));
        assert!(!allowed_url(a, "https://api.anthropic.com/v1x/messages"));
        assert!(!allowed_url(a, "https://user@api.anthropic.com/v1/messages"));
        // Schlüssel des einen Anbieters nie an einen anderen
        assert!(!allowed_url(a, "https://api.openai.com/v1/chat/completions"));
        let g = Provider::Google.fixed_base().unwrap();
        assert!(allowed_url(g, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions"));
        assert!(!allowed_url(g, "https://generativelanguage.googleapis.com/v1beta/models"));
        assert!(allowed_url("http://localhost:11434/v1", "http://localhost:11434/v1/chat/completions"));
        assert!(!allowed_url("http://localhost:11434/v1", "http://localhost:8080/v1/chat/completions"));
    }

    #[test]
    fn adresse_eines_eigenen_dienstes() {
        assert_eq!(normalize_custom_url("http://localhost:11434/v1/").as_deref(), Some("http://localhost:11434/v1"));
        assert_eq!(normalize_custom_url(" https://ki.example.org/api/v1 ").as_deref(), Some("https://ki.example.org/api/v1"));
        assert!(normalize_custom_url("http://127.0.0.1:1234/v1").is_some());
        assert!(normalize_custom_url("http://ki.example.org/v1").is_none(), "HTTP nur auf diesem Rechner");
        assert!(normalize_custom_url("https://user:pw@ki.example.org/v1").is_none());
        assert!(normalize_custom_url("https://ki.example.org/v1?x=1").is_none());
        assert!(normalize_custom_url("file:///etc/passwd").is_none());
        assert!(normalize_custom_url("kein url").is_none());
    }

    #[test]
    fn schluesselform() {
        assert!(Provider::Anthropic.key_plausible("sk-ant-api03-0123456789abcdef"));
        assert!(!Provider::Anthropic.key_plausible("sk-proj-0123456789abcdef0123"));
        assert!(Provider::OpenAi.key_plausible("sk-proj-0123456789abcdef0123"));
        assert!(!Provider::OpenAi.key_plausible("sk-ant 0123456789abcdef0123"));
        assert!(Provider::Custom.key_plausible(""));
        assert!(Provider::parse("google").is_ok() && Provider::parse("sonstwas").is_err());
    }
}
