# Umbauplan: Von lokaler Browser-App zur Web-App mit Node.js-Backend

Ziel: Aus der heutigen reinen Client-App (Svelte 5 + Vite, „keine
Server-Komponente") wird eine normale Web-App mit Node.js-Backend und
Mehrbenutzer-Verwaltung.

## Getroffene Entscheidungen

| Thema | Entscheidung |
|---|---|
| **Datenhaltung** | GEDCOM als Dokument — pro Baum wird der `.ged`-Text als Ganzes gespeichert, serverseitig geparst/serialisiert. Erhält den verlustfreien Round-Trip. |
| **Zugriffsmodell** | Bäume teilen mit Rollen — Eigentümer kann Bäume für andere Nutzer freigeben (Rollen: `owner` / `editor` / `viewer`). |
| **Authentifizierung** | E-Mail + Passwort (gehasht mit argon2), Session-Cookies. |

## Ausgangslage (Analyse)

Klare Trennung im Bestand, die den Umbau stark vereinfacht:

- **`src/lib/gedcom/`** — parser, serializer, model, edit, dates, notes.
  Komplett UI- und browserunabhängiges TypeScript. **1:1 auf dem Backend
  wiederverwendbar** — der größte Hebel.
- **`src/lib/state.svelte.ts`** — hält Modell, Undo/Redo (serialisierte
  Snapshots) und `save()`. Browsergebunden.
- **Zu ersetzende Browser-APIs:**
  - `fileio.ts` — File System Access API (Öffnen/Zurückschreiben der `.ged`)
  - `media.ts` — relative Medienpfade über Directory-Handle bzw. `/@fs`-Devpfad
  - Hash-Routing und `?ged=`-Devkomfort in `App.svelte`

## Zielarchitektur

```
Monorepo (npm workspaces, Wurzel = bisherige App)
├─ packages/gedcom-core/     ← src/lib/gedcom/* (geteilt Frontend + Backend)
├─ apps/server/  (Node.js)   ← REST-API, Auth, Storage, Medien
│   └─ Postgres + Dateispeicher (später S3)
└─ (Web-App vorerst in der Wurzel; späterer Umzug nach apps/web/)
```

## Datenmodell (DB, Postgres)

| Tabelle | Felder (Kern) |
|---|---|
| `users` | id, email (unique), password_hash, created_at |
| `sessions` | id, user_id, expires_at |
| `trees` | id, owner_id, name, gedcom_text, version, updated_at |
| `tree_members` | tree_id, user_id, role (`owner`/`editor`/`viewer`) |
| `media` | id, tree_id, rel_path, mime, size, storage_key |

`gedcom_text` ist die Quelle der Wahrheit pro Baum. `version` (Integer)
ermöglicht optimistisches Sperren beim Speichern.

## Backend (Node.js)

**Stack:** Node + Fastify (oder Express), TypeScript, Postgres (Prisma/Drizzle),
Session-Cookies (httpOnly), argon2 für Passwort-Hashes. Medien als Dateien auf
Disk mit Storage-Abstraktion (später S3).

**API-Skizze:**

- Auth: `POST /api/auth/register`, `/login`, `/logout`, `GET /api/auth/me`
- Bäume: `GET /api/trees` (eigene + geteilte), `POST /api/trees` (Upload `.ged`),
  `GET /api/trees/:id`, `PUT /api/trees/:id` (Speichern, `version`-Check → 409
  bei Konflikt), `DELETE /api/trees/:id`
- Freigabe: `POST /api/trees/:id/members` (per E-Mail einladen, Rolle),
  `PATCH`/`DELETE` Mitglied
- Medien: `POST /api/trees/:id/media` (Upload),
  `GET /api/trees/:id/media/:relpath` (autorisiert ausliefern)

Jeder Baum-Endpoint prüft Mitgliedschaft + Rolle (viewer = nur GET).
Server-Speichern validiert mit `validate()` aus `edit.ts` vor dem Schreiben.

## Frontend-Änderungen

Views, Layout, Stammbaum und Editor-UI bleiben unverändert. Ersetzt werden nur
die Ränder:

1. **`fileio.ts` → API-Client.** Öffnen = `GET /api/trees/:id`,
   Speichern = `PUT`. `app.save()` ruft den API-Client statt
   `fileHandle.createWritable()`. Undo/Redo bleibt clientseitig.
2. **`media.ts`** löst relative Pfade gegen `GET /api/trees/:id/media/:relpath`
   auf. Foto-Upload → `POST …/media`.
3. **Neue Seiten:** Login/Registrierung, „Meine Bäume" (eigene + geteilte mit
   Rollenbadge), `.ged`-Upload, Freigabe-Dialog. Routing um Baum-ID erweitern.
4. **Konfliktbehandlung** beim Speichern (409 → „Baum wurde zwischenzeitlich
   geändert").

## Umsetzung in Phasen

Alle Phasen abgeschlossen.

1. ✅ **Monorepo + `gedcom-core` extrahieren.** `src/lib/gedcom/*` in eigenes
   Package, Frontend importiert daraus. Tests laufen weiter. (risikoarm)
2. ✅ **Backend-Grundgerüst:** Server, DB, `users` + `sessions`, Auth, argon2,
   Session-Cookies.
3. ✅ **Bäume als Dokument:** `trees`-Tabelle, Upload/`GET`/`PUT` mit
   Versionierung, Server-Validierung über `gedcom-core`.
4. ✅ **Frontend an API anbinden:** `fileio.ts`/`save()` umstellen, Login-Flow,
   Baum-Übersicht, Upload. Ende-zu-Ende mit einem Nutzer.
5. ✅ **Medien serverseitig:** Upload-/Ausgabe-Endpoints, `media.ts` umstellen,
   Foto-Editor anbinden. `rescue-media.ts` als Server-Job/CLI.
6. ✅ **Freigabe mit Rollen:** `tree_members`, Einladung per E-Mail,
   Berechtigungsprüfung, Rollen-UI. Eigentümer über `trees.ownerId` (implizit
   `owner`), zusätzliche `editor`/`viewer` in `tree_members`; Rolle pro Anfrage
   über `getRole`. Smoke-Test: `smoke:members`.
7. ✅ **Deployment:** Backend liefert das Frontend-Build aus demselben Origin
   aus (`STATIC_DIR`, SPA-Fallback), optional CORS für getrenntes Hosting,
   Cookie-Flags (`SameSite`/`Secure`) und `TRUST_PROXY` reverse-proxy-tauglich.
   `Dockerfile` + `docker-compose.prod.yml` (Postgres + App + Medien-Volume).

## Risiken / wichtige Punkte

- **Nebenläufigkeit:** „GEDCOM als Dokument" ersetzt die ganze Datei. Zwei
  gleichzeitige Editoren am selben Baum → ohne Schutz verliert der zweite Save.
  `version`-Check (optimistisches Sperren) ist Pflicht.
- **Sicherheit:** Medien autorisiert ausliefern (kein direkter Static-Mount),
  Pfad-Traversal bei `relpath` verhindern, Upload-Größe/Mime begrenzen,
  Rate-Limiting auf Auth.
- **DSGVO:** Genealogie = personenbezogene Daten lebender Personen.
  Export/Löschung pro Nutzer und Baum einplanen (`.ged`-Download bleibt).
- **Aufwandsschwerpunkt:** Phasen 4–6 (Frontend-Anbindung, Medien, Freigabe).
  Der GEDCOM-Kern wird nur verschoben, nicht neu geschrieben.

---

# Ergänzung: Desktop-App (Tauri 2)

Ziel: Die App zusätzlich als Desktop-App für Linux, macOS und Windows — rein
lokal (Variante A: Datei + `medien/`-Ordner, kein Login), so gebaut, dass eine
spätere optionale Server-Anbindung (Variante C) möglich bleibt.

| Thema | Entscheidung |
|---|---|
| **Technik** | Tauri 2 (Rust + System-WebView). Svelte-UI und `gedcom-core` bleiben unverändert; kein Neuschreiben in einer Rust-GUI. |
| **Aufgabenteilung** | Frontend parst/bearbeitet wie bisher; Rust nur Datei-I/O, Medien-Protokoll, Dialoge. `gedcom-core` wird nicht nach Rust portiert. |
| **Plattform-Schicht** | `src/lib/platform/` kapselt Dialoge, Dateiausgabe und Tauri-Aufrufe; Auswahl per `vite --mode desktop`. Im Web-Build ersetzt ein Stub die Tauri-Schicht. |

Phasen:

1. ✅ Plattform-Schicht, `confirm`/`alert` → asynchrone Dialoge, File System
   Access API entfernt (Web-Verhalten unverändert, Web-E2E grün).
2. ✅ Tauri-Gerüst `apps/desktop/` (Konfiguration, Rechte, Icons, Dateizuordnung).
3. ✅ Rust-Befehle: Öffnen/Speichern (atomar, `.bak`, Konflikt), Startdatei,
   „Zuletzt geöffnet", Fenstertitel, Schließen-Schutz, Drag&Drop.
4. ✅ Medien lokal: Protokoll `gedmedia:`, Foto-Import, „Fotos sichern".
5. ◐ Linux gebaut und getestet (Ubuntu 24.04: `.deb`, `.rpm`, `.AppImage`;
   Öffnen, Speichern byte-genau, `.bak`, Konflikt, Fotos in der echten App).
   CI-Matrix (`.github/workflows/desktop.yml`) angelegt; macOS-/Windows-Build
   und -Test stehen aus.
6. ☐ Optional: Server-Verbindung als zweite Quelle in der Desktop-App.

---

# Ergänzung: Auswertungen und Ausgabe (Web + Desktop)

Umgesetzt in der empfohlenen Reihenfolge; Logik jeweils in `gedcom-core`
(Unit-Tests), Oberfläche gemeinsam für Web und Desktop.

1. ✅ **Forschungs-Cockpit & Plausibilitätsprüfung** — Ansicht „Prüfen“,
   Prüfhinweise im Detailpanel, „geprüft“-Markierung (localStorage).
2. ✅ **Beziehungsrechner** — Ansicht „Verwandtschaft“, Button im Detailpanel.
3. ✅ **Druck/PDF & Datenschutz-Export** — jsPDF + svg2pdf (lazy geladen),
   Poster-Kachelung; Desktop speichert Binärdaten über `write_binary_file`
   (roher IPC-Body). Export-Dialog „Exportieren…“.
4. ✅ **Karte & Orts-Bereinigung** — Ansicht „Karte“ (d3-geo, Natural Earth),
   Reiter „Orte bereinigen“; Offline-Geokodierung mit GeoNames
   (`npm run geo:build`), Koordinaten als `PLAC/MAP/LATI/LONG`.

Tests: `npm test` (Kern), `npm run smoke:features` (Browser, Desktop-Frontend
mit nachgebildeter Tauri-IPC), `npm run smoke:web` (gegen den Server).

Offen / Ideen: Datenschutz auch für Freigaben in der Web-App (Leserolle sieht
Lebende anonymisiert), Fotos in PDF-Diagrammen, Nachkommen-Tafel,
Zeitachse auf der Karte animieren.

---

# Ergänzung: Verbesserungen nach Gramps-Vergleich

Eigener Umsetzungsplan mit Checkliste: `PLAN-VERBESSERUNGEN.md`.

---

# Ergänzung: Erweiterungen nach 1.0

Eigener Umsetzungsplan mit festgelegter Reihenfolge: `PLAN-ERWEITERUNGEN.md`
(Suchlinks zu Archiven, GEDCOM 7/GEDZIP, Zeitleiste, Personen auf Gruppenfotos,
Familienchronik als Buch).
