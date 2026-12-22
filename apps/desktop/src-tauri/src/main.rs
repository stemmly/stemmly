//! Stemmly Desktop: dünne native Schicht um das Svelte-Frontend.
//!
//! Das Frontend (gemeinsam mit der Web-App) parst und bearbeitet GEDCOM
//! selbst (`@stemmly/gedcom-core`). Rust übernimmt nur, was der Browser
//! nicht kann: Dateien byte-genau lesen/atomar schreiben, Medien neben der
//! .ged-Datei verwalten und über das Protokoll `gedmedia:` ausliefern.

// Unter Windows im Release kein zusätzliches Konsolenfenster.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod ai;
mod archive;
mod links;
mod commands;
mod mcp;
mod files;
mod media;
mod media_move;
mod media_scan;
mod update;

use std::path::PathBuf;
use std::sync::Mutex;

#[cfg(target_os = "macos")]
use tauri::{Emitter, Manager};

/// Gemeinsamer Zustand der App.
#[derive(Default)]
pub struct AppState {
    /// Ordner der aktuell geöffneten .ged-Datei (kanonisch). Nur daraus
    /// liefert das Protokoll `gedmedia:` Dateien aus.
    pub media_root: Mutex<Option<PathBuf>>,
    /// Beim Start übergebene Datei (Kommandozeile/Dateizuordnung).
    pub startup_file: Mutex<Option<PathBuf>>,
}

/// Erstes Kommandozeilenargument, das eine .ged-Datei, ein Änderungspaket
/// (.stemmly) oder eine GEDZIP-Datei (.gdz) ist (Linux/Windows:
/// so übergeben Dateizuordnung und „Öffnen mit“ die Datei).
fn startup_file_from_args() -> Option<PathBuf> {
    std::env::args_os()
        .skip(1)
        .map(PathBuf::from)
        .find(|p| {
            (files::has_ged_extension(p)
                || files::has_extension(p, files::PACKAGE_EXTENSION)
                || files::has_extension(p, files::GEDZIP_EXTENSION))
                && p.is_file()
        })
}

/// App-Kennung (muss `identifier` in `tauri.conf.json` entsprechen). Endet
/// nicht auf `.desktop`, weil Flathub solche Kennungen ablehnt.
const IDENTIFIER: &str = "app.stemmly.Stemmly";
/// Frühere Kennungen, neueste zuerst: vor dem ersten Release und vor der
/// Umbenennung in Stemmly.
const LEGACY_IDENTIFIERS: [&str; 2] = ["app.stemmly.desktop", "local.stammbaum.desktop"];

/// Basisordner, unter denen Tauri bzw. die WebView App-Daten je Kennung ablegen.
fn data_bases() -> Vec<PathBuf> {
    let env = |k: &str| std::env::var_os(k).filter(|v| !v.is_empty()).map(PathBuf::from);
    let home = env("HOME");
    let mut out = Vec::new();
    if cfg!(target_os = "linux") {
        out.extend(env("XDG_DATA_HOME").or_else(|| home.as_ref().map(|h| h.join(".local/share"))));
    } else if cfg!(target_os = "windows") {
        out.extend(env("LOCALAPPDATA"));
        out.extend(env("APPDATA"));
    } else if cfg!(target_os = "macos") {
        if let Some(h) = &home {
            out.push(h.join("Library/Application Support"));
            out.push(h.join("Library/WebKit"));
        }
    }
    out
}

/// Übernimmt „Zuletzt geöffnet“ und Einstellungen aus dem Datenordner einer
/// früheren App-Kennung — einmalig, vor dem Anlegen der WebView; der alte
/// Ordner bleibt erhalten. Gibt es mehrere alte Ordner, gewinnt der neueste
/// (`migrate_dir` tut nichts mehr, sobald der neue Ordner besteht).
fn migrate_legacy_data() {
    for base in data_bases() {
        let new = base.join(IDENTIFIER);
        for legacy in LEGACY_IDENTIFIERS {
            let old = base.join(legacy);
            if let Err(e) = files::migrate_dir(&old, &new) {
                eprintln!("App-Daten aus {} nicht übernommen: {e}", old.display());
            }
        }
    }
}

fn main() {
    migrate_legacy_data();
    let state = AppState::default();
    *state.startup_file.lock().unwrap() = startup_file_from_args();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(state)
        .manage(mcp::McpState::default())
        .register_uri_scheme_protocol("gedmedia", media::protocol)
        .invoke_handler(tauri::generate_handler![
            commands::open_gedcom,
            commands::read_gedcom_raw,
            commands::read_media,
            commands::save_gedcom,
            commands::file_stamp,
            commands::list_backups,
            commands::read_backup,
            commands::restore_backup,
            commands::delete_backups,
            commands::backup_dir,
            commands::import_media,
            commands::media_copy,
            commands::media_discard,
            commands::media_finish,
            commands::media_folder_info,
            commands::open_media,
            commands::scan_media,
            commands::find_media_files,
            commands::download_media,
            commands::write_text_file,
            commands::write_binary_file,
            commands::startup_file,
            commands::read_settings,
            commands::write_settings,
            commands::install_sample,
            commands::read_package,
            commands::import_media_bytes,
            update::update_mode,
            ai::ai_key_status,
            ai::ai_key_set,
            ai::ai_key_delete,
            ai::ai_fetch,
            mcp::mcp_start,
            mcp::mcp_stop,
            mcp::mcp_respond,
            mcp::mcp_install_bridge,
            links::open_custom_url,
        ])
        .build(tauri::generate_context!())
        .expect("Fehler beim Starten von Stemmly");

    app.run(|_handle, _event| {
        // Zugang für KI-Programme schließen und seine Zugangsdatei entfernen
        if let tauri::RunEvent::Exit = &_event {
            mcp::shutdown(_handle);
        }
        // macOS liefert per Finder/Dock geöffnete Dateien als Ereignis.
        #[cfg(target_os = "macos")]
        if let tauri::RunEvent::Opened { urls } = &_event {
            if let Some(path) = urls.iter().find_map(|u| u.to_file_path().ok()) {
                *_handle.state::<AppState>().startup_file.lock().unwrap() = Some(path.clone());
                let _ = _handle.emit("open-file", path.to_string_lossy().to_string());
            }
        }
    });
}

#[cfg(test)]
mod tests {
    #[test]
    fn identifier_matches_config() {
        let conf: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
        assert_eq!(conf["identifier"], super::IDENTIFIER);
        assert!(!super::LEGACY_IDENTIFIERS.contains(&super::IDENTIFIER));
    }

    /// Flathub lehnt Kennungen ab, die auf einen allgemeinen Begriff enden.
    #[test]
    fn identifier_fits_flathub() {
        let last = super::IDENTIFIER.rsplit('.').next().unwrap();
        assert!(!["desktop", "app", "linux"].contains(&last));
        let parts = super::IDENTIFIER.split('.').count();
        assert!((3..=5).contains(&parts));
    }
}
