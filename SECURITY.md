# Sicherheit

Risk Tower ist eine statische Seite auf GitHub Pages. Es gibt kein Backend, keine Konten, keine Cookies und kein Tracking. Der Spielstand liegt nur im Browser (`localStorage`).

## Lücke melden

Bitte keine öffentliche Issue eröffnen. Melde Sicherheitslücken vertraulich über **Security → Report a vulnerability** in diesem Repository (GitHub Private Vulnerability Reporting).

Hilfreich sind: betroffene Adresse oder Datei, Schritte zum Nachstellen und, falls vorhanden, der Fehlerbericht aus dem Spiel («Fehlerbericht kopieren»).

## Unterstützte Version

Nur der aktuelle Stand auf `main` und die daraus veröffentlichte Seite werden korrigiert.

## Was das Projekt selbst tut

Die Regeln stehen in [CLAUDE.md](CLAUDE.md), Abschnitt «Sicherheit»: Content Security Policy in `index.html`, Prüfung aller Eingaben mit Zod, kein `innerHTML`, keine Ressourcen von Dritten zur Laufzeit, `npm audit` und Dependabot in der CI.
