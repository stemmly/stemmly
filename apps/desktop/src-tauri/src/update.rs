//! Updates: Die App prüft selbst, ob es eine neue Version gibt
//! (`tauri-plugin-updater`, signierte Pakete aus den GitHub-Releases). Ob sie
//! das Update auch selbst einspielen darf, hängt davon ab, wie sie
//! installiert wurde.

use tauri::utils::config::BundleType;
use tauri::utils::platform::bundle_type;

/// Wie diese Installation an neue Versionen kommt.
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum UpdateMode {
    /// Gar nicht über die App: ein Paketmanager (Flatpak, Snap) kümmert sich,
    /// oder es ist ein Entwickler-Build.
    None,
    /// Die App meldet eine neue Version, installiert wird von Hand
    /// (.deb/.rpm brauchen Administratorrechte, unbekannte Paketart).
    Manual,
    /// Die App lädt das Update und ersetzt sich selbst
    /// (Windows-Installer, macOS-App, AppImage).
    #[serde(rename = "self")]
    SelfUpdate,
}

/// Entscheidung getrennt von der Umgebung, damit sie testbar ist.
fn mode_for(debug_build: bool, managed: bool, bundle: Option<BundleType>, appimage_path: bool) -> UpdateMode {
    if debug_build || managed {
        return UpdateMode::None;
    }
    match bundle {
        Some(BundleType::Nsis | BundleType::Msi | BundleType::App) => UpdateMode::SelfUpdate,
        // Ein AppImage kann sich nur ersetzen, wenn es als AppImage läuft
        // (entpackt gestartet fehlt die Datei, die ersetzt werden soll).
        Some(BundleType::AppImage) if appimage_path => UpdateMode::SelfUpdate,
        _ => UpdateMode::Manual,
    }
}

fn env_set(key: &str) -> bool {
    std::env::var_os(key).is_some_and(|v| !v.is_empty())
}

/// Wie diese Installation aktualisiert wird (siehe [`UpdateMode`]).
#[tauri::command]
pub fn update_mode() -> UpdateMode {
    let managed = env_set("FLATPAK_ID") || env_set("SNAP");
    mode_for(cfg!(debug_assertions), managed, bundle_type(), env_set("APPIMAGE"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn installers_update_themselves() {
        for bundle in [BundleType::Nsis, BundleType::Msi, BundleType::App] {
            assert_eq!(mode_for(false, false, Some(bundle), false), UpdateMode::SelfUpdate);
        }
        assert_eq!(mode_for(false, false, Some(BundleType::AppImage), true), UpdateMode::SelfUpdate);
    }

    #[test]
    fn system_packages_are_updated_by_hand() {
        assert_eq!(mode_for(false, false, Some(BundleType::Deb), false), UpdateMode::Manual);
        assert_eq!(mode_for(false, false, Some(BundleType::Rpm), false), UpdateMode::Manual);
        assert_eq!(mode_for(false, false, None, false), UpdateMode::Manual);
        // Entpacktes AppImage: nichts da, was ersetzt werden könnte
        assert_eq!(mode_for(false, false, Some(BundleType::AppImage), false), UpdateMode::Manual);
    }

    #[test]
    fn package_managers_and_dev_builds_do_not_check() {
        assert_eq!(mode_for(false, true, Some(BundleType::Deb), false), UpdateMode::None);
        assert_eq!(mode_for(false, true, Some(BundleType::AppImage), true), UpdateMode::None);
        assert_eq!(mode_for(true, false, Some(BundleType::Nsis), false), UpdateMode::None);
    }

    /// Die Update-Liste, wie `scripts/release.mjs` sie schreibt, muss für das
    /// Updater-Plugin lesbar sein und jede Plattform enthalten, nach der es sucht.
    #[test]
    fn release_manifest_is_readable_by_the_updater() {
        let json = include_str!("../../../../testdata/release/latest.json");
        let release: tauri_plugin_updater::RemoteRelease = serde_json::from_str(json).unwrap();
        assert_eq!(release.version.to_string(), "1.2.3");
        assert!(release.pub_date.is_some());
        // erst mit Paketart, dann ohne — in dieser Reihenfolge sucht das Plugin
        for target in [
            "linux-x86_64-appimage",
            "linux-x86_64",
            "windows-x86_64-nsis",
            "windows-x86_64",
            "darwin-aarch64-app",
            "darwin-aarch64",
            "darwin-x86_64-app",
            "darwin-x86_64",
        ] {
            let url = release.download_url(target).unwrap();
            assert_eq!(url.scheme(), "https", "{target}");
            assert!(url.path().starts_with("/stemmly/stemmly/releases/download/v1.2.3/"), "{target}");
            assert!(!release.signature(target).unwrap().is_empty(), "{target}");
        }
        // .deb/.rpm: kein eigener Eintrag, die App meldet das Update nur
        assert!(release.download_url("linux-x86_64-deb").is_err());
        assert!(release.download_url("linux-x86_64-rpm").is_err());
    }

    #[test]
    fn mode_names_match_the_frontend() {
        let names: Vec<String> = [UpdateMode::None, UpdateMode::Manual, UpdateMode::SelfUpdate]
            .iter()
            .map(|m| serde_json::to_string(m).unwrap())
            .collect();
        assert_eq!(names, ["\"none\"", "\"manual\"", "\"self\""]);
    }
}
