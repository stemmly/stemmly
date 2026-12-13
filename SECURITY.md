# Sicherheit / Security

## Deutsch

Stammbäume enthalten Daten lebender Menschen. Sicherheitslücken bitte **nicht
öffentlich** als Issue melden, sondern vertraulich über
[„Report a vulnerability“](https://github.com/stemmly/stemmly/security/advisories/new)
(GitHub Security Advisories).

Hilfreich sind: betroffene Version und Plattform (Desktop, selbst gehosteter
Server), Schritte zum Nachvollziehen und die mögliche Auswirkung. Bitte keine
echten Personendaten mitschicken.

Wir bestätigen den Eingang innerhalb von 7 Tagen und melden uns mit einer
Einschätzung. Unterstützt wird jeweils die neueste veröffentlichte Version.

**Updates:** Die Desktop-App lädt Updates nur aus den GitHub-Releases dieses
Projekts und spielt sie nur ein, wenn ihre Signatur zum Schlüssel passt, der
in der App steckt. Jedes Release enthält außerdem `SHA256SUMS` mit den
Prüfsummen aller Dateien. Ablauf und Schlüssel: [`docs/release.md`](docs/release.md).

## English

Family trees contain data about living people. Please **do not report
vulnerabilities in public issues**; use
[“Report a vulnerability”](https://github.com/stemmly/stemmly/security/advisories/new)
(GitHub Security Advisories) instead.

Please include the affected version and platform (desktop, self-hosted
server), steps to reproduce and the potential impact. Do not send real
personal data.

We acknowledge reports within 7 days. Only the latest release is supported.

**Updates:** the desktop app downloads updates only from this project's
GitHub releases and installs them only if their signature matches the key
built into the app. Every release also contains `SHA256SUMS` with the
checksums of all files. Process and keys (German): [`docs/release.md`](docs/release.md).
