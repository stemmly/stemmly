//! Eigene Suchziele (Experten-Einstellungen): Die Webansicht darf über das
//! Opener-Plugin nur die fest freigegebenen Seiten öffnen. Adressen eigener
//! Suchziele öffnet dieser Befehl – nur über HTTPS, und einen Rechner erst,
//! nachdem der Nutzer ihn einmal in einem Systemdialog bestätigt hat. Die
//! bestätigten Rechner stehen in `<App-Daten>/allowed-hosts.json`.

use std::collections::BTreeSet;
use std::path::PathBuf;

use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

use crate::commands::{CmdError, CmdResult};

/// Rechner einer erlaubten Adresse (HTTPS, ohne Zugangsdaten), klein geschrieben.
pub fn https_host(url: &str) -> Option<String> {
    let u = reqwest::Url::parse(url).ok()?;
    if u.scheme() != "https" || !u.username().is_empty() || u.password().is_some() {
        return None;
    }
    let host = u.host_str()?.to_ascii_lowercase();
    let port = u.port().map(|p| format!(":{p}")).unwrap_or_default();
    Some(format!("{host}{port}"))
}

fn hosts_file(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("allowed-hosts.json"))
}

fn load_hosts(app: &AppHandle) -> BTreeSet<String> {
    hosts_file(app)
        .and_then(|f| std::fs::read_to_string(f).ok())
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

fn save_hosts(app: &AppHandle, hosts: &BTreeSet<String>) {
    if let Some(f) = hosts_file(app) {
        if let Some(dir) = f.parent() {
            let _ = std::fs::create_dir_all(dir);
        }
        if let Ok(text) = serde_json::to_string(hosts) {
            let _ = std::fs::write(f, text);
        }
    }
}

/// Öffnet die Adresse eines eigenen Suchziels im Browser. `confirm` ist die
/// Frage in der Sprache der Oberfläche; den Rechner setzt Rust darunter.
#[tauri::command]
pub async fn open_custom_url(app: AppHandle, url: String, confirm: Option<String>) -> CmdResult<()> {
    let host = https_host(&url).ok_or_else(|| CmdError::new("invalid", "urlInvalid", "Nur HTTPS-Adressen lassen sich öffnen."))?;
    let mut hosts = load_hosts(&app);
    if !hosts.contains(&host) {
        let question = confirm.unwrap_or_else(|| "Soll Stemmly Suchen bei dieser Seite im Browser öffnen?".into());
        let dialog = app
            .dialog()
            .message(format!("{question}\n\n{host}"))
            .title("Stemmly")
            .kind(MessageDialogKind::Info)
            .buttons(MessageDialogButtons::OkCancel);
        let ok = tauri::async_runtime::spawn_blocking(move || dialog.blocking_show()).await.unwrap_or(false);
        if !ok {
            return Err(CmdError::new("cancelled", "urlDeclined", "Die Seite wurde nicht bestätigt."));
        }
        hosts.insert(host);
        save_hosts(&app, &hosts);
    }
    app.opener().open_url(url, None::<&str>).map_err(|e| CmdError::new("io", "openFailed", e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::https_host;

    #[test]
    fn nur_https_ohne_zugangsdaten() {
        assert_eq!(https_host("https://Archiv.Example.org/s?n=Wegener").as_deref(), Some("archiv.example.org"));
        assert_eq!(https_host("https://archiv.example.org:8443/s").as_deref(), Some("archiv.example.org:8443"));
        assert!(https_host("http://archiv.example.org/s").is_none());
        assert!(https_host("file:///etc/passwd").is_none());
        assert!(https_host("https://u:p@archiv.example.org/").is_none());
        assert!(https_host("javascript:alert(1)").is_none());
    }
}
