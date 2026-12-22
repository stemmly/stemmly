//! Ordnung im Medien-Ordner (PLAN-ERWEITERUNGEN 21): Zielpfade prüfen und
//! Dateien so verschieben, dass ein Abbruch nie Verweise ins Leere
//! hinterlässt. Das Frontend steuert drei Schritte:
//!
//! 1. [`copy_all`]: Kopien am neuen Ort anlegen und mit dem Original vergleichen
//! 2. Stammbaum mit den neuen Pfaden speichern (vorher geschützte Sicherung)
//! 3. [`finish`]: Protokoll schreiben, erst danach die alten Dateien entfernen
//!
//! Bricht es vor Schritt 2 ab, gelten die alten Pfade, danach die neuen; in
//! beiden Fällen liegen die Dateien dort. Übrig bleiben höchstens Kopien.
//! Ohne Tauri-Abhängigkeit (unit-testbar).

use std::fs;
use std::io::{self, Read, Write};
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::files;

pub const DIR: &str = "medien";
/// Protokoll der Umbenennungen im Ordner `medien`.
pub const LOG_NAME: &str = "umbenennungen.csv";
const LOG_HEADER: &str = "zeitpunkt;aktion;alt;neu";
/// Höchstens so viele Ordner unter `medien/`.
const MAX_DEPTH: usize = 2;

#[derive(Debug, Clone, Deserialize)]
pub struct Move {
    pub from: String,
    pub to: String,
}

#[derive(Debug, PartialEq)]
pub enum MoveError {
    /// Zielpfad nicht erlaubt.
    Target(String),
    /// Am Ziel liegt schon eine Datei.
    Exists(String),
    /// Die Datei am alten Ort fehlt oder liegt nicht im Ordner `medien`.
    Missing(String),
    /// Kopie und Original unterscheiden sich.
    Differs(String),
    Io(String, io::ErrorKind, String),
}

fn io_err(path: &str) -> impl Fn(io::Error) -> MoveError + '_ {
    move |e| MoveError::Io(path.to_string(), e.kind(), e.to_string())
}

fn reserved(segment: &str) -> bool {
    let base = segment.split('.').next().unwrap_or_default().to_ascii_lowercase();
    matches!(base.as_str(), "con" | "prn" | "aux" | "nul")
        || (base.chars().count() == 4
            && (base.starts_with("com") || base.starts_with("lpt"))
            && base.chars().last().is_some_and(|c| c.is_ascii_digit() || matches!(c, '¹' | '²' | '³')))
}

/// Zerlegt einen Zielpfad `medien/[ordner/[ordner/]]datei.endung`; `None`,
/// wenn er aus `medien` herausführt oder Zeichen enthält, die nicht auf
/// allen Betriebssystemen gehen. `back`: Rückweg an einen früheren Ort, der
/// tiefer liegen und anders heißen darf, `medien` aber auch nicht verlässt.
fn target_segments(rel: &str, back: bool) -> Option<Vec<&str>> {
    let mut parts = rel.split('/');
    if parts.next() != Some(DIR) {
        return None;
    }
    let segments: Vec<&str> = parts.collect();
    let inside = |s: &&str| !s.is_empty() && *s != "." && *s != ".." && !s.contains(['\\', '\0']) && !(cfg!(windows) && s.contains(':'));
    if back {
        let valid = !segments.is_empty() && segments.iter().all(inside) && files::is_media(Path::new(segments.last()?));
        return valid.then_some(segments);
    }
    let ok = |s: &&str| {
        !s.is_empty()
            && s.len() <= 240
            && !s.starts_with(['.', ' '])
            && !s.ends_with(['.', ' '])
            && !s.chars().any(|c| c.is_control() || matches!(c, '\\' | ':' | '*' | '?' | '"' | '<' | '>' | '|'))
            && !reserved(s)
    };
    let valid = !segments.is_empty() && segments.len() <= MAX_DEPTH + 1 && segments.iter().all(ok) && files::is_media(Path::new(segments.last()?));
    valid.then_some(segments)
}

/// Legt die Ordner zu einem Zielpfad an und liefert den vollen Pfad. Keine
/// Ebene darf eine Verknüpfung nach außen sein. `root` ist kanonisch.
pub fn prepare_target(root: &Path, rel: &str, back: bool) -> Result<PathBuf, MoveError> {
    let bad = || MoveError::Target(rel.to_string());
    let segments = target_segments(rel, back).ok_or_else(bad)?;
    let mut dir = root.join(DIR);
    let (name, folders) = segments.split_last().ok_or_else(bad)?;
    for folder in std::iter::once(None).chain(folders.iter().map(Some)) {
        if let Some(f) = folder {
            dir.push(f);
        }
        match fs::create_dir(&dir) {
            Ok(()) => {}
            Err(e) if e.kind() == io::ErrorKind::AlreadyExists => {}
            Err(e) => return Err(io_err(rel)(e)),
        }
        let real = fs::canonicalize(&dir).map_err(io_err(rel))?;
        if !real.starts_with(root) || !real.is_dir() {
            return Err(bad());
        }
    }
    Ok(dir.join(name))
}

/// Datei am bisherigen Ort: muss im Ordner `medien` liegen.
fn source_path(root: &Path, rel: &str) -> Result<PathBuf, MoveError> {
    files::resolve_inside(root, rel)
        .filter(|p| p.is_file() && p.starts_with(root.join(DIR)) && files::is_media(p))
        .ok_or_else(|| MoveError::Missing(rel.to_string()))
}

fn same_content(a: &Path, b: &Path) -> io::Result<bool> {
    if fs::metadata(a)?.len() != fs::metadata(b)?.len() {
        return Ok(false);
    }
    let (mut fa, mut fb) = (io::BufReader::new(fs::File::open(a)?), io::BufReader::new(fs::File::open(b)?));
    let (mut ba, mut bb) = (vec![0u8; 64 * 1024], vec![0u8; 64 * 1024]);
    loop {
        let n = fa.read(&mut ba)?;
        if n == 0 {
            return Ok(true);
        }
        fb.read_exact(&mut bb[..n])?;
        if ba[..n] != bb[..n] {
            return Ok(false);
        }
    }
}

/// Kopiert `src` nach `dst`, ohne je eine vorhandene Datei zu überschreiben;
/// Änderungsdatum bleibt. Eine angefangene Kopie wird bei Fehlern entfernt.
pub fn copy_new(src: &Path, dst: &Path, rel: &str) -> Result<(), MoveError> {
    let mut out = match fs::OpenOptions::new().write(true).create_new(true).open(dst) {
        Ok(f) => f,
        Err(e) if e.kind() == io::ErrorKind::AlreadyExists => return Err(MoveError::Exists(rel.to_string())),
        Err(e) => return Err(io_err(rel)(e)),
    };
    let result = (|| {
        let mut input = fs::File::open(src)?;
        io::copy(&mut input, &mut out)?;
        if let Ok(t) = input.metadata().and_then(|m| m.modified()) {
            let _ = out.set_modified(t);
        }
        out.sync_all()
    })();
    drop(out);
    if let Err(e) = result {
        let _ = fs::remove_file(dst);
        return Err(io_err(rel)(e));
    }
    Ok(())
}

/// Schritt 1: Kopien anlegen und vergleichen. Schlägt eine fehl, werden die
/// in diesem Aufruf angelegten wieder entfernt.
pub fn copy_all(root: &Path, moves: &[Move], back: bool) -> Result<(), MoveError> {
    let mut done: Vec<PathBuf> = Vec::new();
    let result = moves.iter().try_for_each(|m| {
        let src = source_path(root, &m.from)?;
        let dst = prepare_target(root, &m.to, back)?;
        copy_new(&src, &dst, &m.to)?;
        done.push(dst.clone());
        if !same_content(&src, &dst).map_err(io_err(&m.to))? {
            return Err(MoveError::Differs(m.to.clone()));
        }
        Ok(())
    });
    if result.is_err() {
        for p in &done {
            let _ = fs::remove_file(p);
            remove_empty_dirs(root, p);
        }
    }
    result
}

/// Nimmt Kopien zurück, weil der Stammbaum nicht gespeichert wurde. Entfernt
/// nur, was noch gleich dem Original ist, das am alten Ort liegen muss.
pub fn discard(root: &Path, moves: &[Move]) {
    for m in moves {
        let (Ok(src), Ok(dst)) = (source_path(root, &m.from), source_path(root, &m.to)) else { continue };
        if src != dst && same_content(&src, &dst).unwrap_or(false) {
            let _ = fs::remove_file(&dst);
            remove_empty_dirs(root, &dst);
        }
    }
}

/// Entfernt leere Ordner oberhalb von `file`, höchstens bis unter `medien`.
fn remove_empty_dirs(root: &Path, file: &Path) {
    let base = root.join(DIR);
    let mut dir = file.parent();
    while let Some(d) = dir {
        // `remove_dir` löscht nur leere Ordner
        if d == base || !d.starts_with(&base) || fs::remove_dir(d).is_err() {
            break;
        }
        dir = d.parent();
    }
}

fn csv(field: &str) -> String {
    if field.contains([';', '"', '\n', '\r']) {
        format!("\"{}\"", field.replace('"', "\"\""))
    } else {
        field.to_string()
    }
}

fn append_log(root: &Path, moves: &[&Move], time: &str, undo: bool) -> io::Result<()> {
    let path = root.join(DIR).join(LOG_NAME);
    let mut text = String::new();
    match fs::read(&path) {
        Ok(b) if b.is_empty() || b.ends_with(b"\n") => {
            if b.is_empty() {
                text.push_str(&format!("\u{feff}{LOG_HEADER}\r\n"));
            }
        }
        // letzte Zeile ohne Umbruch (von Hand bearbeitet)
        Ok(_) => text.push_str("\r\n"),
        Err(e) if e.kind() == io::ErrorKind::NotFound => text.push_str(&format!("\u{feff}{LOG_HEADER}\r\n")),
        Err(e) => return Err(e),
    }
    let action = if undo { "zurueck" } else { "sortiert" };
    for m in moves {
        text.push_str(&format!("{time};{action};{};{}\r\n", csv(&m.from), csv(&m.to)));
    }
    let mut f = fs::OpenOptions::new().create(true).append(true).open(&path)?;
    f.write_all(text.as_bytes())?;
    f.sync_all()
}

/// Ergebnis von Schritt 3.
#[derive(Debug, Default, Serialize)]
pub struct Finished {
    /// Alte Dateien, die nicht entfernt werden konnten (liegen jetzt doppelt).
    pub left: Vec<String>,
}

/// Schritt 3: Protokoll schreiben, dann die alten Dateien entfernen – jede
/// nur, wenn die Kopie am neuen Ort noch gleich ist.
pub fn finish(root: &Path, moves: &[Move], time: &str, undo: bool) -> Result<Finished, MoveError> {
    let mut out = Finished::default();
    let mut ready = Vec::new();
    for m in moves {
        let pair = source_path(root, &m.from).and_then(|a| source_path(root, &m.to).map(|b| (a, b)));
        match pair {
            Ok((a, b)) if a != b && same_content(&a, &b).unwrap_or(false) => ready.push((m, a)),
            _ => out.left.push(m.from.clone()),
        }
    }
    append_log(root, &ready.iter().map(|(m, _)| *m).collect::<Vec<_>>(), time, undo).map_err(io_err(LOG_NAME))?;
    for (m, old) in ready {
        if fs::remove_file(&old).is_err() {
            out.left.push(m.from.clone());
        } else {
            remove_empty_dirs(root, &old);
        }
    }
    Ok(out)
}

/// Protokoll, falls vorhanden.
pub fn read_log(root: &Path) -> Option<String> {
    fs::read(root.join(DIR).join(LOG_NAME)).ok().map(|b| String::from_utf8_lossy(&b).to_string())
}

/// Weitere Stammbäume im selben Ordner, die dieselben Medien verwenden könnten.
pub fn other_trees(root: &Path, ged: &Path) -> Vec<String> {
    let own = ged.file_name();
    let mut out: Vec<String> = fs::read_dir(root)
        .into_iter()
        .flatten()
        .flatten()
        .filter(|e| Some(e.file_name().as_os_str()) != own && files::has_ged_extension(&e.path()) && e.path().is_file())
        .map(|e| e.file_name().to_string_lossy().to_string())
        .collect();
    out.sort();
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Tree {
        _tmp: tempfile::TempDir,
        root: PathBuf,
    }

    fn tree(list: &[&str]) -> Tree {
        let tmp = tempfile::tempdir().unwrap();
        let root = fs::canonicalize(tmp.path()).unwrap();
        fs::create_dir(root.join(DIR)).unwrap();
        for f in list {
            fs::create_dir_all(root.join(f).parent().unwrap()).unwrap();
            fs::write(root.join(f), f.as_bytes()).unwrap();
        }
        Tree { _tmp: tmp, root }
    }

    fn mv(from: &str, to: &str) -> Move {
        Move { from: from.into(), to: to.into() }
    }

    fn all(root: &Path) -> Vec<String> {
        crate::media_scan::media_files(root)
    }

    #[test]
    fn zielpfade_bleiben_im_ordner_medien() {
        let t = tree(&[]);
        for bad in [
            "a.jpg", "medien", "medien/", "medien/../a.jpg", "medien/x/../../a.jpg", "/medien/a.jpg", "medien/a/b/c/d.jpg", "medien//a.jpg",
            "medien\\a.jpg", "medien/x\\..\\a.jpg", "medien/a:b.jpg", "medien/con.jpg", "medien/LPT1/a.jpg", "medien/.a.jpg", "medien/a./b.jpg",
            "medien/a.sh", "medien/a", "medien/a\n.jpg", "C:/medien/a.jpg",
        ] {
            assert_eq!(prepare_target(&t.root, bad, false), Err(MoveError::Target(bad.into())), "{bad}");
        }
        assert_eq!(all(&t.root), Vec::<String>::new());
        assert_eq!(prepare_target(&t.root, "medien/fotos/Müller_1.jpg", false).unwrap(), t.root.join("medien/fotos/Müller_1.jpg"));
        assert!(t.root.join("medien/fotos").is_dir());
        assert!(prepare_target(&t.root, "medien/kirchenbuch/lindau/a.pdf", false).is_ok());
        // Rückweg: tiefer und mit anderen Zeichen, aber nie aus `medien` heraus
        assert!(prepare_target(&t.root, "medien/a/b/c/Oma? .jpg", true).is_ok() || cfg!(windows));
        for bad in ["medien/../a.jpg", "medien/x/../../a.jpg", "a.jpg", "medien/a.sh", "medien\\..\\a.jpg"] {
            assert_eq!(prepare_target(&t.root, bad, true), Err(MoveError::Target(bad.into())), "{bad}");
        }
    }

    #[cfg(unix)]
    #[test]
    fn keine_verknuepfung_nach_aussen() {
        let t = tree(&["medien/a.jpg"]);
        let outside = tempfile::tempdir().unwrap();
        std::os::unix::fs::symlink(outside.path(), t.root.join("medien/raus")).unwrap();
        assert_eq!(copy_all(&t.root, &[mv("medien/a.jpg", "medien/raus/a.jpg")], false), Err(MoveError::Target("medien/raus/a.jpg".into())));
        assert_eq!(fs::read_dir(outside.path()).unwrap().count(), 0);
    }

    #[test]
    fn kopieren_abschliessen_und_zurueck() {
        let t = tree(&["medien/a.jpg", "medien/alt/b.pdf"]);
        let moves = [mv("medien/a.jpg", "medien/fotos/a;1.jpg"), mv("medien\\alt\\b.pdf", "medien/dokumente/b.pdf")];
        copy_all(&t.root, &moves, false).unwrap();
        // Abbruch hier: alte und neue Pfade sind beide da
        assert_eq!(all(&t.root).len(), 4);
        assert!(finish(&t.root, &moves, "2026-12-22T10:00:00", false).unwrap().left.is_empty());
        assert_eq!(all(&t.root), ["medien/dokumente/b.pdf", "medien/fotos/a;1.jpg"]);
        assert!(!t.root.join("medien/alt").exists(), "leerer Ordner entfernt");
        assert_eq!(fs::read(t.root.join("medien/fotos/a;1.jpg")).unwrap(), b"medien/a.jpg");

        let back = [mv("medien/fotos/a;1.jpg", "medien/a.jpg")];
        copy_all(&t.root, &back, false).unwrap();
        finish(&t.root, &back, "2026-12-22T11:00:00", true).unwrap();
        assert_eq!(
            read_log(&t.root).unwrap(),
            "\u{feff}zeitpunkt;aktion;alt;neu\r\n2026-12-22T10:00:00;sortiert;medien/a.jpg;\"medien/fotos/a;1.jpg\"\r\n\
             2026-12-22T10:00:00;sortiert;medien\\alt\\b.pdf;medien/dokumente/b.pdf\r\n\
             2026-12-22T11:00:00;zurueck;\"medien/fotos/a;1.jpg\";medien/a.jpg\r\n"
        );
    }

    #[test]
    fn fehler_beim_kopieren_laesst_alles_wie_es_war() {
        let t = tree(&["medien/a.jpg", "medien/b.jpg", "medien/fotos/besetzt.jpg"]);
        let before = all(&t.root);
        let r = copy_all(&t.root, &[mv("medien/a.jpg", "medien/neu/a.jpg"), mv("medien/b.jpg", "medien/fotos/besetzt.jpg")], false);
        assert_eq!(r, Err(MoveError::Exists("medien/fotos/besetzt.jpg".into())));
        assert_eq!(all(&t.root), before);
        assert!(!t.root.join("medien/neu").exists());
        assert_eq!(fs::read(t.root.join("medien/fotos/besetzt.jpg")).unwrap(), b"medien/fotos/besetzt.jpg");
        let r = copy_all(&t.root, &[mv("medien/a.jpg", "medien/neu/a.jpg"), mv("medien/fehlt.jpg", "medien/neu/b.jpg")], false);
        assert_eq!(r, Err(MoveError::Missing("medien/fehlt.jpg".into())));
        assert_eq!(all(&t.root), before);
    }

    #[test]
    fn nicht_gespeichert_nimmt_nur_eigene_kopien_zurueck() {
        let t = tree(&["medien/a.jpg", "medien/b.jpg"]);
        let moves = [mv("medien/a.jpg", "medien/fotos/a.jpg"), mv("medien/b.jpg", "medien/fotos/b.jpg")];
        copy_all(&t.root, &moves, false).unwrap();
        // inzwischen von außen geändert: bleibt liegen
        fs::write(t.root.join("medien/fotos/b.jpg"), b"anders").unwrap();
        discard(&t.root, &moves);
        assert_eq!(all(&t.root), ["medien/a.jpg", "medien/b.jpg", "medien/fotos/b.jpg"]);
        // fehlt das Original, bleibt die einzige Kopie
        fs::remove_file(t.root.join("medien/a.jpg")).unwrap();
        fs::write(t.root.join("medien/fotos/a.jpg"), b"x").unwrap();
        discard(&t.root, &moves);
        assert!(t.root.join("medien/fotos/a.jpg").exists());
    }

    #[test]
    fn entfernt_nur_wenn_die_kopie_stimmt() {
        let t = tree(&["medien/a.jpg", "medien/b.jpg"]);
        let moves = [mv("medien/a.jpg", "medien/fotos/a.jpg"), mv("medien/b.jpg", "medien/fotos/b.jpg")];
        copy_all(&t.root, &moves, false).unwrap();
        fs::write(t.root.join("medien/fotos/b.jpg"), b"kaputt").unwrap();
        assert_eq!(finish(&t.root, &moves, "2026-12-22T10:00:00", false).unwrap().left, ["medien/b.jpg"]);
        assert!(t.root.join("medien/b.jpg").exists() && !t.root.join("medien/a.jpg").exists());
        assert!(!read_log(&t.root).unwrap().contains("b.jpg"));
    }

    #[test]
    fn ohne_protokoll_wird_nichts_entfernt() {
        let t = tree(&["medien/a.jpg"]);
        let moves = [mv("medien/a.jpg", "medien/fotos/a.jpg")];
        copy_all(&t.root, &moves, false).unwrap();
        fs::create_dir(t.root.join("medien").join(LOG_NAME)).unwrap();
        assert!(finish(&t.root, &moves, "2026-12-22T10:00:00", false).is_err());
        assert!(t.root.join("medien/a.jpg").exists());
    }

    #[test]
    fn weitere_stammbaeume_im_ordner() {
        let t = tree(&["a.ged", "B.GED", "c.txt"]);
        assert_eq!(other_trees(&t.root, &t.root.join("a.ged")), ["B.GED"]);
    }
}
