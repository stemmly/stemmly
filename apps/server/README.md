# @stemmly/server

Node.js-Server (Fastify + Drizzle + PostgreSQL) für Stemmly zum Selbst-Hosten:
Konten, gemeinsame Bäume mit Rollen, Versionen und Fotos.
Stand: **Phase 7** — Usermanagement (Phase 2), Bäume als Dokument
(Upload/Laden/Speichern mit Versionierung, Phase 3), serverseitige Medien
(Upload/autorisierte Auslieferung, Phase 5), Freigabe mit Rollen
(`owner`/`editor`/`viewer`, Phase 6) und Deployment (Frontend-Auslieferung,
Docker, Phase 7). Siehe `../../PLAN.md`.

## Einrichtung

```bash
cp .env.example .env          # Werte bei Bedarf anpassen
docker compose up -d          # Postgres auf localhost:5544
npm run db:push -w @stemmly/server   # Schema in die DB übertragen
npm run dev -w @stemmly/server       # Server auf :3001
```

(`npm install` einmalig im Repo-Wurzelverzeichnis genügt — Workspaces.)

## Verifizieren

```bash
npm run smoke -w @stemmly/server         # Auth-Flow (braucht DB)
npm run smoke:trees -w @stemmly/server   # Baum-CRUD inkl. Versionskonflikt
npm run smoke:media -w @stemmly/server   # Medien-Upload, Auslieferung, Zugriffsschutz
npm run smoke:members -w @stemmly/server # Freigabe, Rollenrechte, Entzug
npm run smoke:versions -w @stemmly/server # Versionsverlauf, Wiederherstellen, Einstellungen
```

Entfernte Medien-Verweise (z. B. ablaufende MyHeritage-URLs) eines gespeicherten
Baums in den lokalen Storage retten:

```bash
npm run rescue:media -w @stemmly/server -- <tree-id>
```

## API

**Auth (Phase 2)**

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/health` | Liveness |
| POST | `/api/auth/register` | `{ email, password }` → 201, setzt Session-Cookie |
| POST | `/api/auth/login` | `{ email, password }` → 200, setzt Session-Cookie |
| POST | `/api/auth/logout` | beendet Session, löscht Cookie |
| GET | `/api/auth/me` | aktueller Nutzer (401 ohne Session) |

**Bäume (Phase 3, alle erfordern Anmeldung)**

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/trees` | eigene + geteilte Bäume (Metadaten inkl. Rolle, Eigentümer-E-Mail) |
| POST | `/api/trees` | `{ name?, gedcomText }` → 201; validiert via `@stemmly/gedcom-core` |
| GET | `/api/trees/:id` | Baum inkl. GEDCOM-Text laden (Antwort enthält `role`); ab `viewer` |
| PUT | `/api/trees/:id` | `{ gedcomText, version, force? }` speichern; ab `editor` (sonst 403), 409 bei Versionskonflikt, 422 bei GEDCOM-Problemen (außer `force`) |
| DELETE | `/api/trees/:id` | Baum löschen; nur `owner` (sonst 403) |

**Freigabe mit Rollen (Phase 6, alle erfordern Anmeldung + Baumzugriff)**

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/trees/:id/members` | Eigentümer + Mitglieder auflisten (ab `viewer`) |
| POST | `/api/trees/:id/members` | `{ email, role: editor\|viewer, seeLiving? }` einladen; nur `owner`; 404 falls E-Mail nicht registriert |
| PATCH | `/api/trees/:id/members/:userId` | `{ role?, seeLiving? }` ändern; nur `owner` |
| DELETE | `/api/trees/:id/members/:userId` | Freigabe entziehen; `owner` oder Mitglied selbst (Austritt) |

**Versionsverlauf (Plan 1.4, alle erfordern Anmeldung + Baumzugriff)**

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/trees/:id/versions` | Verlauf ohne Text, neueste zuerst: Version, Zeitpunkt, Autor, Größe, Änderungen (ab `viewer`) |
| GET | `/api/trees/:id/versions/:v` | GEDCOM-Text eines Stands (ab `viewer`) |
| POST | `/api/trees/:id/versions/:v/restore` | `{ version }` (= aktuelle Version) → Stand als **neue** Version speichern; ab `editor`, 409 bei Versionskonflikt |

Jeder Upload und jedes Speichern legt einen Eintrag in `tree_versions` an
(in derselben Transaktion wie das Speichern), mit einer Kurzfassung der
Änderungen („2 Personen geändert, 1 Familie neu“). Bäume aus der Zeit vor dem
Verlauf bekommen beim ersten Speichern ihren Ausgangsstand nachgetragen.
Aufbewahrung: die letzten `VERSIONS_KEEP_LAST` Stände (Standard 50) und je
Kalendertag der letzte Stand für `VERSIONS_KEEP_DAYS` Tage (Standard 90).

**Baum-Einstellungen (Plan 0.2)**

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/trees/:id/settings` | Einstellungen (z. B. „geprüft“-Markierungen); ohne Eintrag Standardwerte (ab `viewer`) |
| PATCH | `/api/trees/:id/settings` | oberste Schlüssel ersetzen (atomar per `jsonb \|\|`); ab `editor`, max. 512 KB |

Schema und Normalisierung: `@stemmly/gedcom-core` (`settings.ts`).
Unbekannte Schlüssel bleiben erhalten.

**Datenschutz-Sicht (Plan 2.3):** Leser (`viewer`) ohne `seeLiving` erhalten
bei `GET /api/trees/:id` und `GET …/versions/:v` eine mit `privatize()`
bereinigte Fassung (Antwort enthält dann `privacy: { filtered, living }`);
der Foto-Endpunkt liefert ihnen nur Bilder, die in der bereinigten Fassung
noch vorkommen (sonst 404). Modus, Namensbehandlung und Altersgrenze stehen in
den Baum-Einstellungen (`privacy`). Smoke: `npm run smoke:privacy -w @stemmly/server`.

**DSGVO:** Beim Löschen eines Baums werden Versionsverlauf, Einstellungen,
Medien-Einträge und Freigaben per `ON DELETE CASCADE` mitgelöscht. Der
Verlauf enthält vollständige frühere Stände (auch gelöschte Personen), bis die
Aufbewahrungsregel sie ausdünnt.

**Medien (Phase 5, alle erfordern Anmeldung + Baumzugriff)**

| Methode | Pfad | Zweck |
|---|---|---|
| POST | `/api/trees/:id/media?name=<datei>` | Rohbild als Body (Content-Type = Bildtyp) hochladen → 201 `{ media: { relPath, mime, size } }`; 415 bei unzulässigem Typ, 413 ab 20 MB |
| GET | `/api/trees/:id/media/<relpath>` | Bild autorisiert ausliefern; 404 unbekannt, 400 bei Pfad-Traversal |

Passwörter werden mit argon2 gehasht; Sessions liegen in `sessions`, das
Cookie `sid` ist httpOnly. Bäume werden als GEDCOM-Dokument in `trees`
gehalten; `version` realisiert optimistisches Sperren beim Speichern.
Medien-Dateien liegen im Storage (`MEDIA_DIR`, später S3); die Tabelle `media`
verknüpft den relativen GEDCOM-Pfad (`relPath`, pro Baum eindeutig) mit dem
internen `storageKey`. Es gibt keinen statischen Mount — jeder Abruf prüft
Zugriff und wehrt Pfad-Traversal ab.

**Zugriffsmodell (Phase 6):** Der Eigentümer steht in `trees.ownerId` (Rolle
`owner`, implizit); zusätzliche Freigaben (`editor`/`viewer`) liegen in
`tree_members`. Jeder Endpunkt ermittelt die Rolle (`getRole`) und prüft das
nötige Mindestniveau (`viewer` lesen, `editor` speichern/Medien hochladen,
`owner` löschen/verwalten). Kein Zugriff → 404 (Existenz wird nicht verraten),
zu geringe Rolle → 403.

## Selbst hosten (Produktion)

In Produktion liefert der Server das gebaute Frontend (Vite-`dist/`) aus
demselben Origin aus (`STATIC_DIR` gesetzt), sodass Session-Cookies gleiche
Herkunft bleiben und kein CORS nötig ist. Unbekannte Pfade ohne `/api`-Präfix
liefern `index.html` (SPA-Fallback). Wird das Frontend getrennt gehostet,
`CORS_ORIGIN` setzen (dann Cookies `SameSite=None; Secure`). Hinter einem
TLS-terminierenden Reverse-Proxy `TRUST_PROXY=true` setzen; `COOKIE_SECRET` ist
in Produktion zwingend hoch-entropisch zu wählen.

Container-Stack (Postgres + App in einem Node-Prozess) liegt in der
Monorepo-Wurzel:

```bash
# in der Repository-Wurzel — Secrets als Umgebungsvariablen übergeben
export POSTGRES_PASSWORD=… COOKIE_SECRET=…
docker compose -f docker-compose.prod.yml run --rm migrate   # Schema anlegen (einmalig)
docker compose -f docker-compose.prod.yml up -d --build       # App auf :3001
```

> **Installationen aus der Zeit vor der Umbenennung in Stemmly** (Datenbank
> und Benutzer `stammbaum`): Die neue `docker-compose.prod.yml` legt ein neues
> Projekt `stemmly` mit eigener Datenbank an. Bestehende Daten mit
> `pg_dump`/`pg_restore` übertragen oder die bisherige Compose-Datei weiter
> nutzen.
