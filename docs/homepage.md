# Homepage (stemmly.app)

Die Seite, über die normale Anwender Stemmly finden, ausprobieren und
herunterladen. Sie liegt in [`apps/website`](../apps/website) und wird als
statische Seite auf dem Webhosting bei netcup veröffentlicht.

Überblick: [README](../README.md) · Releases: [release.md](release.md)

## Auf einen Blick

```bash
npm run website:dev          # Entwicklungs-Server (http://localhost:4321)
npm run website:build        # Online-Demo + Seite bauen → apps/website/dist
npm run smoke:demo           # Online-Demo im Browser prüfen
npm run smoke:website        # Seite bauen und im Browser prüfen
npm run website:screenshots  # Bildschirmfotos der App neu erzeugen
```

- **Astro 6**, ohne JavaScript-Framework im Browser. Zwei winzige Skripte
  (Hinweis auf die andere Sprache, Erkennung des Betriebssystems auf der
  Download-Seite) laufen nur im Browser und übertragen nichts.
- **Deutsch unter `/`, Englisch unter `/en/`**, gleiche Seitennamen
  (`/download/` ↔ `/en/download/`). Die App verlinkt je nach Sprache
  (`src/lib/links.ts`).
- **Kein Tracking, keine Cookies, nichts von fremden Servern** — das sagt die
  Datenschutzerklärung zu, und `npm run smoke:website` prüft es.

## Aufbau

```
apps/website/
├─ astro.config.ts          Adresse, Sitemap, Online-Demo unter /demo/, Abbruch bei fehlendem Impressum
├─ public/                  favicon.svg, og.png (Vorschaubild), robots.txt, .htaccess (Webserver)
└─ src/
   ├─ config/site.ts        Betreiberangaben, Wege zum Unterstützen, Stand der Signierung
   ├─ i18n/de.ts, en.ts     alle Texte der Seiten (Englisch hat den Typ des Deutschen)
   ├─ content/help/de|en/   Anleitungen als Markdown, gleiche Dateinamen in beiden Sprachen
   ├─ content/learn/de|en/  Bereich „Wissen“ (/learn/): Beiträge zu Fragen, mit denen Menschen suchen
   ├─ views/                eine Datei je Seite; views/legal/ = Impressum, Datenschutz
   ├─ pages/[...path].astro verteilt alle Seiten in beiden Sprachen
   ├─ lib/release.ts        neueste Version für die Download-Seite (beim Bauen ermittelt)
   ├─ lib/structured.ts     strukturierte Angaben für Suchmaschinen (Start- und Download-Seite)
   └─ assets/screenshots/   Bildschirmfotos der App (erzeugt, nicht von Hand bearbeiten)
```

Neuer Text: in `de.ts` **und** `en.ts`. Neue Anleitung: je eine Markdown-Datei
gleichen Namens in `content/help/de/` und `content/help/en/` (Kopf: `title`,
`summary`, `order`); ein Test prüft den Gleichlauf.

Neuer Beitrag im Bereich „Wissen“: genauso in `content/learn/de/` und
`content/learn/en/`. `summary` ist zugleich die Beschreibung für Suchmaschinen
(höchstens 160 Zeichen); wahlweise `shot` und `shotAlt` für ein Bildschirmfoto
unter der Einleitung. Die Hilfe erklärt das Programm Schritt für Schritt,
„Wissen“ beantwortet Fragen wie „Wie öffne ich eine GEDCOM-Datei?“. Am Ende
jedes Beitrags stehen von selbst Download und Online-Demo. Die Startseite
listet alle Beiträge unter „Gut zu wissen“ von selbst auf.

Start- und Download-Seite tragen im Kopf strukturierte Angaben nach schema.org
(`SoftwareApplication`): Name, Beschreibung, Systeme, kostenlos, Lizenz und –
wenn beim Bauen ermittelt – die Version. Dort stehen nur Angaben, die auch auf
der Seite zu lesen sind; Bewertungen oder Nutzerzahlen gehören nicht hinein.

## Vor der Veröffentlichung: Betreiberangaben

In [`apps/website/src/config/site.ts`](../apps/website/src/config/site.ts)
stehen die Angaben, die nur der Betreiber machen kann:

| Angabe | Wofür |
|---|---|
| `legal.street`, `postalCode`, `city` | Impressum nach § 5 DDG: ladungsfähige Anschrift, kein Postfach |
| `legal.email` | Kontakt im Impressum und in der Datenschutzerklärung |
| `legal.phone` | optional: zweiter schneller Kontaktweg |
| `support.githubSponsors`, `liberapay`, `kofi` | Adressen der Profile; leer = wird nicht angeboten |
| `hosting` | Anbieter, Standort und Speicherdauer der Server-Protokolle (Datenschutzerklärung) |
| `signpath` | `true`, sobald die Windows-Signatur über die SignPath Foundation läuft |

Solange Pflichtangaben fehlen, zeigt die Seite in Impressum und
Datenschutzerklärung einen roten Entwurfshinweis, und der Build für die
Veröffentlichung (`STEMMLY_SITE_STRICT=1`) **bricht ab**. Die Angaben stehen
danach öffentlich im Repository und auf der Seite — das verlangt das Gesetz
ohnehin.

**Rechtstexte:** Impressum und Datenschutzerklärung beschreiben, was die Seite
tatsächlich tut. Sie sind sorgfältig geschrieben, aber keine Rechtsberatung;
vor der Veröffentlichung einmal selbst lesen und im Zweifel prüfen lassen.
Ändert sich das Verhalten der Seite (ein Analysewerkzeug, eine Schrift von
außen, ein Kontaktformular), muss die Erklärung **zuerst** angepasst werden.

**Unterstützen:** Die Wege erscheinen erst, wenn eine Adresse eingetragen ist
**und** es eine veröffentlichte Version gibt. Die Seite sagt ausdrücklich,
dass es keine Spende im steuerlichen Sinn ist.

## Download-Seite

Die neueste Version wird **beim Bauen** über die GitHub-API ermittelt
(`lib/release.ts`), nicht im Browser der Besucher. Deshalb baut der Workflow
die Seite neu, sobald ein Release veröffentlicht oder zurückgezogen wird.
Entwürfe und Vorabversionen werden nicht angeboten. Gibt es noch kein
Release, zeigt die Seite stattdessen den Hinweis „in Vorbereitung“.

Lokale Builds fragen nicht im Netz nach. Zum Ansehen mit einer Version:

```bash
STEMMLY_RELEASE_FILE=$PWD/testdata/release/github-latest.json npm run website:build
```

## Online-Demo

`npm run build:demo` baut die Web-App im Modus `demo` (`vite --mode demo`):
ohne Server und ohne Anmeldung, mit der erfundenen Beispiel-Familie
(`testdata/musterfamilie.ged` samt Fotos). Alles bleibt im Browser;
„Speichern“ lädt die GEDCOM-Datei herunter. Die Homepage legt das Ergebnis
unter `/demo/` ab; `?lang=de|en` wählt die Sprache. Was im Demo-Modus anders
ist, steht in `src/lib/demo.svelte.ts` und überall, wo `IS_DEMO` abgefragt
wird.

## Bildschirmfotos

`npm run website:screenshots` (bei laufendem `npm run dev:desktop-ui`) erzeugt
die Bilder beider Sprachen aus der echten Oberfläche mit der
Beispiel-Familie, dazu das Vorschaubild `public/og.png`. Nach sichtbaren
Änderungen an der App neu erzeugen und die Bilder mit committen. Es sind
ausschließlich erfundene Personen zu sehen.

## Veröffentlichen (Webhosting bei netcup)

Die Seite liegt auf dem Webhosting bei netcup (Plesk, Server `af91b.netcup.net`,
Verzeichnis `/stemmly.app/httpdocs`), nicht bei GitHub Pages: So bleiben die
Verbindungsdaten der Besucher bei einem deutschen Anbieter, und die Seite kann
online gehen, bevor das Repository öffentlich ist.

Der Workflow [`website.yml`](../.github/workflows/website.yml) baut Seite und
Demo bei Änderungen auf `main` und bei jedem Release und lädt sie per FTPS
(TLS mit geprüftem Zertifikat) hoch; `lftp mirror --delete` entfernt dabei
Dateien, die es nicht mehr gibt (außer `.well-known/` für Let's Encrypt).
Danach prüft er einige Adressen der echten Seite. Fehlen die Zugangsdaten,
baut er nur.

Schlägt das Hochladen fehl, sagt die Fehlermeldung, woran es lag: „nicht
erreichbar“ (der Rechner von GitHub kam nicht zum Webhosting durch – meist
vorübergehend, dann den Lauf mit `gh run rerun <id> --failed` wiederholen,
so geschehen am 17.12.2026) oder „Anmeldung abgelehnt“ (Passwort im Secret
prüfen). Bis zu einem erfolgreichen Lauf bleibt die alte Fassung online.

Einmalig eingerichtet (Stand 14.12.2026, siehe `PLAN-RELEASE.md`):

1. **DNS** (netcup CCP → Domains → stemmly.app → CloudDNS): Vorlage des
   Webhostings – `@`, `*` und `mail` zeigen auf den Webhosting-Server, dazu
   MX, SPF und DKIM für die E-Mail-Weiterleitungen.
2. **Zertifikat** (Plesk → stemmly.app → SSL/TLS-Zertifikate): Let's Encrypt
   für `stemmly.app` und `www.stemmly.app`, verlängert sich selbst. In den
   Hosting-Einstellungen leitet Plesk HTTP per 301 auf HTTPS um.
3. **Webstatistik aus** (Hosting-Einstellungen → Webstatistiken: *Deaktiviert*) –
   die Datenschutzerklärung sagt zu, dass keine Besuche gezählt werden.
4. **Protokolle** (Protokolle → Protokollrotation): täglich, höchstens 6 alte
   Dateien – passend zu `hosting.logDays` (7) in `site.ts`.
5. **Eigenes FTP-Konto** `stemmly-deploy` mit Basisverzeichnis `/stemmly.app`
   (Plesk → FTP-Zugang), nicht der Systembenutzer: Der hat Zugriff auf alle
   Domains des Hostings. Der Workflow lädt relativ dazu nach `httpdocs/`.
   Der Benutzername steht im Workflow (`FTP_USER`), das Passwort als
   Repository-Secret `WEBSITE_FTP_PASSWORD` – am sichersten über GitHub →
   Settings → Secrets and variables → Actions oder in einem eigenen Terminal
   mit `gh secret set WEBSITE_FTP_PASSWORD -R stemmly/stemmly` (fragt den
   Wert ab; ohne Terminal speichert `gh` einen leeren Wert). Lehnt der Server
   die Anmeldung ab, bricht der Workflow mit einem eindeutigen Hinweis ab.
6. **Auftragsverarbeitung:** Vertrag mit netcup nach Art. 28 DSGVO (CCP →
   Stammdaten → Auftragsverarbeitung, besteht seit 11.12.2026); Anhang 3 muss
   „Besucher der Website“ und Verkehrsdaten enthalten – die
   Datenschutzerklärung beruft sich darauf.

7. **Apache & nginx** (Plesk → stemmly.app → Apache & nginx): „Intelligente
   Bearbeitung statischer Dateien“ und „Statische Dateien direkt durch nginx
   bedienen“ aus, nginx-Caching aus. Sonst liefert nginx die Seiten ohne die Kopfzeilen aus
   der `.htaccess` aus (bei HEAD-Anfragen fällt das nicht auf; der Workflow
   prüft deshalb mit GET).

[`public/.htaccess`](../apps/website/public/.htaccess) regelt Fehlerseite,
Weiterleitung von `www` auf `stemmly.app`, Sicherheits-Kopfzeilen (HSTS,
`nosniff`, für `/demo/` eine CSP nur für eigene Bilder) und das
Zwischenspeichern. Die Online-Demo speichert nichts im Browser
(`src/lib/storage.ts`) und lädt keine Bilder von fremden Servern
(`src/lib/media.ts`) – so steht es in der Datenschutzerklärung.

Solange das Repository privat ist, steht in `site.ts` `repoPublic: false`:
Impressum und Datenschutzerklärung sagen dann „wird auf GitHub
veröffentlicht“ und nennen für Fehlermeldungen die E-Mail-Adresse. Beim
Öffentlichmachen auf `true` setzen.

## Tests

- `npm test` — Bausteine ohne Browser (`apps/website/src/lib/site.test.ts`):
  Download-Liste, Pflichtangaben, Adressen, Gleichlauf der Anleitungen.
- `npm run smoke:website` — baut die Seite dreimal (Entwurf; Veröffentlichung
  ohne Impressum, die abbrechen muss; Veröffentlichung mit Beispielangaben und
  Release) und prüft im Browser alle Seiten: Verweise, Überschriften,
  Sprachfassungen, Tastaturbedienung, schmale Bildschirme, Download mit
  Erkennung des Betriebssystems, Unterstützen, Impressum, Fehlerseite, Demo.
- `npm run smoke:demo` — die Online-Demo unter `/demo/`: lädt ohne Anmeldung,
  keine Anfrage an eine API oder fremde Adresse.
- Die CI baut Demo und Seite bei jedem Push (als Entwurf).

## Offen

- Bildschirmfotos im dunklen Design und ein kurzer Film auf der Startseite
- Nachweis der Domain für Flathub
  (`public/.well-known/org.flathub.VerifiedApps.txt`) – erst, falls Stemmly
  dort eingereicht wird (zurückgestellt, siehe `packaging/flatpak/README.md`)
- Eigene Dateien in der Online-Demo öffnen (bisher nur die Beispiel-Familie)
- Astro 7, sobald Node ≥ 22.23 überall vorausgesetzt werden kann
