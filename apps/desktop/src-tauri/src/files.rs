//! Dateioperationen ohne Tauri-Abhängigkeit (unit-testbar).

use std::collections::hash_map::DefaultHasher;
use std::fs;
use std::hash::{Hash, Hasher};
use std::io::{self, Write};
use std::path::{Component, Path, PathBuf};

/// Fingerabdruck eines Dateiinhalts (Konflikterkennung innerhalb einer
/// Sitzung; nicht kryptografisch, nicht über Programmversionen stabil).
pub fn stamp_of(bytes: &[u8]) -> String {
    let mut h = DefaultHasher::new();
    bytes.hash(&mut h);
    format!("{:016x}-{}", h.finish(), bytes.len())
}

pub fn has_ged_extension(p: &Path) -> bool {
    has_extension(p, "ged")
}

/// Endung der Änderungspakete des Familien-Austauschs.
pub const PACKAGE_EXTENSION: &str = "stemmly";

/// Endung von GEDZIP (Stammbaum und Medien in einer ZIP-Datei, GEDCOM 7).
pub const GEDZIP_EXTENSION: &str = "gdz";

pub fn has_extension(p: &Path, ext: &str) -> bool {
    p.extension().is_some_and(|e| e.eq_ignore_ascii_case(ext))
}

/// Pfad der Sicherungskopie: `stammbaum.ged` → `stammbaum.ged.bak`.
pub fn backup_path(p: &Path) -> PathBuf {
    let mut s = p.as_os_str().to_owned();
    s.push(".bak");
    PathBuf::from(s)
}

/// Nummerierte Sicherung: `stammbaum.ged.bak.2`.
fn numbered_backup(p: &Path, i: usize) -> PathBuf {
    let mut s = backup_path(p).into_os_string();
    s.push(format!(".{i}"));
    PathBuf::from(s)
}

/// Schiebt vorhandene Sicherungen eine Stufe weiter, bevor eine neue `.bak`
/// entsteht: `.bak` → `.bak.1` → … → `.bak.{keep-1}`; die älteste fällt weg.
/// So bleiben insgesamt `keep` Sicherungen (eine pro Sitzung) erhalten.
pub fn rotate_backups(p: &Path, keep: usize) -> io::Result<()> {
    if keep <= 1 {
        return Ok(());
    }
    match fs::remove_file(numbered_backup(p, keep - 1)) {
        Err(e) if e.kind() != io::ErrorKind::NotFound => return Err(e),
        _ => {}
    }
    for i in (1..keep - 1).rev() {
        let from = numbered_backup(p, i);
        if from.exists() {
            fs::rename(&from, numbered_backup(p, i + 1))?;
        }
    }
    let bak = backup_path(p);
    if bak.exists() {
        fs::rename(&bak, numbered_backup(p, 1))?;
    }
    Ok(())
}

/// Begleitdatei mit Baum-Einstellungen: `baum.ged` → `baum.ged.stemmly.json`.
pub fn settings_path(p: &Path) -> PathBuf {
    let mut s = p.as_os_str().to_owned();
    s.push(".stemmly.json");
    PathBuf::from(s)
}

/// Begleitdatei aus der Zeit vor der Umbenennung in Stemmly
/// (`baum.ged.stammbaum.json`). Wird nur noch gelesen, nie geschrieben.
pub fn legacy_settings_path(p: &Path) -> PathBuf {
    let mut s = p.as_os_str().to_owned();
    s.push(".stammbaum.json");
    PathBuf::from(s)
}

/// Kopiert einen Ordner samt Inhalt nach `new`, sofern es `new` noch nicht
/// gibt (z. B. App-Daten der früheren App-Kennung). Der alte Ordner bleibt
/// unverändert. Erst in einen temporären Nachbarordner, dann `rename` — ein
/// Abbruch hinterlässt keinen halb gefüllten Zielordner.
pub fn migrate_dir(old: &Path, new: &Path) -> io::Result<bool> {
    if new.exists() || !old.is_dir() {
        return Ok(false);
    }
    let name = new.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let tmp = new.with_file_name(format!(".{name}.migrating"));
    if tmp.exists() {
        fs::remove_dir_all(&tmp)?;
    }
    let result = copy_dir(old, &tmp).and_then(|_| fs::rename(&tmp, new));
    if result.is_err() {
        let _ = fs::remove_dir_all(&tmp);
    }
    result.map(|_| true)
}

fn copy_dir(from: &Path, to: &Path) -> io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let kind = entry.file_type()?;
        let target = to.join(entry.file_name());
        if kind.is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else if kind.is_file() {
            fs::copy(entry.path(), target)?;
        }
        // Symlinks und Sonderdateien werden bewusst nicht übernommen.
    }
    Ok(())
}

/// Schreibt atomar: erst in eine temporäre Datei im selben Ordner, dann
/// `rename` über das Ziel. Ein Absturz mitten im Schreiben hinterlässt so nie
/// eine halbe .ged-Datei.
pub fn write_atomic(path: &Path, bytes: &[u8]) -> io::Result<()> {
    let dir = path.parent().filter(|d| !d.as_os_str().is_empty()).unwrap_or(Path::new("."));
    let name = path.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    let tmp = dir.join(format!(".{name}.{}.tmp", std::process::id()));
    let result = (|| {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        drop(f);
        // Dateirechte der bestehenden Datei übernehmen.
        if let Ok(meta) = fs::metadata(path) {
            fs::set_permissions(&tmp, meta.permissions())?;
        }
        fs::rename(&tmp, path)
    })();
    if result.is_err() {
        let _ = fs::remove_file(&tmp);
    }
    result
}

/// Dateiname auf sichere Zeichen reduzieren (wie die Web-App: `[^\w.-]` → `_`).
pub fn sanitize_file_name(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || matches!(c, '_' | '.' | '-') { c } else { '_' })
        .collect();
    let cleaned = cleaned.trim_start_matches('.').to_string();
    if cleaned.is_empty() { "bild".to_string() } else { cleaned }
}

/// Freier Dateiname im Ordner: `foto.jpg`, `foto-1.jpg`, `foto-2.jpg`, …
pub fn unique_name(dir: &Path, name: &str) -> String {
    let (base, ext) = match name.rfind('.') {
        Some(i) if i > 0 => (&name[..i], &name[i..]),
        _ => (name, ""),
    };
    let mut candidate = name.to_string();
    let mut i = 1;
    while dir.join(&candidate).exists() {
        candidate = format!("{base}-{i}{ext}");
        i += 1;
    }
    candidate
}

/// Löst einen relativen Medienpfad (GEDCOM-FILE-Wert, `/` oder `\`) sicher
/// innerhalb von `root` auf. `None` bei absoluten Pfaden, `..` oder wenn der
/// aufgelöste Pfad (z. B. über Symlinks) aus `root` herausführt.
pub fn resolve_inside(root: &Path, rel: &str) -> Option<PathBuf> {
    let mut path = root.to_path_buf();
    for part in rel.split(['/', '\\']).filter(|p| !p.is_empty() && *p != ".") {
        let comp = Path::new(part).components().next()?;
        match comp {
            Component::Normal(_) if Path::new(part).components().count() == 1 => path.push(part),
            _ => return None,
        }
    }
    let canonical = fs::canonicalize(&path).ok()?;
    canonical.starts_with(root).then_some(canonical)
}

pub const IMAGE_EXTENSIONS: &[&str] = &["jpg", "jpeg", "png", "gif", "webp", "bmp", "tif", "tiff"];

pub fn mime_for(path: &Path) -> &'static str {
    let ext = path.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "png" => "image/png",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "bmp" => "image/bmp",
        "tif" | "tiff" => "image/tiff",
        "svg" => "image/svg+xml",
        "pdf" => "application/pdf",
        _ => "application/octet-stream",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn stamp_changes_with_content() {
        assert_eq!(stamp_of(b"abc"), stamp_of(b"abc"));
        assert_ne!(stamp_of(b"abc"), stamp_of(b"abd"));
    }

    #[test]
    fn atomic_write_roundtrip_keeps_bom() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("a.ged");
        let text = "\u{FEFF}0 HEAD\r\n0 TRLR\r\n";
        write_atomic(&p, text.as_bytes()).unwrap();
        let bytes = fs::read(&p).unwrap();
        assert_eq!(&bytes[..3], &[0xEF, 0xBB, 0xBF]);
        assert_eq!(String::from_utf8(bytes).unwrap(), text);
        // keine Temp-Dateien übrig
        assert_eq!(fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn backup_name() {
        assert_eq!(backup_path(Path::new("/x/baum.ged")), PathBuf::from("/x/baum.ged.bak"));
    }

    #[test]
    fn settings_name() {
        assert_eq!(settings_path(Path::new("/x/baum.ged")), PathBuf::from("/x/baum.ged.stemmly.json"));
        assert_eq!(legacy_settings_path(Path::new("/x/baum.ged")), PathBuf::from("/x/baum.ged.stammbaum.json"));
    }

    #[test]
    fn migrates_dir_once_and_keeps_old() {
        let dir = tempfile::tempdir().unwrap();
        let old = dir.path().join("local.stammbaum.desktop");
        let new = dir.path().join("app.stemmly.desktop");
        fs::create_dir_all(old.join("localstorage")).unwrap();
        fs::write(old.join("localstorage").join("data.sqlite"), b"recent").unwrap();
        assert!(migrate_dir(&old, &new).unwrap());
        assert_eq!(fs::read(new.join("localstorage").join("data.sqlite")).unwrap(), b"recent");
        assert!(old.join("localstorage").join("data.sqlite").exists());
        // Zweiter Start: nichts mehr zu tun, neue Daten bleiben unberührt
        fs::write(new.join("localstorage").join("data.sqlite"), b"newer").unwrap();
        assert!(!migrate_dir(&old, &new).unwrap());
        assert_eq!(fs::read(new.join("localstorage").join("data.sqlite")).unwrap(), b"newer");
        // Kein alter Ordner: nichts tun
        assert!(!migrate_dir(&dir.path().join("fehlt"), &dir.path().join("neu")).unwrap());
        assert!(!dir.path().join("neu").exists());
    }

    #[test]
    fn rotates_backups() {
        let dir = tempfile::tempdir().unwrap();
        let p = dir.path().join("b.ged");
        // Fünf Sitzungen: jeweils rotieren, dann neue .bak schreiben
        for session in 1..=6 {
            rotate_backups(&p, 4).unwrap();
            fs::write(backup_path(&p), format!("{session}")).unwrap();
        }
        let read = |name: &str| fs::read_to_string(dir.path().join(name)).unwrap();
        assert_eq!(read("b.ged.bak"), "6");
        assert_eq!(read("b.ged.bak.1"), "5");
        assert_eq!(read("b.ged.bak.2"), "4");
        assert_eq!(read("b.ged.bak.3"), "3");
        assert!(!dir.path().join("b.ged.bak.4").exists());
    }

    #[test]
    fn sanitizes_and_uniquifies() {
        assert_eq!(sanitize_file_name("Oma Müller.jpg"), "Oma_M_ller.jpg");
        assert_eq!(sanitize_file_name("../..//x.png"), "_..__x.png");
        let dir = tempfile::tempdir().unwrap();
        fs::write(dir.path().join("f.jpg"), b"1").unwrap();
        fs::write(dir.path().join("f-1.jpg"), b"1").unwrap();
        assert_eq!(unique_name(dir.path(), "f.jpg"), "f-2.jpg");
        assert_eq!(unique_name(dir.path(), "g.jpg"), "g.jpg");
    }

    #[test]
    fn resolve_inside_blocks_traversal() {
        let dir = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(dir.path()).unwrap();
        fs::create_dir(root.join("medien")).unwrap();
        fs::write(root.join("medien").join("a.png"), b"x").unwrap();
        assert!(resolve_inside(&root, "medien/a.png").is_some());
        assert!(resolve_inside(&root, "medien\\a.png").is_some());
        assert!(resolve_inside(&root, "./medien/a.png").is_some());
        assert!(resolve_inside(&root, "../etc/passwd").is_none());
        assert!(resolve_inside(&root, "medien/../../x").is_none());
        assert!(resolve_inside(&root, "medien/fehlt.png").is_none());
    }
}
