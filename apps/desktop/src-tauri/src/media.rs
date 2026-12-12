//! Protokoll `gedmedia:` — liefert relative Medienpfade (GEDCOM-FILE-Werte)
//! aus dem Ordner der geöffneten .ged-Datei aus. Kein allgemeiner
//! Dateisystemzugriff: Pfade außerhalb dieses Ordners werden abgewiesen.
//!
//! URL-Form (über `convertFileSrc(rel, "gedmedia")`):
//! `gedmedia://localhost/<rel, URL-kodiert>` bzw. unter Windows
//! `http://gedmedia.localhost/<rel, URL-kodiert>`.

use std::fs;

use percent_encoding::percent_decode_str;
use tauri::http::{header, Request, Response, StatusCode};
use tauri::{Manager, Runtime, UriSchemeContext};

use crate::files;
use crate::AppState;

fn status(code: StatusCode) -> Response<Vec<u8>> {
    Response::builder().status(code).body(Vec::new()).unwrap()
}

pub fn protocol<R: Runtime>(ctx: UriSchemeContext<'_, R>, request: Request<Vec<u8>>) -> Response<Vec<u8>> {
    let root = ctx.app_handle().state::<AppState>().media_root.lock().unwrap().clone();
    let Some(root) = root else {
        return status(StatusCode::NOT_FOUND);
    };
    let raw = request.uri().path().trim_start_matches('/');
    let rel = percent_decode_str(raw).decode_utf8_lossy();
    let Some(path) = files::resolve_inside(&root, &rel) else {
        return status(StatusCode::NOT_FOUND);
    };
    match fs::read(&path) {
        Ok(bytes) => Response::builder()
            .header(header::CONTENT_TYPE, files::mime_for(&path))
            .header(header::CACHE_CONTROL, "no-store")
            .body(bytes)
            .unwrap(),
        Err(_) => status(StatusCode::NOT_FOUND),
    }
}
