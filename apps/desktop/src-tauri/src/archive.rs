//! Sicherungsarchiv einer `.ged`-Datei (Plan-Erweiterung 18): Kopien im
//! Unterordner `Stemmly-Backups/` neben der Datei, benannt nach Datei, Tag und
//! Uhrzeit, ausgedünnt nach dem Großvater-Vater-Sohn-Prinzip. Ohne
//! Tauri-Abhängigkeit (unit-testbar); die Befehle stehen in `commands.rs`.
//!
//! Dateiname einer Kopie: `<name>.ged__JJJJ-MM-TT_HHMM[-N][__keep].ged`.
//! `-N` trennt Kopien derselben Minute, `__keep` kennzeichnet geschützte
//! Kopien, die nie automatisch gelöscht werden.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};

use crate::files;

/// Name des Unterordners neben der `.ged`-Datei (bewusst nicht übersetzt:
/// Dateien werden zwischen Nutzern mit verschiedenen Sprachen ausgetauscht).
pub const DIR_NAME: &str = "Stemmly-Backups";
/// So viele Tage mit Kopien bleiben vollständig erhalten …
pub const KEEP_DAYS: usize = 7;
/// … mit höchstens so vielen Kopien je Tag (die erste und die neuesten).
pub const PER_DAY: usize = 5;
/// Danach je eine Kopie für so viele Wochen …
pub const KEEP_WEEKS: usize = 4;
/// … und je eine für so viele Monate.
pub const KEEP_MONTHS: usize = 12;

const KEEP_SUFFIX: &str = "__keep";

/// Eine Kopie im Archiv, wie das Frontend sie anzeigt.
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupEntry {
    /// Dateiname im Archivordner.
    pub name: String,
    /// `JJJJ-MM-TT` (Ortszeit beim Anlegen).
    pub date: String,
    /// `HHMM`.
    pub time: String,
    /// Laufende Nummer innerhalb derselben Minute (1 = erste).
    pub seq: u32,
    /// Geschützt (`__keep`): wird nie automatisch gelöscht.
    pub keep: bool,
    /// Größe in Bytes.
    pub size: u64,
}

impl BackupEntry {
    /// Sortierschlüssel: chronologisch aufsteigend.
    fn key(&self) -> (String, String, u32) {
        (self.date.clone(), self.time.clone(), self.seq)
    }
}

/// Wie gesichert wird (vom Frontend je Speichervorgang).
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ArchiveOptions {
    /// `auto` (Regeln unten), `off` (vom Nutzer abgeschaltet: nur beim
    /// Überschreiben fremder Änderungen) oder `skip` (gar nicht, nach
    /// Rückfrage, weil die Sicherung fehlschlug).
    pub mode: String,
    /// In jedem Fall sichern (vor riskanten Aktionen, Wiederherstellen).
    #[serde(default)]
    pub force: bool,
    /// Geschützte Kopie anlegen (Wächter gegen Datenverlust).
    #[serde(default)]
    pub keep: bool,
    /// Ortszeit des Frontends als `JJJJ-MM-TT_HHMM`.
    pub now: String,
}

/// Archivordner einer `.ged`-Datei.
pub fn archive_dir(ged: &Path) -> PathBuf {
    ged.parent()
        .filter(|d| !d.as_os_str().is_empty())
        .unwrap_or(Path::new("."))
        .join(DIR_NAME)
}

fn prefix(ged: &Path) -> String {
    let name = ged.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_default();
    format!("{name}__")
}

/// Prüft `JJJJ-MM-TT_HHMM` (nur Ziffern an den richtigen Stellen, plausible Werte).
pub fn valid_now(now: &str) -> bool {
    parse_stamp(now).is_some()
}

/// Zerlegt `JJJJ-MM-TT_HHMM` in Datum und Uhrzeit.
fn parse_stamp(s: &str) -> Option<(String, String)> {
    let b = s.as_bytes();
    if b.len() != 15 || b[4] != b'-' || b[7] != b'-' || b[10] != b'_' {
        return None;
    }
    let digits = [0, 1, 2, 3, 5, 6, 8, 9, 11, 12, 13, 14];
    if !digits.iter().all(|&i| b[i].is_ascii_digit()) {
        return None;
    }
    let num = |r: std::ops::Range<usize>| s[r].parse::<u32>().ok();
    let (m, d, h, min) = (num(5..7)?, num(8..10)?, num(11..13)?, num(13..15)?);
    if !(1..=12).contains(&m) || !(1..=31).contains(&d) || h > 23 || min > 59 {
        return None;
    }
    Some((s[..10].to_string(), s[11..].to_string()))
}

/// Liest einen Dateinamen des Archivs; `None`, wenn er nicht zu dieser Datei gehört.
pub fn parse_name(file_name: &str, prefix: &str) -> Option<(String, String, u32, bool)> {
    let rest = file_name.strip_prefix(prefix)?;
    let rest = rest.strip_suffix(".ged")?;
    let (rest, keep) = match rest.strip_suffix(KEEP_SUFFIX) {
        Some(r) => (r, true),
        None => (rest, false),
    };
    let (stamp, seq) = match rest.get(15..) {
        Some("") => (rest, 1),
        Some(tail) => {
            let n: u32 = tail.strip_prefix('-')?.parse().ok()?;
            if n < 2 {
                return None;
            }
            (&rest[..15], n)
        }
        None => return None,
    };
    let (date, time) = parse_stamp(stamp)?;
    Some((date, time, seq, keep))
}

/// Alle Kopien einer Datei, die neueste zuerst. Fehlt der Ordner: leer.
pub fn list(ged: &Path) -> io::Result<Vec<BackupEntry>> {
    let dir = archive_dir(ged);
    let prefix = prefix(ged);
    let read = match fs::read_dir(&dir) {
        Ok(r) => r,
        Err(e) if e.kind() == io::ErrorKind::NotFound => return Ok(Vec::new()),
        Err(e) => return Err(e),
    };
    let mut out = Vec::new();
    for entry in read {
        let entry = entry?;
        let meta = entry.metadata()?;
        if !meta.is_file() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        if let Some((date, time, seq, keep)) = parse_name(&name, &prefix) {
            out.push(BackupEntry { name, date, time, seq, keep, size: meta.len() });
        }
    }
    out.sort_by_key(|e| std::cmp::Reverse(e.key()));
    Ok(out)
}

/// Pfad einer Kopie; `None`, wenn der Name nicht zu dieser Datei gehört
/// (schützt vor Pfaden wie `../x`).
pub fn entry_path(ged: &Path, name: &str) -> Option<PathBuf> {
    parse_name(name, &prefix(ged))?;
    if name.contains(['/', '\\']) {
        return None;
    }
    Some(archive_dir(ged).join(name))
}

/// Legt eine Kopie an und liefert ihren Dateinamen.
pub fn create(ged: &Path, bytes: &[u8], now: &str, keep: bool) -> io::Result<String> {
    if !valid_now(now) {
        return Err(io::Error::new(io::ErrorKind::InvalidInput, "Zeitstempel ungültig"));
    }
    let dir = archive_dir(ged);
    fs::create_dir_all(&dir)?;
    let prefix = prefix(ged);
    let suffix = if keep { KEEP_SUFFIX } else { "" };
    // Gleiche Minute: -2, -3 … (unabhängig vom Schutz, damit die Reihenfolge eindeutig bleibt)
    let taken = |seq: u32| {
        let s = if seq == 1 { String::new() } else { format!("-{seq}") };
        [false, true].iter().any(|&k| dir.join(format!("{prefix}{now}{s}{}.ged", if k { KEEP_SUFFIX } else { "" })).exists())
    };
    let mut seq = 1;
    while taken(seq) {
        seq += 1;
    }
    let s = if seq == 1 { String::new() } else { format!("-{seq}") };
    let name = format!("{prefix}{now}{s}{suffix}.ged");
    files::write_atomic(&dir.join(&name), bytes)?;
    Ok(name)
}

/// Tage seit 1970-01-01 (proleptisch gregorianisch).
fn days_from_civil(date: &str) -> i64 {
    let y: i64 = date[0..4].parse().unwrap_or(1970);
    let m: i64 = date[5..7].parse().unwrap_or(1);
    let d: i64 = date[8..10].parse().unwrap_or(1);
    let y = if m <= 2 { y - 1 } else { y };
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

/// Woche (Montag bis Sonntag) als fortlaufende Nummer.
fn week_of(date: &str) -> i64 {
    // 1970-01-01 war ein Donnerstag; +3 verschiebt den Wochenbeginn auf Montag
    (days_from_civil(date) + 3).div_euclid(7)
}

/// Kopien, die beim Ausdünnen wegfallen (Namen). Geschützte bleiben immer.
///
/// - die letzten [`KEEP_DAYS`] Tage mit Kopien: je Tag die erste (Stand vor
///   den Änderungen des Tages) und die bis zu `PER_DAY - 1` neuesten
/// - davor: je Woche die älteste Kopie, für die [`KEEP_WEEKS`] neuesten Wochen
/// - davor: je Monat die älteste Kopie, für die [`KEEP_MONTHS`] neuesten Monate
pub fn select_prune(entries: &[BackupEntry]) -> Vec<String> {
    let mut auto: Vec<&BackupEntry> = entries.iter().filter(|e| !e.keep).collect();
    auto.sort_by_key(|e| e.key());
    let mut keep = std::collections::HashSet::new();

    // Tage, neueste zuerst
    let mut days: Vec<&str> = auto.iter().map(|e| e.date.as_str()).collect();
    days.dedup();
    days.reverse();
    let recent_days: Vec<&str> = days.iter().take(KEEP_DAYS).copied().collect();
    for day in &recent_days {
        let of_day: Vec<&&BackupEntry> = auto.iter().filter(|e| e.date == *day).collect();
        let n = of_day.len();
        for (i, e) in of_day.iter().enumerate() {
            if i == 0 || i + PER_DAY > n {
                keep.insert(e.name.clone());
            }
        }
    }

    // Ältere Kopien: je Woche, dann je Monat die älteste
    let older: Vec<&BackupEntry> = auto.iter().filter(|e| !recent_days.contains(&e.date.as_str())).copied().collect();
    let mut weeks: Vec<i64> = older.iter().map(|e| week_of(&e.date)).collect();
    weeks.dedup();
    weeks.reverse();
    let recent_weeks: Vec<i64> = weeks.into_iter().take(KEEP_WEEKS).collect();
    for w in &recent_weeks {
        if let Some(e) = older.iter().find(|e| week_of(&e.date) == *w) {
            keep.insert(e.name.clone());
        }
    }
    let oldest: Vec<&BackupEntry> = older.iter().filter(|e| !recent_weeks.contains(&week_of(&e.date))).copied().collect();
    let mut months: Vec<&str> = oldest.iter().map(|e| &e.date[..7]).collect();
    months.dedup();
    months.reverse();
    for m in months.into_iter().take(KEEP_MONTHS) {
        if let Some(e) = oldest.iter().find(|e| &e.date[..7] == m) {
            keep.insert(e.name.clone());
        }
    }

    auto.iter().filter(|e| !keep.contains(&e.name)).map(|e| e.name.clone()).collect()
}

/// Dünnt das Archiv einer Datei aus (siehe [`select_prune`]).
pub fn prune(ged: &Path) -> io::Result<()> {
    let dir = archive_dir(ged);
    for name in select_prune(&list(ged)?) {
        match fs::remove_file(dir.join(name)) {
            Ok(()) => {}
            Err(e) if e.kind() == io::ErrorKind::NotFound => {}
            Err(e) => return Err(e),
        }
    }
    Ok(())
}

/// Löscht alle Kopien einer Datei (auch geschützte) und den Ordner, wenn er
/// danach leer ist. Liefert die Zahl der gelöschten Kopien.
pub fn delete_all(ged: &Path) -> io::Result<usize> {
    let entries = list(ged)?;
    let dir = archive_dir(ged);
    for e in &entries {
        fs::remove_file(dir.join(&e.name))?;
    }
    // Nur löschen, wenn leer (andere Dateien des Ordners bleiben unberührt)
    let _ = fs::remove_dir(&dir);
    Ok(entries.len())
}

/// Stabiler Fingerabdruck (FNV-1a, 64 Bit) — anders als `files::stamp_of`
/// über Programmversionen gleich, daher für den gespeicherten Zustand.
pub fn fnv64(bytes: &[u8]) -> String {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for &b in bytes {
        h ^= u64::from(b);
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    format!("{h:016x}")
}

/// Ob vor dem Überschreiben gesichert werden muss.
///
/// - `skip`: nie
/// - Überschreiben fremder Änderungen (`conflict_overwrite`): immer
/// - `off`: sonst nie
/// - `auto`: bei `force`/`keep`, wenn es heute noch keine Kopie gibt, oder
///   wenn die Datei seit dem letzten Speichern durch Stemmly von außen
///   geändert wurde (`last_written` ≠ Inhalt auf der Platte)
pub fn needs_backup(
    opts: &ArchiveOptions,
    conflict_overwrite: bool,
    newest: Option<&BackupEntry>,
    disk_hash: &str,
    last_written: Option<&str>,
) -> bool {
    match opts.mode.as_str() {
        "skip" => false,
        _ if conflict_overwrite => true,
        "off" => false,
        _ => {
            let today = &opts.now[..opts.now.len().min(10)];
            opts.force
                || opts.keep
                || newest.map_or(true, |n| n.date != today)
                || last_written.is_some_and(|h| h != disk_hash)
        }
    }
}

/// Höchstzahl gemerkter Dateien im Zustand „zuletzt geschrieben“.
const MAX_WRITTEN: usize = 200;

/// Zustand „zuletzt von Stemmly geschrieben“ (Pfad → [`fnv64`]), im
/// Datenordner der App. Ein fehlender oder kaputter Zustand gilt als leer.
pub fn load_written(file: &Path) -> Vec<(String, String)> {
    fs::read_to_string(file).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}

/// Merkt den Fingerabdruck einer gerade geschriebenen Datei (neueste zuerst).
pub fn remember_written(file: &Path, path: &str, hash: &str) -> io::Result<()> {
    let mut list = load_written(file);
    list.retain(|(p, _)| p != path);
    list.insert(0, (path.to_string(), hash.to_string()));
    list.truncate(MAX_WRITTEN);
    if let Some(dir) = file.parent() {
        fs::create_dir_all(dir)?;
    }
    let text = serde_json::to_string(&list).map_err(io::Error::other)?;
    files::write_atomic(file, text.as_bytes())
}

/// Fingerabdruck, den Stemmly zuletzt für `path` geschrieben hat.
pub fn last_written(file: &Path, path: &str) -> Option<String> {
    load_written(file).into_iter().find(|(p, _)| p == path).map(|(_, h)| h)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn entry(date: &str, time: &str, seq: u32, keep: bool) -> BackupEntry {
        let s = if seq == 1 { String::new() } else { format!("-{seq}") };
        let k = if keep { KEEP_SUFFIX } else { "" };
        BackupEntry { name: format!("b.ged__{date}_{time}{s}{k}.ged"), date: date.into(), time: time.into(), seq, keep, size: 1 }
    }

    fn opts(mode: &str, now: &str) -> ArchiveOptions {
        ArchiveOptions { mode: mode.into(), force: false, keep: false, now: now.into() }
    }

    #[test]
    fn names_roundtrip() {
        assert_eq!(parse_name("b.ged__2026-12-20_0912.ged", "b.ged__"), Some(("2026-12-20".into(), "0912".into(), 1, false)));
        assert_eq!(parse_name("b.ged__2026-12-20_0912-3__keep.ged", "b.ged__"), Some(("2026-12-20".into(), "0912".into(), 3, true)));
        assert_eq!(parse_name("b.ged__2026-12-20_0912-1.ged", "b.ged__"), None);
        assert_eq!(parse_name("b.ged__2026-13-20_0912.ged", "b.ged__"), None);
        assert_eq!(parse_name("andere.ged__2026-12-20_0912.ged", "b.ged__"), None);
        assert_eq!(parse_name("b.ged__2026-12-20_0912.ged.tmp", "b.ged__"), None);
        assert!(valid_now("2026-12-20_2359"));
        assert!(!valid_now("2026-12-20_2460"));
        assert!(!valid_now("../../etc/x"));
    }

    #[test]
    fn entry_path_blocks_foreign_names() {
        let ged = Path::new("/x/b.ged");
        assert_eq!(entry_path(ged, "b.ged__2026-12-20_0912.ged"), Some(PathBuf::from("/x/Stemmly-Backups/b.ged__2026-12-20_0912.ged")));
        assert_eq!(entry_path(ged, "../b.ged"), None);
        assert_eq!(entry_path(ged, "b.ged"), None);
    }

    #[test]
    fn days_and_weeks() {
        assert_eq!(days_from_civil("1970-01-01"), 0);
        assert_eq!(days_from_civil("2000-03-01"), 11_017);
        // Mo 2026-12-14 und So 2026-12-20 in derselben Woche, Mo 2026-12-21 in der nächsten
        assert_eq!(week_of("2026-12-14"), week_of("2026-12-20"));
        assert_eq!(week_of("2026-12-21"), week_of("2026-12-20") + 1);
    }

    #[test]
    fn prune_keeps_recent_days_first_and_newest_per_day() {
        let mut e = vec![];
        for i in 0..8 {
            e.push(entry("2026-12-20", &format!("{:02}00", 8 + i), 1, false));
        }
        let gone = select_prune(&e);
        // 8 Kopien an einem Tag: die erste und die vier neuesten bleiben
        assert_eq!(gone.len(), 3);
        assert!(!gone.contains(&e[0].name));
        assert!(gone.contains(&e[1].name) && gone.contains(&e[3].name));
        assert!(!gone.contains(&e[4].name) && !gone.contains(&e[7].name));
    }

    #[test]
    fn prune_thins_old_copies_by_week_and_month() {
        // tägliche Kopien über ein ganzes Jahr und mehr
        let mut e = vec![];
        let mut day = days_from_civil("2025-06-01");
        let end = days_from_civil("2026-12-20");
        let civil = |z: i64| {
            // Umkehrung von days_from_civil (nur für den Test)
            let z = z + 719_468;
            let era = z.div_euclid(146_097);
            let doe = z - era * 146_097;
            let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
            let y = yoe + era * 400;
            let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
            let mp = (5 * doy + 2) / 153;
            let d = doy - (153 * mp + 2) / 5 + 1;
            let m = if mp < 10 { mp + 3 } else { mp - 9 };
            format!("{:04}-{:02}-{:02}", if m <= 2 { y + 1 } else { y }, m, d)
        };
        while day <= end {
            e.push(entry(&civil(day), "0900", 1, false));
            day += 1;
        }
        e.push(entry("2025-01-05", "0900", 1, true));
        let gone = select_prune(&e);
        let kept: Vec<&BackupEntry> = e.iter().filter(|x| !gone.contains(&x.name)).collect();
        assert_eq!(kept.len(), KEEP_DAYS + KEEP_WEEKS + KEEP_MONTHS + 1);
        assert!(kept.iter().any(|x| x.keep), "geschützte Kopie bleibt");
        assert!(kept.iter().any(|x| x.date == "2026-12-20"));
        assert!(kept.iter().any(|x| x.date == "2026-12-14"));
        // die älteste behaltene (außer der geschützten) liegt rund ein Jahr zurück
        let oldest = kept.iter().filter(|x| !x.keep).map(|x| x.date.clone()).min().unwrap();
        assert!(oldest.as_str() < "2026-01-01", "{oldest}");
        // ein zweites Ausdünnen ändert nichts mehr
        let rest: Vec<BackupEntry> = kept.into_iter().cloned().collect();
        assert!(select_prune(&rest).is_empty());
    }

    #[test]
    fn decides_when_to_back_up() {
        let today = entry("2026-12-20", "0800", 1, false);
        let yesterday = entry("2026-12-19", "0800", 1, false);
        let now = "2026-12-20_1500";
        let o = opts("auto", now);
        assert!(needs_backup(&o, false, None, "h", None), "erste Kopie überhaupt");
        assert!(needs_backup(&o, false, Some(&yesterday), "h", Some("h")), "erste Änderung des Tages");
        assert!(!needs_backup(&o, false, Some(&today), "h", Some("h")), "heute schon gesichert");
        assert!(!needs_backup(&o, false, Some(&today), "h", None), "Zustand unbekannt");
        assert!(needs_backup(&o, false, Some(&today), "h", Some("x")), "von außen geändert");
        assert!(needs_backup(&ArchiveOptions { force: true, ..o.clone() }, false, Some(&today), "h", Some("h")));
        assert!(needs_backup(&ArchiveOptions { keep: true, ..o.clone() }, false, Some(&today), "h", Some("h")));
        let off = opts("off", now);
        assert!(!needs_backup(&off, false, None, "h", None));
        assert!(needs_backup(&off, true, Some(&today), "h", Some("h")), "fremde Änderungen überschreiben");
        assert!(!needs_backup(&opts("skip", now), true, None, "h", None));
    }

    #[test]
    fn creates_lists_and_deletes() {
        let dir = tempfile::tempdir().unwrap();
        let ged = dir.path().join("b.ged");
        fs::write(&ged, b"x").unwrap();
        fs::write(dir.path().join("andere.ged"), b"y").unwrap();
        let a = create(&ged, b"1", "2026-12-20_0900", false).unwrap();
        let b = create(&ged, b"2", "2026-12-20_0900", true).unwrap();
        let c = create(&ged, b"3", "2026-12-20_0900", false).unwrap();
        create(&dir.path().join("andere.ged"), b"z", "2026-12-20_0900", false).unwrap();
        assert_eq!(a, "b.ged__2026-12-20_0900.ged");
        assert_eq!(b, "b.ged__2026-12-20_0900-2__keep.ged");
        assert_eq!(c, "b.ged__2026-12-20_0900-3.ged");
        let list = list(&ged).unwrap();
        assert_eq!(list.iter().map(|e| e.name.as_str()).collect::<Vec<_>>(), vec![c.as_str(), b.as_str(), a.as_str()]);
        assert!(create(&ged, b"4", "kaputt", false).is_err());
        assert_eq!(delete_all(&ged).unwrap(), 3);
        // Kopien der anderen Datei bleiben, daher bleibt auch der Ordner
        assert!(archive_dir(&ged).exists());
        assert_eq!(super::list(&dir.path().join("andere.ged")).unwrap().len(), 1);
    }

    #[test]
    fn remembers_written_hashes() {
        let dir = tempfile::tempdir().unwrap();
        let state = dir.path().join("sub").join("written.json");
        assert_eq!(last_written(&state, "/a.ged"), None);
        remember_written(&state, "/a.ged", "1").unwrap();
        remember_written(&state, "/b.ged", "2").unwrap();
        remember_written(&state, "/a.ged", "3").unwrap();
        assert_eq!(last_written(&state, "/a.ged").as_deref(), Some("3"));
        assert_eq!(last_written(&state, "/b.ged").as_deref(), Some("2"));
        fs::write(&state, b"kaputt").unwrap();
        assert_eq!(last_written(&state, "/a.ged"), None);
        assert_ne!(fnv64(b"a"), fnv64(b"b"));
        assert_eq!(fnv64(b""), "cbf29ce484222325");
    }
}
