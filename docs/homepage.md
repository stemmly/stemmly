# Homepage (stemmly.app)

Die Seite, über die normale Anwender Stemmly finden, ausprobieren und
herunterladen. Sie liegt in [`apps/website`](../apps/website) und wird als
statische Seite auf GitHub Pages veröffentlicht.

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
├─ public/                  favicon.svg, og.png (Vorschaubild), robots.txt, CNAME
└─ src/
   ├─ config/site.ts        Betreiberangaben, Wege zum Unterstützen, Stand der Signierung
   ├─ i18n/de.ts, en.ts     alle Texte der Seiten (Englisch hat den Typ des Deutschen)
   ├─ content/help/de|en/   Anleitungen als Markdown, gleiche Dateinamen in beiden Sprachen
   ├─ views/                eine Datei je Seite; views/legal/ = Impressum, Datenschutz
   ├─ pages/[...path].astro verteilt alle Seiten in beiden Sprachen
   ├─ lib/release.ts        neueste Version für die Download-Seite (beim Bauen ermittelt)
   └─ assets/screenshots/   Bildschirmfotos der App (erzeugt, nicht von Hand bearbeiten)
```

Neuer Text: in `de.ts` **und** `en.ts`. Neue Anleitung: je eine Markdown-Datei
gleichen Namens in `content/help/de/` und `content/help/en/` (Kopf: `title`,
`summary`, `order`); ein Test prüft den Gleichlauf.

## Vor der Veröffentlichung: Betreiberangaben

In [`apps/website/src/config/site.ts`](../apps/website/src/config/site.ts)
stehen die Angaben, die nur der Betreiber machen kann:

| Angabe | Wofür |
|---|---|
| `legal.street`, `postalCode`, `city` | Impressum nach § 5 DDG: ladungsfähige Anschrift, kein Postfach |
| `legal.email` | Kontakt im Impressum und in der Datenschutzerklärung |
| `legal.phone` | optional: zweiter schneller Kontaktweg |
| `support.githubSponsors`, `liberapay`, `kofi` | Adressen der Profile; leer = wird nicht angeboten |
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

## Veröffentlichen (GitHub Pages)

Der Workflow [`website.yml`](../.github/workflows/website.yml) baut und
veröffentlicht die Seite. Er läuft von selbst erst, wenn das Repository
öffentlich ist (GitHub Pages gibt es für private Repositories nur in
bezahlten Tarifen); von Hand lässt er sich jederzeit starten.

Einmalig einzurichten:

1. Betreiberangaben eintragen (siehe oben) und committen.
2. Repository-Einstellungen → *Pages* → *Source*: **GitHub Actions**.
3. Dort als *Custom domain* `stemmly.app` eintragen und *Enforce HTTPS*
   einschalten, sobald das Zertifikat ausgestellt ist.
4. Beim Domain-Anbieter die DNS-Einträge für GitHub Pages setzen: für
   `stemmly.app` die vier A-Einträge (und AAAA-Einträge) aus der
   GitHub-Dokumentation „Managing a custom domain for your GitHub Pages
   site“, für `www` einen CNAME auf `stemmly.github.io`.
5. Empfohlen: die Domain in den Einstellungen der Organisation bestätigen
   (*Verified domains*), damit niemand sonst sie für Pages verwenden kann.

Die Datei `public/CNAME` nennt die Domain bereits.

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
  (`public/.well-known/org.flathub.VerifiedApps.txt`), Screenshots mit
  öffentlicher Adresse in `packaging/linux/app.stemmly.Stemmly.metainfo.xml`
- Eigene Dateien in der Online-Demo öffnen (bisher nur die Beispiel-Familie)
- Astro 7, sobald Node ≥ 22.23 überall vorausgesetzt werden kann
