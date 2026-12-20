//! Fotos prüfen (PLAN-ERWEITERUNGEN 15): Welche Verweise zeigen auf eine
//! vorhandene Datei, welche Bilder im Ordner `medien` sind nicht verwendet,
//! und wo liegen gleichnamige Dateien in einem gewählten Ordner. Liest nur,
//! verändert nichts.

use std::collections::HashMap;
use std::fs;
use std::path::{Path, PathBuf};

use crate::files;

/// Höchstzahl der Dateien, die eine Suche ansieht (Schutz vor sehr großen Ordnern).
const MAX_ENTRIES: usize = 200_000;

/// Absolute Pfade, auch Windows-Pfade auf anderen Systemen (`C:\…`, `\\server\…`).
fn looks_absolute(r: &str) -> bool {
    let b = r.as_bytes();
    Path::new(r).is_absolute()
        || r.starts_with("\\\\")
        || (b.len() > 2 && b[0].is_ascii_alphabetic() && b[1] == b':' && (b[2] == b'\\' || b[2] == b'/'))
}

/// Zustand eines Verweises: `ok` (Datei im Ordner des Stammbaums), `outside`
/// (Datei existiert, aber außerhalb – kann nicht angezeigt werden), `missing`.
pub fn ref_status(root: &Path, r: &str) -> &'static str {
    let r = r.trim();
    if looks_absolute(r) {
        return if Path::new(r).is_file() { "outside" } else { "missing" };
    }
    match files::resolve_inside(root, r) {
        Some(p) if p.is_file() => "ok",
        _ => "missing",
    }
}

fn is_image(p: &Path) -> bool {
    let ext = p.extension().map(|e| e.to_string_lossy().to_ascii_lowercase()).unwrap_or_default();
    files::IMAGE_EXTENSIONS.contains(&ext.as_str())
}

/// Besucht Dateien unterhalb von `dir` (ohne Verknüpfungen und versteckte
/// Ordner) bis `depth` Ebenen tief; `visit` liefert false zum Abbrechen.
fn walk(dir: &Path, depth: usize, seen: &mut usize, visit: &mut dyn FnMut(&Path) -> bool) -> bool {
    let Ok(entries) = fs::read_dir(dir) else { return true };
    let mut list: Vec<_> = entries.flatten().collect();
    list.sort_by_key(|e| e.file_name());
    for e in list {
        *seen += 1;
        if *seen > MAX_ENTRIES {
            return false;
        }
        let Ok(t) = e.file_type() else { continue };
        let path = e.path();
        if t.is_dir() {
            let hidden = e.file_name().to_string_lossy().starts_with('.');
            if !hidden && depth > 0 && !walk(&path, depth - 1, seen, visit) {
                return false;
            }
        } else if t.is_file() && !visit(&path) {
            return false;
        }
    }
    true
}

/// Bilder im Ordner `medien` neben der Datei, als GEDCOM-Pfade `medien/…`.
pub fn media_files(root: &Path) -> Vec<String> {
    let base = root.join("medien");
    let mut out = Vec::new();
    let mut seen = 0;
    walk(&base, 6, &mut seen, &mut |p| {
        if is_image(p) {
            if let Ok(rel) = p.strip_prefix(root) {
                let parts: Vec<String> = rel.components().map(|c| c.as_os_str().to_string_lossy().to_string()).collect();
                out.push(parts.join("/"));
            }
        }
        true
    });
    out
}

/// Sucht unterhalb von `dir` Bilder mit den gesuchten Namen (ohne Groß-/
/// Kleinschreibung); je Name zählt der erste Fund. Schlüssel: Name in
/// Kleinbuchstaben.
pub fn find_by_name(dir: &Path, names: &[String]) -> HashMap<String, PathBuf> {
    let mut wanted: std::collections::HashSet<String> = names.iter().map(|n| n.to_lowercase()).collect();
    let mut found = HashMap::new();
    let mut seen = 0;
    walk(dir, 12, &mut seen, &mut |p| {
        if !is_image(p) {
            return true;
        }
        let name = p.file_name().map(|n| n.to_string_lossy().to_lowercase()).unwrap_or_default();
        if wanted.remove(&name) {
            found.insert(name, p.to_path_buf());
        }
        !wanted.is_empty()
    });
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn statuses_files_and_search() {
        let tmp = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(tmp.path()).unwrap();
        fs::create_dir_all(root.join("medien/alt")).unwrap();
        fs::create_dir_all(root.join("medien/.versteckt")).unwrap();
        fs::write(root.join("medien/a.jpg"), b"x").unwrap();
        fs::write(root.join("medien/alt/B.PNG"), b"x").unwrap();
        fs::write(root.join("medien/.versteckt/c.jpg"), b"x").unwrap();
        fs::write(root.join("medien/liesmich.txt"), b"x").unwrap();
        let outside = tempfile::tempdir().unwrap();
        let ext = outside.path().join("Oma.JPG");
        fs::write(&ext, b"x").unwrap();

        assert_eq!(ref_status(&root, "medien/a.jpg"), "ok");
        assert_eq!(ref_status(&root, "medien\\alt\\B.PNG"), "ok");
        assert_eq!(ref_status(&root, "./medien/a.jpg"), "ok");
        assert_eq!(ref_status(&root, "medien/fehlt.jpg"), "missing");
        assert_eq!(ref_status(&root, "../a.jpg"), "missing");
        assert_eq!(ref_status(&root, "C:\\Users\\Ida\\oma.jpg"), "missing");
        assert_eq!(ref_status(&root, &ext.to_string_lossy()), "outside");

        assert_eq!(media_files(&root), vec!["medien/a.jpg".to_string(), "medien/alt/B.PNG".to_string()]);

        let found = find_by_name(outside.path(), &["oma.jpg".into(), "fehlt.jpg".into()]);
        assert_eq!(found.len(), 1);
        assert_eq!(found["oma.jpg"], ext);
        assert!(looks_absolute("\\\\server\\fotos\\a.jpg"));
        assert!(!looks_absolute("medien/a.jpg"));
    }
}
