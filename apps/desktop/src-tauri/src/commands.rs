//! Tauri-Befehle, die das Frontend über `invoke` aufruft
//! (Gegenstück: `src/lib/platform/desktop.ts`).

use std::collections::HashMap;
use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{AppHandle, Manager, State};
use tauri_plugin_opener::OpenerExt;

use crate::archive::{self, ArchiveOptions, BackupEntry};
use crate::files::{self, stamp_of};
use crate::media_move::{self, Move, MoveError};
use crate::media_scan;
use crate::AppState;

/// Fehler, wie ihn das Frontend als `CmdError` erhält. `code` benennt die
/// Meldung sprachunabhängig (das Frontend übersetzt sie), `message` ist die
/// deutsche Fassung als Rückfall. `detail` ergänzt den Code: bei Ein-/Ausgabe
/// `notFound`, `permissionDenied` oder der Text des Betriebssystems, sonst
/// z. B. die Dateiendung oder der HTTP-Status.
#[derive(Debug, Serialize)]
pub struct CmdError {
    kind: &'static str,
    code: &'static str,
    message: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    detail: Option<String>,
}

impl CmdError {
    pub(crate) fn new(kind: &'static str, code: &'static str, message: impl Into<String>) -> Self {
        Self { kind, code, message: message.into(), detail: None }
    }
    fn with_detail(mut self, detail: impl Into<String>) -> Self {
        self.detail = Some(detail.into());
        self
    }
    fn io(code: &'static str, context: &str, e: std::io::Error) -> Self {
        let (detail, text) = match e.kind() {
            ErrorKind::NotFound => ("notFound".to_string(), "Datei nicht gefunden".to_string()),
            ErrorKind::PermissionDenied => ("permissionDenied".to_string(), "keine Berechtigung".to_string()),
            _ => (e.to_string(), e.to_string()),
        };
        Self::new("io", code, format!("{context}: {text}")).with_detail(detail)
    }
}

pub(crate) type CmdResult<T> = Result<T, CmdError>;

/// Höchstgröße der Einstellungs-Begleitdatei.
const MAX_SETTINGS: usize = 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OpenedFile {
    path: String,
    name: String,
    text: String,
    stamp: String,
}

fn ged_dir(ged_path: &Path) -> CmdResult<PathBuf> {
    let dir = ged_path
        .parent()
        .filter(|d| !d.as_os_str().is_empty())
        .unwrap_or(Path::new("."));
    fs::canonicalize(dir).map_err(|e| CmdError::io("dirUnreadable", "Ordner der Datei nicht lesbar", e))
}

/// Liest eine GEDCOM-Datei byte-genau (ein BOM bleibt als U+FEFF im Text,
/// damit der Round-Trip unverändert bleibt) und merkt sich ihren Ordner als
/// Wurzel für `gedmedia:`.
#[tauri::command]
pub fn open_gedcom(path: String, state: State<'_, AppState>) -> CmdResult<OpenedFile> {
    let p = PathBuf::from(&path);
    let bytes = fs::read(&p).map_err(|e| CmdError::io("readFailed", "Datei konnte nicht gelesen werden", e))?;
    let stamp = stamp_of(&bytes);
    let text = String::from_utf8(bytes).map_err(|_| {
        CmdError::new(
            "encoding",
            "notUtf8",
            "Die Datei ist nicht UTF-8-kodiert. Bitte als UTF-8 exportieren (GEDCOM „1 CHAR UTF-8“).",
        )
    })?;
    *state.media_root.lock().unwrap() = Some(ged_dir(&p)?);
    let name = p.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    Ok(OpenedFile { path, name, text, stamp })
}

/// Liefert die Rohbytes einer GEDCOM-Datei, die nicht UTF-8-kodiert ist
/// (ANSEL, ANSI, UTF-16 …); das Frontend wandelt sie um. Merkt sich wie
/// `open_gedcom` den Ordner als Wurzel für `gedmedia:`.
#[tauri::command]
pub fn read_gedcom_raw(path: String, state: State<'_, AppState>) -> CmdResult<tauri::ipc::Response> {
    let p = PathBuf::from(&path);
    let bytes = fs::read(&p).map_err(|e| CmdError::io("readFailed", "Datei konnte nicht gelesen werden", e))?;
    *state.media_root.lock().unwrap() = Some(ged_dir(&p)?);
    Ok(tauri::ipc::Response::new(bytes))
}

/// Liest ein Foto (relativer GEDCOM-FILE-Wert) aus dem Ordner der geöffneten
/// Datei – wie das Protokoll `gedmedia:`, aber als Bytes für das Frontend
/// (Porträts zuschneiden, Familienchronik, Änderungspakete, GEDZIP). Ein
/// `fetch` auf `gedmedia:` scheitert an CSP und CORS der WebViews.
#[tauri::command]
pub fn read_media(rel: String, state: State<'_, AppState>) -> CmdResult<tauri::ipc::Response> {
    let root = state.media_root.lock().unwrap().clone();
    let path = root
        .and_then(|r| files::resolve_inside(&r, &rel))
        .ok_or_else(|| CmdError::new("io", "readFailed", "Datei nicht gefunden").with_detail("notFound"))?;
    let bytes = fs::read(&path).map_err(|e| CmdError::io("readFailed", "Datei konnte nicht gelesen werden", e))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Ergebnis von `save_gedcom`.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SaveResult {
    /// Neuer Fingerabdruck (Konflikterkennung).
    stamp: String,
    /// Name der Kopie im Archiv, falls vorher gesichert wurde.
    #[serde(skip_serializing_if = "Option::is_none")]
    backup: Option<String>,
}

/// Datei mit dem Zustand „zuletzt von Stemmly geschrieben“ (Archiv-Regel
/// „von außen geändert“). Fehlt der Datenordner, wird die Regel übergangen.
fn written_state(app: &AppHandle) -> Option<PathBuf> {
    app.path().app_data_dir().ok().map(|d| d.join("backups-written.json"))
}

fn backup_error(e: std::io::Error) -> CmdError {
    let detail = match e.kind() {
        ErrorKind::PermissionDenied => "permissionDenied".to_string(),
        _ => e.to_string(),
    };
    CmdError::new("backup", "backupFailed", format!("Sicherungskopie fehlgeschlagen: {e}")).with_detail(detail)
}

/// Sichert `on_disk` ins Archiv, wenn die Regeln es verlangen (siehe
/// `archive::needs_backup`), und dünnt danach aus. Gleicht der Inhalt der
/// neuesten Kopie, entsteht keine neue (außer einer geschützten).
fn archive_before_write(
    p: &Path,
    on_disk: &[u8],
    opts: &ArchiveOptions,
    conflict_overwrite: bool,
    state_file: Option<&Path>,
) -> Result<Option<String>, std::io::Error> {
    let entries = archive::list(p)?;
    let newest = entries.first();
    let disk_hash = archive::fnv64(on_disk);
    let last = state_file.and_then(|f| archive::last_written(f, &p.to_string_lossy()));
    if !archive::needs_backup(opts, conflict_overwrite, newest, &disk_hash, last.as_deref()) {
        return Ok(None);
    }
    if let Some(n) = newest {
        let same = fs::read(archive::archive_dir(p).join(&n.name)).is_ok_and(|b| b == on_disk);
        if same && (n.keep || !opts.keep) {
            return Ok(None);
        }
    }
    let name = archive::create(p, on_disk, &opts.now, opts.keep)?;
    archive::prune(p)?;
    Ok(Some(name))
}

/// Speichert atomar. Mit `expected_stamp` wird vorher geprüft, ob die Datei
/// seit dem Öffnen/letzten Speichern extern geändert wurde (→ `conflict`).
/// Vorher sichert `archive` den Stand auf der Platte nach `Stemmly-Backups/`
/// (Fehler → `backup`; das Frontend fragt dann, ob ohne Sicherung
/// gespeichert werden soll).
#[tauri::command]
pub fn save_gedcom(app: AppHandle, path: String, text: String, expected_stamp: Option<String>, archive: ArchiveOptions) -> CmdResult<SaveResult> {
    if !archive::valid_now(&archive.now) {
        return Err(CmdError::new("invalid", "invalidTimestamp", "Zeitstempel ungültig"));
    }
    let p = PathBuf::from(&path);
    let on_disk = match fs::read(&p) {
        Ok(b) => Some(b),
        Err(e) if e.kind() == ErrorKind::NotFound => None,
        Err(e) => return Err(CmdError::io("checkFailed", "Datei konnte nicht geprüft werden", e)),
    };
    if let (Some(expected), Some(current)) = (&expected_stamp, &on_disk) {
        if stamp_of(current) != *expected {
            return Err(CmdError::new("conflict", "changedOutside", "Die Datei wurde außerhalb der App geändert."));
        }
    }
    let state_file = written_state(&app);
    // Bei einem Konflikt-Überschreiben (ohne Prüfung) immer sichern.
    let backup = match &on_disk {
        Some(bytes) => archive_before_write(&p, bytes, &archive, expected_stamp.is_none(), state_file.as_deref()).map_err(backup_error)?,
        None => None,
    };
    files::write_atomic(&p, text.as_bytes()).map_err(|e| CmdError::io("saveFailed", "Speichern fehlgeschlagen", e))?;
    if let Some(f) = &state_file {
        // Nur ein Hilfszustand: ein Fehler hier darf das Speichern nicht scheitern lassen
        let _ = archive::remember_written(f, &path, &archive::fnv64(text.as_bytes()));
    }
    Ok(SaveResult { stamp: stamp_of(text.as_bytes()), backup })
}

/// Kopien im Archiv einer `.ged`-Datei, die neueste zuerst.
#[tauri::command]
pub fn list_backups(path: String) -> CmdResult<Vec<BackupEntry>> {
    archive::list(Path::new(&path)).map_err(|e| CmdError::io("backupListFailed", "Sicherungen konnten nicht gelesen werden", e))
}

fn backup_file(path: &str, name: &str) -> CmdResult<PathBuf> {
    archive::entry_path(Path::new(path), name).ok_or_else(|| CmdError::new("invalid", "backupUnknown", "Unbekannte Sicherung"))
}

/// Inhalt einer Kopie als Rohbytes (das Frontend wandelt die Kodierung um).
#[tauri::command]
pub fn read_backup(path: String, name: String) -> CmdResult<tauri::ipc::Response> {
    let bytes = fs::read(backup_file(&path, &name)?).map_err(|e| CmdError::io("readFailed", "Datei konnte nicht gelesen werden", e))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Stellt eine Kopie wieder her: der aktuelle Stand wird vorher geschützt
/// gesichert, dann ersetzt die Kopie die Datei. Liefert den neuen
/// Fingerabdruck.
#[tauri::command]
pub fn restore_backup(app: AppHandle, path: String, name: String, now: String) -> CmdResult<String> {
    if !archive::valid_now(&now) {
        return Err(CmdError::new("invalid", "invalidTimestamp", "Zeitstempel ungültig"));
    }
    let p = PathBuf::from(&path);
    let bytes = fs::read(backup_file(&path, &name)?).map_err(|e| CmdError::io("readFailed", "Datei konnte nicht gelesen werden", e))?;
    match fs::read(&p) {
        Ok(current) => {
            archive::create(&p, &current, &now, true).map_err(backup_error)?;
        }
        Err(e) if e.kind() == ErrorKind::NotFound => {}
        Err(e) => return Err(CmdError::io("checkFailed", "Datei konnte nicht geprüft werden", e)),
    }
    files::write_atomic(&p, &bytes).map_err(|e| CmdError::io("saveFailed", "Speichern fehlgeschlagen", e))?;
    if let Some(f) = written_state(&app) {
        let _ = archive::remember_written(&f, &path, &archive::fnv64(&bytes));
    }
    Ok(stamp_of(&bytes))
}

/// Löscht alle Kopien einer Datei (auch geschützte); liefert ihre Zahl.
#[tauri::command]
pub fn delete_backups(path: String) -> CmdResult<usize> {
    archive::delete_all(Path::new(&path)).map_err(|e| CmdError::io("backupDeleteFailed", "Sicherungen konnten nicht gelöscht werden", e))
}

/// Archivordner einer Datei (zum Zeigen im Dateimanager).
#[tauri::command]
pub fn backup_dir(path: String) -> String {
    archive::archive_dir(Path::new(&path)).to_string_lossy().to_string()
}

/// Aktueller Fingerabdruck (None, falls die Datei nicht existiert).
#[tauri::command]
pub fn file_stamp(path: String) -> CmdResult<Option<String>> {
    match fs::read(&path) {
        Ok(b) => Ok(Some(stamp_of(&b))),
        Err(e) if e.kind() == ErrorKind::NotFound => Ok(None),
        Err(e) => Err(CmdError::io("checkFailed", "Datei konnte nicht geprüft werden", e)),
    }
}

fn media_dir(ged_path: &str) -> CmdResult<PathBuf> {
    let dir = ged_dir(Path::new(ged_path))?.join("medien");
    fs::create_dir_all(&dir).map_err(|e| CmdError::io("mediaDirFailed", "Ordner medien/ konnte nicht angelegt werden", e))?;
    Ok(dir)
}

fn check_media_type(path: &Path) -> CmdResult<()> {
    if files::is_media(path) {
        return Ok(());
    }
    let ext = files::extension_of(path);
    Err(CmdError::new("invalid", "unsupportedFileType", format!("Dateityp .{ext} wird nicht unterstützt.")).with_detail(ext))
}

fn wrong_content() -> CmdError {
    CmdError::new("invalid", "notPdf", "Die Datei ist kein PDF, obwohl ihr Name auf .pdf endet.")
}

/// Öffnet ein Foto oder Dokument des geöffneten Stammbaums im
/// Standardprogramm. Nur Dateien im Ordner des Stammbaums und nur bekannte
/// Dateitypen; bei PDF muss auch der Inhalt passen.
#[tauri::command]
pub fn open_media(app: AppHandle, state: State<'_, AppState>, rel: String) -> CmdResult<()> {
    let root = state.media_root.lock().unwrap().clone();
    let path = openable_media(root.as_deref(), &rel)?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|e| CmdError::new("io", "openFailed", e.to_string()))
}

fn openable_media(root: Option<&Path>, rel: &str) -> CmdResult<PathBuf> {
    let path = root
        .and_then(|r| files::resolve_inside(r, rel))
        .filter(|p| p.is_file())
        .ok_or_else(|| CmdError::new("io", "readFailed", "Datei nicht gefunden").with_detail("notFound"))?;
    check_media_type(&path)?;
    if !files::file_content_matches(&path).map_err(|e| CmdError::io("readFailed", "Datei konnte nicht gelesen werden", e))? {
        return Err(wrong_content());
    }
    Ok(path)
}

fn move_error(e: MoveError) -> CmdError {
    match e {
        MoveError::Target(p) => CmdError::new("invalid", "mediaTargetInvalid", format!("Dieser Ort ist nicht möglich: {p}")).with_detail(p),
        MoveError::Exists(p) => CmdError::new("invalid", "mediaTargetExists", format!("Dort liegt schon eine Datei: {p}")).with_detail(p),
        MoveError::Missing(p) => CmdError::new("io", "mediaMissing", format!("Datei nicht gefunden: {p}")).with_detail(p),
        MoveError::Differs(p) => CmdError::new("io", "mediaCopyDiffers", format!("Die Kopie stimmt nicht mit dem Original überein: {p}")).with_detail(p),
        MoveError::Io(p, kind, text) => {
            let reason = match kind {
                ErrorKind::PermissionDenied => "keine Berechtigung".to_string(),
                _ => text,
            };
            CmdError::new("io", "mediaMoveFailed", format!("{p}: {reason}")).with_detail(format!("{p}: {reason}"))
        }
    }
}

/// Kopiert ein Foto oder Dokument in den Ordner `medien` und liefert den
/// relativen GEDCOM-Pfad. Mit `target` (`medien/<ordner>/<name>`) genau
/// dorthin, sonst direkt nach `medien/` unter eindeutigem, bereinigtem Namen.
#[tauri::command]
pub fn import_media(ged_path: String, source: String, target: Option<String>) -> CmdResult<String> {
    let src = Path::new(&source);
    check_media_type(src)?;
    if !files::file_content_matches(src).map_err(|e| CmdError::io("imageCopyFailed", "Datei konnte nicht kopiert werden", e))? {
        return Err(wrong_content());
    }
    if let Some(rel) = target {
        let root = ged_dir(Path::new(&ged_path))?;
        if (files::extension_of(Path::new(&rel)) == "pdf") != (files::extension_of(src) == "pdf") {
            return Err(move_error(MoveError::Target(rel)));
        }
        let dst = media_move::prepare_target(&root, &rel, false).map_err(move_error)?;
        media_move::copy_new(src, &dst, &rel).map_err(move_error)?;
        return Ok(rel);
    }
    let dir = media_dir(&ged_path)?;
    let original = src.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let name = files::unique_name(&dir, &files::sanitize_file_name(&original));
    fs::copy(src, dir.join(&name)).map_err(|e| CmdError::io("imageCopyFailed", "Bild konnte nicht kopiert werden", e))?;
    Ok(format!("medien/{name}"))
}

/// Medien sortieren, Schritt 1: Kopien am neuen Ort anlegen und vergleichen.
#[tauri::command]
pub async fn media_copy(ged_path: String, moves: Vec<Move>, undo: bool) -> CmdResult<()> {
    media_move::copy_all(&ged_dir(Path::new(&ged_path))?, &moves, undo).map_err(move_error)
}

/// Nimmt die Kopien aus Schritt 1 zurück (Stammbaum nicht gespeichert).
#[tauri::command]
pub async fn media_discard(ged_path: String, moves: Vec<Move>) -> CmdResult<()> {
    media_move::discard(&ged_dir(Path::new(&ged_path))?, &moves);
    Ok(())
}

/// Schritt 3, nach dem Speichern: Protokoll schreiben, alte Dateien entfernen.
#[tauri::command]
pub async fn media_finish(ged_path: String, moves: Vec<Move>, time: String, undo: bool) -> CmdResult<media_move::Finished> {
    let valid = time.len() == 19 && time.bytes().all(|b| b.is_ascii_digit() || matches!(b, b'-' | b':' | b'T'));
    if !valid {
        return Err(CmdError::new("invalid", "invalidTimestamp", "Zeitstempel ungültig"));
    }
    media_move::finish(&ged_dir(Path::new(&ged_path))?, &moves, &time, undo).map_err(move_error)
}

/// Umfeld für „Medien sortieren…“.
#[derive(Serialize)]
pub struct MediaFolderInfo {
    /// Inhalt von `medien/umbenennungen.csv`.
    log: Option<String>,
    /// Weitere `.ged`-Dateien im selben Ordner.
    trees: Vec<String>,
    /// Länge des Ordnerpfads (Grenze für Dateinamen unter Windows).
    base: usize,
}

#[tauri::command]
pub async fn media_folder_info(ged_path: String) -> CmdResult<MediaFolderInfo> {
    let p = Path::new(&ged_path);
    let root = ged_dir(p)?;
    Ok(MediaFolderInfo { log: media_move::read_log(&root), trees: media_move::other_trees(&root, p), base: root.to_string_lossy().chars().count() })
}

/// Ergebnis von `scan_media`.
#[derive(Serialize)]
pub struct MediaScan {
    /// Zustand je Verweis in Reihenfolge der Anfrage: `ok`, `outside`, `missing`.
    status: Vec<String>,
    /// Bilder im Ordner `medien` als `medien/…`.
    files: Vec<String>,
}

/// Fotos prüfen: Zustand der Verweise (relative Pfade und lokale absolute
/// Pfade; Internetadressen schickt das Frontend nicht) und Bilder im Ordner
/// `medien`. Liest nur.
#[tauri::command]
pub async fn scan_media(ged_path: String, refs: Vec<String>) -> CmdResult<MediaScan> {
    let root = ged_dir(Path::new(&ged_path))?;
    let status = refs.iter().map(|r| media_scan::ref_status(&root, r).to_string()).collect();
    Ok(MediaScan { status, files: media_scan::media_files(&root) })
}

/// Sucht in einem gewählten Ordner (mit Unterordnern) Bilder mit den
/// angegebenen Dateinamen; liefert Name (Kleinbuchstaben) → voller Pfad.
#[tauri::command]
pub async fn find_media_files(dir: String, names: Vec<String>) -> CmdResult<HashMap<String, String>> {
    let found = media_scan::find_by_name(Path::new(&dir), &names);
    Ok(found.into_iter().map(|(k, v)| (k, v.to_string_lossy().to_string())).collect())
}

/// Höchstgröße eines Änderungspakets (.stemmly) bzw. einer GEDZIP-Datei (.gdz);
/// das Frontend prüft den Inhalt.
const MAX_PACKAGE: u64 = 500 * 1024 * 1024;

/// Liest ein Änderungspaket des Familien-Austauschs (`.stemmly`) oder eine
/// GEDZIP-Datei (`.gdz`) als Rohbytes. Der Ordner der Datei wird **nicht** zur
/// Medienwurzel.
#[tauri::command]
pub fn read_package(path: String) -> CmdResult<tauri::ipc::Response> {
    let p = Path::new(&path);
    if !files::has_extension(p, files::PACKAGE_EXTENSION) && !files::has_extension(p, files::GEDZIP_EXTENSION) {
        let ext = p.extension().map(|e| e.to_string_lossy().to_string()).unwrap_or_default();
        return Err(CmdError::new("invalid", "unsupportedFileType", format!("Dateityp .{ext} wird nicht unterstützt.")).with_detail(ext));
    }
    let size = fs::metadata(p).map_err(|e| CmdError::io("readFailed", "Datei konnte nicht gelesen werden", e))?.len();
    if size > MAX_PACKAGE {
        return Err(CmdError::new("invalid", "packageTooLarge", "Das Paket ist zu groß."));
    }
    let bytes = fs::read(p).map_err(|e| CmdError::io("readFailed", "Datei konnte nicht gelesen werden", e))?;
    Ok(tauri::ipc::Response::new(bytes))
}

/// Speichert ein Bild aus einem Änderungspaket nach `<ged-ordner>/medien/`
/// (eindeutiger, bereinigter Name) und liefert den relativen GEDCOM-Pfad.
/// Die Bytes kommen als roher IPC-Body, Stammbaum-Pfad und Name als Header.
#[tauri::command]
pub fn import_media_bytes(request: tauri::ipc::Request<'_>) -> CmdResult<String> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err(CmdError::new("invalid", "binaryExpected", "Binärdaten erwartet"));
    };
    let header = |name: &str| {
        request
            .headers()
            .get(name)
            .and_then(|v| v.to_str().ok())
            .map(|p| percent_encoding::percent_decode_str(p).decode_utf8_lossy().to_string())
            .filter(|p| !p.is_empty())
            .ok_or_else(|| CmdError::new("invalid", "targetMissing", "Zielpfad fehlt"))
    };
    save_media_bytes(&header("x-ged-path")?, &header("x-name")?, bytes)
}

fn save_media_bytes(ged_path: &str, original: &str, bytes: &[u8]) -> CmdResult<String> {
    // nur der Dateiname zählt: Pfadanteile aus dem Paket werden verworfen
    let base = original.rsplit(['/', '\\']).next().unwrap_or_default();
    check_media_type(Path::new(base))?;
    if !files::content_matches(Path::new(base), bytes) {
        return Err(wrong_content());
    }
    let dir = media_dir(ged_path)?;
    let name = files::unique_name(&dir, &files::sanitize_file_name(base));
    files::write_atomic(&dir.join(&name), bytes).map_err(|e| CmdError::io("imageSaveFailed", "Bild konnte nicht gespeichert werden", e))?;
    Ok(format!("medien/{name}"))
}

/// Legt heruntergeladene Bytes unter `name` in `dir` ab. Liegt dort schon
/// eine Datei gleichen Namens mit demselben Inhalt, wird sie wiederverwendet
/// (z. B. beim erneuten Versuch); mit anderem Inhalt bekommt die neue Datei
/// einen eigenen Namen – zwei Adressen wie `…/image?id=1` und `…/image?id=2`
/// dürfen nicht auf dasselbe Bild zeigen.
fn place_download(dir: &Path, name: &str, bytes: &[u8]) -> std::io::Result<String> {
    let existing = dir.join(name);
    if existing.exists() {
        if fs::read(&existing).is_ok_and(|b| b == bytes) {
            return Ok(name.to_string());
        }
        let unique = files::unique_name(dir, name);
        files::write_atomic(&dir.join(&unique), bytes)?;
        return Ok(unique);
    }
    files::write_atomic(&existing, bytes)?;
    Ok(name.to_string())
}

/// Lädt eine entfernte Bild-URL nach `<ged-ordner>/medien/` und liefert den
/// relativen GEDCOM-Pfad (siehe `place_download`).
#[tauri::command]
pub async fn download_media(ged_path: String, url: String) -> CmdResult<String> {
    let parsed = reqwest::Url::parse(&url).map_err(|_| CmdError::new("invalid", "invalidUrl", "Ungültige URL"))?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err(CmdError::new("invalid", "onlyHttp", "Nur http(s)-URLs werden unterstützt."));
    }
    let raw_name = parsed.path_segments().and_then(|mut s| s.next_back()).unwrap_or("");
    let mut name = files::sanitize_file_name(raw_name);
    if !name.contains('.') {
        name.push_str(".jpg");
    }
    let dir = media_dir(&ged_path)?;
    let res = reqwest::get(parsed).await.map_err(|e| CmdError::new("http", "downloadFailed", e.to_string()).with_detail(e.to_string()))?;
    if !res.status().is_success() {
        return Err(CmdError::new("http", "httpStatus", format!("HTTP {}", res.status().as_u16())).with_detail(res.status().as_u16().to_string()));
    }
    let bytes = res.bytes().await.map_err(|e| CmdError::new("http", "downloadFailed", e.to_string()).with_detail(e.to_string()))?;
    let name = place_download(&dir, &name, &bytes).map_err(|e| CmdError::io("imageSaveFailed", "Bild konnte nicht gespeichert werden", e))?;
    Ok(format!("medien/{name}"))
}

/// Schreibt eine Textdatei (Pfad aus dem Speichern-Dialog, z. B. SVG-Export).
#[tauri::command]
pub fn write_text_file(path: String, text: String) -> CmdResult<()> {
    files::write_atomic(Path::new(&path), text.as_bytes()).map_err(|e| CmdError::io("writeFailed", "Datei konnte nicht geschrieben werden", e))
}

/// Schreibt eine Binärdatei (z. B. PDF-Export). Die Bytes kommen als roher
/// IPC-Body, der Zielpfad (aus dem Speichern-Dialog) URL-kodiert im Header
/// `x-path`.
#[tauri::command]
pub fn write_binary_file(request: tauri::ipc::Request<'_>) -> CmdResult<()> {
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err(CmdError::new("invalid", "binaryExpected", "Binärdaten erwartet"));
    };
    let path = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .map(|p| percent_encoding::percent_decode_str(p).decode_utf8_lossy().to_string())
        .filter(|p| !p.is_empty())
        .ok_or_else(|| CmdError::new("invalid", "targetMissing", "Zielpfad fehlt"))?;
    files::write_atomic(Path::new(&path), bytes).map_err(|e| CmdError::io("writeFailed", "Datei konnte nicht geschrieben werden", e))
}

fn settings_file(ged_path: &str) -> CmdResult<PathBuf> {
    let p = Path::new(ged_path);
    if !files::has_ged_extension(p) {
        return Err(CmdError::new("invalid", "settingsOnlyGed", "Einstellungen gibt es nur zu .ged-Dateien."));
    }
    Ok(files::settings_path(p))
}

/// Liest die Baum-Einstellungen neben der .ged-Datei (None, wenn keine da
/// sind). Fehlt `<datei>.ged.stemmly.json`, gilt die frühere
/// `<datei>.ged.stammbaum.json`; geschrieben wird nur noch der neue Name.
#[tauri::command]
pub fn read_settings(ged_path: String) -> CmdResult<Option<String>> {
    let current = settings_file(&ged_path)?;
    for path in [current, files::legacy_settings_path(Path::new(&ged_path))] {
        match fs::read_to_string(&path) {
            Ok(text) => return Ok(Some(text)),
            Err(e) if e.kind() == ErrorKind::NotFound => continue,
            Err(e) => return Err(CmdError::io("settingsReadFailed", "Einstellungen konnten nicht gelesen werden", e)),
        }
    }
    Ok(None)
}

/// Schreibt die Baum-Einstellungen atomar neben die .ged-Datei.
#[tauri::command]
pub fn write_settings(ged_path: String, text: String) -> CmdResult<()> {
    if text.len() > MAX_SETTINGS {
        return Err(CmdError::new("invalid", "settingsTooLarge", "Einstellungen sind zu groß."));
    }
    files::write_atomic(&settings_file(&ged_path)?, text.as_bytes())
        .map_err(|e| CmdError::io("settingsSaveFailed", "Einstellungen konnten nicht gespeichert werden", e))
}

/// Beim Start übergebene .ged-Datei (einmalig; danach None).
/// Dateiname der mitgelieferten Beispiel-Familie (erfundene Daten).
const SAMPLE_FILE: &str = "musterfamilie.ged";

/// Legt die mitgelieferte Beispiel-Familie samt Fotos im Datenordner der App
/// ab — nur beim ersten Mal, damit eigene Versuche darin erhalten bleiben —
/// und liefert den Pfad der .ged-Datei.
#[tauri::command]
pub fn install_sample(app: AppHandle) -> CmdResult<String> {
    let missing = |e: tauri::Error| CmdError::new("io", "sampleMissing", format!("Beispiel-Familie nicht gefunden: {e}"));
    let source = app.path().resource_dir().map_err(missing)?.join("sample");
    let target = app.path().app_data_dir().map_err(missing)?.join("sample");
    install_sample_dir(&source, &target)
}

fn install_sample_dir(source: &Path, target: &Path) -> CmdResult<String> {
    if !source.join(SAMPLE_FILE).is_file() {
        return Err(CmdError::new("io", "sampleMissing", "Beispiel-Familie nicht gefunden"));
    }
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent).map_err(|e| CmdError::io("sampleCopyFailed", "Beispiel-Familie konnte nicht angelegt werden", e))?;
    }
    // unvollständigen Ordner (ohne die Datei) ersetzen
    if target.exists() && !target.join(SAMPLE_FILE).is_file() {
        fs::remove_dir_all(target).map_err(|e| CmdError::io("sampleCopyFailed", "Beispiel-Familie konnte nicht angelegt werden", e))?;
    }
    files::migrate_dir(source, target)
        .map_err(|e| CmdError::io("sampleCopyFailed", "Beispiel-Familie konnte nicht angelegt werden", e))?;
    Ok(target.join(SAMPLE_FILE).to_string_lossy().to_string())
}

#[tauri::command]
pub fn startup_file(state: State<'_, AppState>) -> Option<String> {
    state.startup_file.lock().unwrap().take().map(|p| p.to_string_lossy().to_string())
}

#[cfg(test)]
mod settings_tests {
    use super::*;

    #[test]
    fn reads_legacy_settings_and_writes_new_name() {
        let dir = tempfile::tempdir().unwrap();
        let ged = dir.path().join("baum.ged");
        fs::write(&ged, "0 HEAD\n0 TRLR\n").unwrap();
        let ged_str = ged.to_string_lossy().to_string();

        assert_eq!(read_settings(ged_str.clone()).unwrap(), None);

        // Begleitdatei aus der Zeit vor Stemmly wird gelesen …
        fs::write(dir.path().join("baum.ged.stammbaum.json"), r#"{"schema":1,"alt":true}"#).unwrap();
        assert_eq!(read_settings(ged_str.clone()).unwrap().as_deref(), Some(r#"{"schema":1,"alt":true}"#));

        // … geschrieben wird unter dem neuen Namen, der danach Vorrang hat.
        write_settings(ged_str.clone(), r#"{"schema":1}"#.into()).unwrap();
        assert!(dir.path().join("baum.ged.stemmly.json").exists());
        assert_eq!(read_settings(ged_str).unwrap().as_deref(), Some(r#"{"schema":1}"#));
        // Die alte Datei bleibt unangetastet.
        assert_eq!(fs::read_to_string(dir.path().join("baum.ged.stammbaum.json")).unwrap(), r#"{"schema":1,"alt":true}"#);
    }
}

#[cfg(test)]
mod sample_tests {
    use super::*;

    fn sample_source(dir: &Path) -> PathBuf {
        let source = dir.join("resources").join("sample");
        fs::create_dir_all(source.join("medien").join("musterfamilie")).unwrap();
        fs::write(source.join(SAMPLE_FILE), "0 HEAD\n0 TRLR\n").unwrap();
        fs::write(source.join("medien").join("musterfamilie").join("foto.png"), [1u8, 2, 3]).unwrap();
        source
    }

    #[test]
    fn beispiel_wird_samt_fotos_angelegt() {
        let dir = tempfile::tempdir().unwrap();
        let source = sample_source(dir.path());
        let target = dir.path().join("daten").join("sample");
        let path = install_sample_dir(&source, &target).unwrap();
        assert_eq!(PathBuf::from(&path), target.join(SAMPLE_FILE));
        assert!(target.join("medien").join("musterfamilie").join("foto.png").is_file());
    }

    #[test]
    fn eigene_aenderungen_am_beispiel_bleiben() {
        let dir = tempfile::tempdir().unwrap();
        let source = sample_source(dir.path());
        let target = dir.path().join("sample");
        install_sample_dir(&source, &target).unwrap();
        fs::write(target.join(SAMPLE_FILE), "geändert").unwrap();
        install_sample_dir(&source, &target).unwrap();
        assert_eq!(fs::read_to_string(target.join(SAMPLE_FILE)).unwrap(), "geändert");
    }

    #[test]
    fn unvollstaendiger_ordner_wird_ersetzt() {
        let dir = tempfile::tempdir().unwrap();
        let source = sample_source(dir.path());
        let target = dir.path().join("sample");
        fs::create_dir_all(&target).unwrap();
        let path = install_sample_dir(&source, &target).unwrap();
        assert!(PathBuf::from(path).is_file());
    }

    #[test]
    fn fehlende_quelle_meldet_fehler() {
        let dir = tempfile::tempdir().unwrap();
        let err = install_sample_dir(&dir.path().join("fehlt"), &dir.path().join("sample")).unwrap_err();
        assert_eq!(err.code, "sampleMissing");
    }
}

#[cfg(test)]
mod exchange_tests {
    use super::*;

    #[test]
    fn paketbild_landet_bereinigt_im_medienordner() {
        let dir = tempfile::tempdir().unwrap();
        let ged = dir.path().join("baum.ged");
        fs::write(&ged, "0 HEAD\n0 TRLR\n").unwrap();
        let ged = ged.to_string_lossy().to_string();
        let first = save_media_bytes(&ged, "media/0001-Oma 1950.JPG", &[1, 2, 3]).unwrap();
        assert_eq!(first, "medien/0001-Oma_1950.JPG");
        // gleicher Name: nichts wird überschrieben
        let second = save_media_bytes(&ged, "0001-Oma 1950.JPG", &[4]).unwrap();
        assert_eq!(second, "medien/0001-Oma_1950-1.JPG");
        assert_eq!(fs::read(dir.path().join(&first)).unwrap(), vec![1, 2, 3]);
    }

    #[test]
    fn paketbild_bleibt_im_medienordner_und_ist_ein_bild() {
        let dir = tempfile::tempdir().unwrap();
        let ged = dir.path().join("baum.ged");
        fs::write(&ged, "0 HEAD\n0 TRLR\n").unwrap();
        let ged = ged.to_string_lossy().to_string();
        let path = save_media_bytes(&ged, "../../ausbruch.png", &[1]).unwrap();
        assert_eq!(path, "medien/ausbruch.png");
        assert!(dir.path().join("medien").join("ausbruch.png").is_file());
        assert_eq!(save_media_bytes(&ged, "programm.exe", &[1]).unwrap_err().code, "unsupportedFileType");
        assert_eq!(save_media_bytes(&ged, "skript.svg", &[1]).unwrap_err().code, "unsupportedFileType");
    }

    #[test]
    fn nur_pakete_werden_als_paket_gelesen() {
        let dir = tempfile::tempdir().unwrap();
        let other = dir.path().join("geheim.txt");
        fs::write(&other, "x").unwrap();
        assert_eq!(read_package(other.to_string_lossy().to_string()).err().unwrap().code, "unsupportedFileType");
        let missing = dir.path().join("fehlt.stemmly");
        assert_eq!(read_package(missing.to_string_lossy().to_string()).err().unwrap().code, "readFailed");
        let pkg = dir.path().join("fund.STEMMLY");
        fs::write(&pkg, "PK").unwrap();
        assert!(read_package(pkg.to_string_lossy().to_string()).is_ok());
    }
}

#[cfg(test)]
mod download_tests {
    use super::*;

    #[test]
    fn same_name_other_content_gets_own_file() {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path();
        assert_eq!(place_download(dir, "image.jpg", b"eins").unwrap(), "image.jpg");
        // gleicher Inhalt (erneuter Versuch): wiederverwenden
        assert_eq!(place_download(dir, "image.jpg", b"eins").unwrap(), "image.jpg");
        // anderer Inhalt: eigener Name, das erste Bild bleibt unverändert
        assert_eq!(place_download(dir, "image.jpg", b"zwei").unwrap(), "image-1.jpg");
        assert_eq!(fs::read(dir.join("image.jpg")).unwrap(), b"eins");
        assert_eq!(fs::read(dir.join("image-1.jpg")).unwrap(), b"zwei");
    }
}

#[cfg(test)]
mod archive_tests {
    use super::*;

    fn opts(now: &str, force: bool, keep: bool) -> ArchiveOptions {
        ArchiveOptions { mode: "auto".into(), force, keep, now: now.into() }
    }

    #[test]
    fn sichert_einmal_am_tag_und_nicht_doppelt() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("b.ged");
        let state = dir.path().join("state.json");
        // erste Änderung des Tages: Kopie
        let a = archive_before_write(&p, b"v1", &opts("2026-12-20_0900", false, false), false, Some(&state)).unwrap();
        assert!(a.is_some());
        archive::remember_written(&state, &p.to_string_lossy(), &archive::fnv64(b"v2")).unwrap();
        // zweite Änderung am selben Tag: keine Kopie
        assert!(archive_before_write(&p, b"v2", &opts("2026-12-20_1000", false, false), false, Some(&state)).unwrap().is_none());
        // von außen geändert (v3 statt v2): Kopie
        assert!(archive_before_write(&p, b"v3", &opts("2026-12-20_1100", false, false), false, Some(&state)).unwrap().is_some());
        // erzwungen, aber gleicher Inhalt wie die neueste Kopie: keine neue
        assert!(archive_before_write(&p, b"v3", &opts("2026-12-20_1200", true, false), false, Some(&state)).unwrap().is_none());
        // geschützt bei gleichem Inhalt: doch eine (geschützte) Kopie
        let k = archive_before_write(&p, b"v3", &opts("2026-12-20_1300", false, true), false, Some(&state)).unwrap().unwrap();
        assert!(k.ends_with("__keep.ged"));
        // nächster Tag: wieder eine Kopie
        archive::remember_written(&state, &p.to_string_lossy(), &archive::fnv64(b"v4")).unwrap();
        assert!(archive_before_write(&p, b"v4", &opts("2026-12-21_0800", false, false), false, Some(&state)).unwrap().is_some());
        assert_eq!(archive::list(&p).unwrap().len(), 4);
    }

    #[test]
    fn abgeschaltet_nur_beim_ueberschreiben_fremder_aenderungen() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("b.ged");
        let off = ArchiveOptions { mode: "off".into(), force: true, keep: true, now: "2026-12-20_0900".into() };
        assert!(archive_before_write(&p, b"v1", &off, false, None).unwrap().is_none());
        assert!(archive_before_write(&p, b"v1", &off, true, None).unwrap().is_some());
    }

    #[test]
    fn documents_are_checked_by_content_and_folder() {
        let tmp = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(tmp.path()).unwrap();
        let ged = root.join("baum.ged");
        fs::write(&ged, b"0 HEAD\n").unwrap();
        let ged = ged.to_string_lossy().to_string();

        // Bytes aus einem Paket: echtes PDF ja, umbenannte andere Datei nein
        assert_eq!(save_media_bytes(&ged, "Urkunde 1.PDF", b"%PDF-1.4 x").unwrap(), "medien/Urkunde_1.PDF");
        assert_eq!(save_media_bytes(&ged, "falsch.pdf", b"#!/bin/sh").unwrap_err().code, "notPdf");
        assert_eq!(save_media_bytes(&ged, "skript.sh", b"#!/bin/sh").unwrap_err().code, "unsupportedFileType");

        // Kopieren vom Datenträger
        let src = tempfile::tempdir().unwrap();
        fs::write(src.path().join("a.pdf"), b"%PDF-1.7").unwrap();
        fs::write(src.path().join("b.pdf"), b"MZ").unwrap();
        let from = |n: &str| src.path().join(n).to_string_lossy().to_string();
        assert_eq!(import_media(ged.clone(), from("a.pdf"), None).unwrap(), "medien/a.pdf");
        assert_eq!(import_media(ged.clone(), from("b.pdf"), None).unwrap_err().code, "notPdf");

        // Mit Ziel: genau dorthin, nichts überschreiben, nicht aus `medien` heraus
        let to = |rel: &str| import_media(ged.clone(), from("a.pdf"), Some(rel.into()));
        assert_eq!(to("medien/dokumente/brief.pdf").unwrap(), "medien/dokumente/brief.pdf");
        assert_eq!(to("medien/dokumente/brief.pdf").unwrap_err().code, "mediaTargetExists");
        assert_eq!(to("medien/../brief.pdf").unwrap_err().code, "mediaTargetInvalid");
        assert_eq!(to("medien/brief.jpg").unwrap_err().code, "mediaTargetInvalid");

        // Öffnen: nur im Ordner des Stammbaums, nur bekannte Typen mit passendem Inhalt
        fs::write(root.join("medien/start.sh"), b"#!/bin/sh").unwrap();
        fs::write(root.join("medien/getarnt.pdf"), b"#!/bin/sh").unwrap();
        assert!(openable_media(Some(&root), "medien/a.pdf").is_ok());
        assert!(openable_media(None, "medien/a.pdf").is_err());
        assert_eq!(openable_media(Some(&root), "medien/start.sh").unwrap_err().code, "unsupportedFileType");
        assert_eq!(openable_media(Some(&root), "medien/getarnt.pdf").unwrap_err().code, "notPdf");
        assert_eq!(openable_media(Some(&root), "../a.pdf").unwrap_err().code, "readFailed");
        assert_eq!(openable_media(Some(&root), &from("a.pdf")).unwrap_err().code, "readFailed");
    }
}
