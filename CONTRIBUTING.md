# Mitarbeiten

Danke, dass du an Risk Tower mitarbeitest. Diese Seite fasst zusammen, wie Änderungen ins Repository kommen. Die vollständigen Regeln stehen in [CLAUDE.md](CLAUDE.md); sie gelten für Menschen und Coding-Agenten gleich.

## Ablauf

1. Neuen Branch von `main` anlegen. Kein direkter Push auf `main`.
2. Vor der Arbeit `npm run check` ausführen. Ist es rot, zuerst das beheben oder melden.
3. Änderung mit Tests umsetzen (mindestens Normalfall und Grenz- oder Fehlerfall).
4. `npm run check` komplett ausführen, bei Änderungen an Oberfläche, Darstellung, Speicher oder Ablauf zusätzlich `npm run test:e2e`.
5. Pull Request öffnen und die Vorlage ausfüllen. Die CI muss grün sein.

## Commits

Englisch, im Format `feat: …`, `fix: …`, `test: …`, `docs: …`, `chore: …`. Ein Thema pro Commit.

## Inhalte (Fälle und Theorie)

Fälle liegen in `content/levels/`. Das Format steht in [docs/IMPORT.md](docs/IMPORT.md). Nach jeder Änderung `npm run validate:content` und `npm run simulate:balance` ausführen.

## Fehler melden

Eine Issue mit der Vorlage «Fehler» eröffnen und den Fehlerbericht aus dem Spiel («Fehlerbericht kopieren») einfügen. Er enthält Version, Seed und Wahlfolge, damit sich der Fehler als Test nachstellen lässt. Sicherheitslücken nicht als Issue, sondern wie in [SECURITY.md](SECURITY.md) beschrieben melden.

## Lizenz

Mit einem Beitrag stimmst du zu, dass er unter der [MIT-Lizenz](LICENSE) des Projekts steht.
