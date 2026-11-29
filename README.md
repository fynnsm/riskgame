# Risk Tower

Browser-Game und E-Learning zum Thema «Risikomanagement mit AI» (HWZ, Modul Project Management). Du führst ein IT-Projekt durch die fünf Schritte des Risikomanagements: Risiken identifizieren, bewerten, Massnahmen planen, überwachen und die Grenzen der AI erkennen. Dein Risikoregister begleitet dich durch alle fünf Phasen, und ein Turm zeigt, wie das Projekt steht. Deine Entscheide verändern Budget, Zeit und Stabilität. Fällt eine Anzeige auf null, stürzt der Turm ein, und die Phase beginnt neu.

## Starten

Voraussetzung: Node.js 24 (siehe `.nvmrc`).

```bash
npm install
npm run dev
```

Danach die angezeigte Adresse im Browser öffnen. Lokal sind auch Fälle im Status `entwurf` sichtbar.

Nützliche Adressen:

- `/?renderer=none` startet den Einfach-Modus ohne 3D.
- `/?klassik=1` öffnet das frühere Spiel mit fünf Leveln.
- `/?seed=123` legt die Ziehung des ersten Durchgangs fest (zum Nachstellen eines Fehlers).

## Befehle

| Befehl                     | Zweck                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------- |
| `npm run dev`              | Lokaler Entwicklungsserver                                                                        |
| `npm run build`            | Produktions-Build nach `dist/`                                                                    |
| `npm run check`            | Typprüfung, Lint, Unit-Tests, Inhaltsprüfung, Balance, Build                                      |
| `npm run test:e2e`         | End-to-End-Tests in Handy- und Laptop-Grösse (einmalig vorher: `npx playwright install chromium`) |
| `npm run validate:content` | Inhaltsdateien prüfen                                                                             |
| `npm run simulate:balance` | Balance pro Level simulieren                                                                      |
| `npm run content:report`   | Zahlen zu den Inhalten ausgeben und `docs/CONTENT-REPORT.md` schreiben                            |
| `npm run format`           | Code formatieren                                                                                  |

## Fälle schreiben

Die Inhalte des Projekts liegen in `content/projekt/` (`projekt.json` und `phase-1.json` bis `phase-5.json`), die des früheren Spiels in `content/levels/`. Wie ein Fall aussieht und wie man ihn mit einem LLM ins richtige Format bringt, steht in [docs/IMPORT.md](docs/IMPORT.md). Nach jeder Änderung `npm run validate:content` und `npm run simulate:balance` ausführen.

Alle Fälle in dieser Version sind Entwürfe von Claude (`autor: "CL"`, `status: "entwurf"`). Sie sind fachlich nicht geprüft und dazu da, ersetzt oder überarbeitet zu werden.

## Veröffentlichen

Der Workflow `.github/workflows/ci.yml` prüft jeden Push und Pull Request. Die Veröffentlichung auf GitHub Pages ist vorbereitet, aber ausgeschaltet. Zum Einschalten:

1. Repository öffentlich stellen (GitHub Pages ist im Gratis-Plan nur für öffentliche Repositories verfügbar).
2. Unter Settings → Pages als Quelle «GitHub Actions» wählen.
3. Unter Settings → Secrets and variables → Actions → Variables die Variable `PAGES_ENABLED` mit dem Wert `true` anlegen.
4. Solange die Fälle noch Entwürfe sind: zusätzlich die Variable `SHOW_DRAFTS` mit dem Wert `1` anlegen. Ohne sie zeigt die veröffentlichte Seite nur freigegebene Fälle (F-906).

## Dokumente

- [docs/REQUIREMENTS.md](docs/REQUIREMENTS.md): Anforderungen und Stand der Umsetzung
- [docs/IMPORT.md](docs/IMPORT.md): Format der Inhaltsdateien
- [docs/CHECKLIST.md](docs/CHECKLIST.md): Manuelle Prüfung vor einer Veröffentlichung
- [docs/TESTANLEITUNG.md](docs/TESTANLEITUNG.md): Anleitung für die Testrunde der Gruppe
- [CLAUDE.md](CLAUDE.md): Arbeitsregeln für den Coding-Agenten
- [CREDITS.md](CREDITS.md): Herkunft von Assets und Bibliotheken
- [CONTRIBUTING.md](CONTRIBUTING.md): Wie Änderungen ins Repository kommen
- [SECURITY.md](SECURITY.md): Sicherheitslücken melden
- [public/rechtliches.html](public/rechtliches.html): Seite «Rechtliches» mit Datenschutzhinweis und Haftungsausschluss (S-11)

## Lizenz

Code und Inhalte stehen unter der [MIT-Lizenz](LICENSE). Bibliotheken und ihre Lizenzen stehen in [CREDITS.md](CREDITS.md).
