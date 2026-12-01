# Risk Tower (Arbeitstitel) – Requirements

Version 0.11 · Stand 29.11.2026 · HWZ BDA-A25, Project Management, Projekt 1 (Gruppe Jess), Thema «Risikomanagement mit AI»

## 1. Zweck

Risk Tower ist ein Browser-Game und zugleich das ganze E-Learning der Gruppe. Die Spielerin oder der Spieler baut fünf Gebäude. Jedes Gebäude ist ein kleines Projekt, das durch Entscheide im Risikomanagement stabil bleibt oder einstürzt. Die Situationen handeln davon, wie man AI im Risikomanagement von Projekten sinnvoll einsetzt und wo ihre Grenzen liegen.

**Umbau ab Version 0.11 (Entscheid Fynn, 29.11.2026):** Das Spiel wird zu «einem Projekt in fünf Phasen» umgebaut. Statt fünf getrennter Gebäude führt man ein einziges IT-Projekt durch die fünf Schritte des Risikomanagements, und das eigene Risikoregister begleitet einen von Anfang bis Schluss. Was dafür gilt, steht in Kapitel 14. Seit dem 29.11.2026 sind alle fünf Phasen gebaut, und das Projekt ist das Spiel, das man unter dem Link ohne Zusatz erhält (P-01). Das frühere Spiel mit fünf Leveln (Kapitel 3 bis 13) bleibt unter `?klassik=1` erreichbar.

Dieses Dokument ist die verbindliche Grundlage für die Umsetzung. Offene Fragen stehen in `later/BRAINSTORMING.md`, das Inhaltsformat in `IMPORT.md`, die Arbeitsregeln für den Coding-Agenten in `CLAUDE.md`.

**Legende**

- Priorität: **M** = Muss, **S** = Soll, **K** = Kann
- Herkunft: **E** = im Gespräch entschieden, **A** = Vorgabe aus dem Auftrag des Dozenten, **V** = Vorschlag von Claude, von Fynn noch nicht bestätigt

Fynn hat am 23.11.2026 alle Punkte mit **V** bestätigt. Sie gelten damit wie **E**. Die Markierung bleibt stehen, damit die Herkunft nachvollziehbar ist.

## 2. Randbedingungen aus dem Auftrag

| ID | Vorgabe | Herk. |
|---|---|---|
| R-01 | E-Learning von etwa 60 Minuten zu einem Projektmanagement-Thema für die Mitstudierenden | A |
| R-02 | Die Lösung ist mindestens 60 Tage verfügbar | A |
| R-03 | Die Lösung verursacht keine direkten Kosten | A |
| R-04 | Lernziele sind definiert und messbar | A |
| R-05 | Zusätzlich abzugeben: Konzept/Drehbuch, Dokumentation der Inhalte, Teaser-Video (max. 3 min), Evaluation mit Feedback der Mitstudierenden | A |
| R-06 | Screenshots gelten als Dokumentation | A |

Bewertungsraster und Abgabetermine liegen noch nicht vor (siehe `later/BRAINSTORMING.md`, O-10).

## 3. Spielablauf im Überblick

1. **Start:** Stadtansicht mit fünf Bauplätzen. Level 1 ist offen.
2. **Briefing:** Das Level stellt sein Projekt vor (Rahmenfall des Gebäudes).
3. **Theorie:** Einige Karten zum Prozessschritt des Levels.
4. **Situationen:** Acht Situationen, zufällig aus einem grösseren Pool. Jede hat drei Optionen. Jede Wahl verändert Budget, Zeit und Stabilität und setzt ein Stockwerk auf das Gebäude.
5. **Ende des Levels:** Fällt eine Anzeige auf null, stürzt das Gebäude ein, die Auswertung erklärt warum, und das Level beginnt neu. Bleibt es stehen, folgt die Bauabnahme: Wer zu wenige Punkte hat, besteht nicht und wiederholt das Level. Sonst bleibt das Gebäude so stehen, wie es abgeschlossen wurde, gerade oder schief.
6. **Schluss:** Nach Level 5 zeigt die Stadt alle fünf Gebäude und die Gesamtauswertung.

Der Ablauf des Projekts in fünf Phasen steht in Kapitel 14.2.

## 4. Funktionale Anforderungen

### 4.1 Struktur und Ablauf

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-101 | Theorie, Situationen und Auswertung laufen im Spiel unter einem einzigen Link | M | E |
| F-102 | Es gibt fünf Level in fester Reihenfolge | M | E |
| F-103 | Ein Level wird erst spielbar, wenn das vorherige abgeschlossen ist | S | V |
| F-104 | Level-Ablauf: Briefing, Theorie, Situationen, Auswertung | M | E |
| F-105 | Pro Durchgang werden 8 Situationen zufällig aus einem Pool von mindestens 10 gezogen (beide Zahlen pro Level einstellbar); die Level der ersten Version haben je 12 | M | E |
| F-106 | Bei einer Wiederholung wird neu gezogen; eben gespielte Situationen kommen möglichst zuletzt wieder | S | V |
| F-107 | Abgeschlossene Level sind wiederholbar, das beste Ergebnis bleibt erhalten | S | V |
| F-108 | Die App misst die aktive Spielzeit lokal und zeigt sie in der Gesamtauswertung und im Fehlerbericht | S | V |

### 4.2 Entscheidungsmechanik

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-201 | Drei Anzeigen: Budget, Zeit, Stabilität, intern je 0 bis 100 | M | E |
| F-202 | Jede Situation hat genau drei Optionen; jede verschiebt die Anzeigen unterschiedlich, und jede kostet irgendwo etwas | M | E |
| F-203 | Inhalte geben Wirkungen als Stufen an (klein, mittel, gross, jeweils plus oder minus); die Umrechnung in Zahlen steht zentral an einer Stelle im Code | M | E |
| F-204 | Fällt eine Anzeige auf 0, scheitert das Projekt und das Gebäude stürzt ein | M | E |
| F-205 | Das Gebäude neigt sich und wackelt umso stärker, je tiefer die schwächste Anzeige ist und je einseitiger entschieden wurde. Neigung und Wackeln berechnet die Spiellogik, die Grafik stellt sie nur dar | M | E |
| F-206 | Es gibt keine mechanische Regel der Art «dreimal dasselbe und er fällt» | M | E |
| F-212 | Eine Anzeige unter 30 gilt als kritisch. Die Anzeige sagt das in Worten, und am Gebäude steht pro kritischer Anzeige ein Warnschild mit eigenem Symbol (Münze, Uhr, Riss). Ohne kritische Anzeige gibt es kein Warnschild. Die Schwelle legt die Spiellogik fest | M | E |
| F-207 | Die Reihenfolge der Optionen wird gemischt, und die Buttons sind neutral gefärbt (keine Ampelfarben, die die Lösung verraten) | M | V |
| F-208 | Nach der Wahl zeigt das Spiel die Erklärung zur gewählten Option und die Veränderung der Anzeigen | M | E |
| F-209 | Nach einem Einsturz zeigt die Auswertung, welche Entscheide das Gebäude gekippt haben und warum; danach startet das Level neu, nicht das Spiel | M | E |
| F-210 | Jede Option trägt eine Einstufung (gut, vertretbar, riskant) für Auswertung und Lernerfolg; vor der Wahl ist sie nicht sichtbar | S | V |
| F-211 | Bauabnahme: Ein Gebäude, das stehen bleibt, gilt nur als bestanden, wenn mindestens 69 % der möglichen Punkte erreicht sind, gerundet auf den nächsten ganzen Punkt (M-26; ohne Rundgang und Ereignisse 11 von 16). Punkte geben die Entscheide (gut = 2, vertretbar = 1, riskant = 0), der Rundgang (M-13) und die Ereignisse (M-25). Sonst ist das Level nicht bestanden und wird wiederholt. Die Regel steht im Briefing | M | E |

Werte der Balance: Anzeigen beginnen bei 76; klein = 6, mittel = 14, gross = 26 Punkte. Verlauf: Am 23.11.2026 verschärft (Start 60, 6/14/26, 8 Situationen, Bauabnahme), weil das Spiel ohne Lesen zu bestehen war. Am 24.11.2026 Startwert auf 76 gehoben (Entscheid Fynn), weil sonst perfektes Spiel rechnerisch nie über 36 enden kann: Jede gute Option kostet mindestens 6 Punkte, acht Entscheide also mindestens 48 auf Budget und Zeit zusammen.

Regel zu F-205 (in `src/core/balance.ts` einstellbar, am 24.11.2026 angepasst): Die Neigung beginnt, sobald die schwächste Anzeige unter 40 fällt, und wächst bis 0. Sie zählt zu 85 %, der Abstand zwischen höchster und tiefster Anzeige zu 15 %. Das Wackeln beginnt unter 30, zusammen mit der Warnung (F-212). Wer gut entscheidet, endet bei mindestens 40 und hat damit ein gerades Gebäude. Das Gebäude neigt sich in die Richtung der schwächsten Anzeige (Budget nach links, Zeit nach rechts, Stabilität nach vorn). Jedes Stockwerk wird um die Neigung des Moments versetzt aufgesetzt. Zusätzlich sieht man jedem Stockwerk den Entscheid an, der es gebaut hat: Nach einem vertretbaren sitzen die Module leicht schief, nach einem riskanten deutlich und mit einem Loch statt einem Fenster.

### 4.3 AI-Bezug

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-301 | Die Situationen handeln vom Einsatz von AI im Risikomanagement von Projekten | M | E |
| F-302 | Ein Teil der Situationen zeigt eine konkrete AI-Ausgabe (Prompt und Antwort); die Optionen drehen sich darum, ob man ihr vertraut, sie prüft oder sie verwirft | M | E |
| F-303 | AI-Ausgaben sind vorgeschriebene Inhalte. Die App ruft zur Laufzeit keinen AI-Dienst auf | M | V |
| F-304 | Jeder Level-Pool enthält mindestens zwei Situationen mit AI-Ausgabe | S | V |

### 4.4 Level, Gebäude und Stadt

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-401 | Level 1: Risiken mit AI identifizieren | M | E |
| F-402 | Level 2: Risiken bewerten und priorisieren | M | E |
| F-403 | Level 3: Massnahmen planen | M | E |
| F-404 | Level 4: Risiken überwachen | M | E |
| F-405 | Level 5: Grenzen der AI (Halluzinationen, Datenschutz, Verantwortung) | M | E |
| F-406 | Jedes Level ist ein Gebäude mit eigenem Rahmenfall, also ein eigenes kleines Projekt | M | E |
| F-407 | Jede gespielte Situation setzt ein Stockwerk auf | S | V |
| F-408 | Ein abgeschlossenes Gebäude bleibt in dem Zustand stehen, in dem es abgeschlossen wurde | M | E |
| F-409 | Nach Level 5 zeigt die Stadtansicht alle fünf Gebäude mit der Gesamtauswertung | M | E |
| F-410 | Die Kulisse (Häuser, Strassen, Autos, Bäume) ist echtes 3D und bewegt sich mit der Kamera mit, wenn das Gebäude wächst | M | E |
| F-411 | Stil: farbige Klötze ohne Texturen, inspiriert vom Voxel-Look bekannter Mobile-Games, aber mit eigenen Formen, Figuren und Namen. Vorlage ist die Skizze der Gruppe: isometrische Sicht, Turm aus bunten Modulen mit Fenstern, Kräne, ein hängendes Bauteil, Arbeiter, Warnschilder bei Gefahr, dichte Stadt mit Strassen, Autos und Bäumen | M | E |

### 4.5 Theorie

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-501 | Vor den Situationen kommt Theorie als Folge von Schritten, die aus den Inhaltsdateien stammen | M | E |
| F-502 | Schritt-Typ `karte`: Titel, Text, optional eine einfache eingebaute Grafik | M | E |
| F-503 | Schritt-Typ `video`: eingebetteter Link. Die erste Version enthält nur Karten, der Typ ist aber technisch vorhanden | M | E |
| F-504 | Videos liegen nie im Repository; sie werden nur per https-Link von erlaubten Hosts eingebettet und erst nach einem Klick geladen | M | E |
| F-505 | Beim ersten Durchgang wird jede Karte mindestens einmal gezeigt; bei einer Wiederholung ist die Theorie überspringbar | S | V |
| F-506 | Die Theorie des Levels ist während der Situationen nachschlagbar | K | V |

### 4.6 Auswertung und Lernerfolg

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-601 | Die Level-Auswertung zeigt den Endstand der Anzeigen und alle Entscheide mit Einstufung und Erklärung | M | E |
| F-602 | Jede Situation ist einem Lernziel des Levels zugeordnet; die Auswertung zeigt, welche Lernziele erreicht wurden | S | V |
| F-603 | Pro Level gibt es 1 bis 3 Sterne, berechnet aus Einstufungen und Endstand | S | V |
| F-604 | Die Gesamtauswertung zeigt Sterne je Level, Spielzeit und die wichtigsten Lernpunkte | S | V |
| F-605 | Wie das Feedback der Mitstudierenden zur Gruppe kommt, ist offen (O-2) | – | – |

Regeln zu F-602 und F-603 (Vorschlag von Claude, in `src/core/balance.ts` einstellbar):

- Punkte pro Entscheid: gut = 2, vertretbar = 1, riskant = 0.
- Sterne: Ein bestandenes Level (F-211) gibt immer 1 Stern. 2 Sterne ab 80 % der möglichen Punkte und einer tiefsten Anzeige von mindestens 5. 3 Sterne ab 90 % der Punkte und einer tiefsten Anzeige von mindestens 10. Ein Einsturz oder eine nicht bestandene Bauabnahme gibt keinen Stern.
- Ein Lernziel gilt als erreicht, wenn die Entscheide zu seinen Situationen im Durchgang mindestens 75 % der möglichen Punkte ergeben. Wurde keine seiner Situationen gezogen, gilt es als «nicht geprüft».
- Aktive Spielzeit (F-108): Gezählt wird die Zeit zwischen zwei Aktionen in einem Level, pro Pause höchstens 2 Minuten.

### 4.7 Speichern

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-701 | Der Fortschritt liegt lokal im Browser (localStorage); kein Server, keine Cookies | M | E |
| F-702 | Gespeichert wird nach jedem Schritt; nach dem Neuladen geht es an derselben Stelle weiter | M | V |
| F-703 | Der Zugriff läuft ausschliesslich über eine Schnittstelle `ProgressStore`, damit später ein Backend angeschlossen werden kann | M | E |
| F-704 | Der Speicherstand ist versioniert und wird beim Laden geprüft; ein ungültiger Stand führt zu einem sauberen Neustart mit Hinweis, nie zu einem Absturz. Der ungültige Stand wird sofort durch einen leeren ersetzt, damit der Hinweis genau einmal erscheint | M | V |
| F-705 | «Fortschritt löschen» mit Rückfrage | S | V |
| F-706 | Das Spiel weist darauf hin, dass der Stand nur auf diesem Gerät und in diesem Browser gilt | S | E |

### 4.8 Ton

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-801 | Geräusche für Bauen, Wahl, Wackeln, Einsturz und Erfolg | S | E |
| F-802 | Ein Stumm-Schalter ist immer sichtbar; die Wahl wird gespeichert | M | E |
| F-803 | Keine Information wird nur über Ton vermittelt | M | E |
| F-804 | Ton startet erst nach der ersten Interaktion (Vorgabe der Browser) | M | V |
| F-805 | Geräusche werden im Browser synthetisch erzeugt oder stammen aus CC0-Quellen, die in `CREDITS.md` stehen | S | V |

### 4.9 Inhalte

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| F-901 | Alle Inhalte liegen als JSON vor, eine Datei pro Level in `content/levels/` | M | E |
| F-902 | Geänderte Inhaltsdateien werden ohne Codeänderung übernommen | M | E |
| F-903 | Jede Datei wird beim Laden und in der CI gegen ein Schema geprüft; die Fehlermeldung nennt Datei, Feld und Problem auf Deutsch | M | E |
| F-904 | `IMPORT.md` beschreibt das Format so, dass ein LLM Rohtexte der Gruppe korrekt umwandelt | M | E |
| F-905 | Inhaltliche Regeln werden automatisch geprüft: genau drei Optionen, Textlängen, eindeutige IDs, jede Option mit mindestens einer negativen Wirkung, pro Situation mindestens eine gute und eine riskante Option, Pool gross genug | M | V |
| F-906 | Jede Situation hat einen Status (`entwurf`, `freigegeben`); die veröffentlichte Version zeigt nur freigegebene, lokal sind alle sichtbar | S | V |
| F-907 | Ein Skript simuliert die Balance pro Level: Wer nur gute Optionen wählt, besteht jede Ziehung; wer nur riskante wählt, scheitert in jeder | S | V |
| F-910 | Das Balance-Skript prüft pro Level über alle Ziehungen und schlägt bei jedem Verstoss fehl: Nur gute Optionen: kein Einsturz, jede Anzeige endet bei mindestens 40, Neigung am Schluss höchstens 10 % des Maximums. Nur vertretbare: kein Einsturz, Bauabnahme nicht bestanden. Nur riskante: Einsturz spätestens beim fünften Entscheid. Zufällige Wahl (5000 Läufe): 60 bis 90 % scheitern | M | E |
| F-911 | Die Inhaltsprüfung lehnt ein Level ab, wenn weniger als 40 % der Optionen eine Budgetwirkung haben oder mehr als 60 % der Kosten der guten Optionen auf dieselbe Anzeige entfallen. Sie warnt, ohne abzulehnen, wenn die gute Option der längste Text ist (ab 50 % der Situationen mit Nennung der Grenze) oder der längste Optionstext über 30 % länger ist als der kürzeste; die Texte gehören der Gruppe | M | E |
| F-912 | `npm run content:report` schreibt `docs/CONTENT-REPORT.md` mit diesen Zahlen pro Level; die CI schlägt fehl, wenn der Bericht nicht aktuell ist | S | E |
| F-909 | Dasselbe Skript spielt jedes Level 2000-mal mit zufälligen Entscheiden. Besteht blindes Klicken in mehr als 20 % der Durchgänge, schlägt die Prüfung fehl | M | E |
| F-908 | Ein Skript erzeugt aus den JSON-Dateien eine Inhaltsdokumentation als Markdown (für das Lieferobjekt «Dokumentation der Inhalte») | K | V |

Ergänzung zu F-906 (entschieden am 23.11.2026, angepasst am 24.11.2026): Ein Build mit der Variable `VITE_SHOW_DRAFTS=1` zeigt auch Entwürfe. Die Marke «Entwurf» sehen nur Autorinnen und Autoren, nämlich mit `?debug=1` und im lokalen Entwicklungsmodus. Solange Entwürfe veröffentlicht werden, gibt die CI beim Veröffentlichen eine Warnung mit ihrer Anzahl aus. So lässt sich eine Version mit Platzhalter-Fällen online testen. Ohne die Variable gilt F-906 unverändert; ein Level mit zu wenigen freigegebenen Fällen erscheint dann als «noch nicht verfügbar».

Ergänzung zu F-504: Erlaubte Video-Hosts sind `www.youtube-nocookie.com` und `player.vimeo.com` (Vorschlag von Claude, Liste in `src/content/schema.ts` und in der CSP von `index.html`).

### 4.10 Logging und Fehlerbericht

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| L-01 | Es gibt ein zentrales Logging-Modul; ausserhalb davon wird nicht direkt in die Konsole geschrieben | M | E |
| L-02 | Protokolliert werden: Start mit Version, Laden und Prüfen der Inhalte, jeder Zustandswechsel, jede Wahl mit IDs und Anzeigewerten, Speichern und Laden, Ton, Verlust des Grafik-Kontexts, Einbrüche der Bildrate, alle unbehandelten Fehler | M | E |
| L-03 | Die letzten 300 Einträge bleiben in einem Ringpuffer, der ein Neuladen übersteht | S | V |
| L-04 | Ein Knopf «Fehlerbericht kopieren» steht im Menü und auf jeder Fehlermeldung; er kopiert in die Zwischenablage, mit Textfeld als Ausweichlösung | M | E |
| L-05 | Der Bericht enthält Version und Commit, Zeitpunkt, Browser und Gerät, Fenstergrösse, Grafikmodus, Bildrate der letzten 30 Sekunden (Durchschnitt und Minimum) mit Qualitätsstufe, Spielstand mit Seed und Wahlfolge sowie die letzten Log-Einträge | M | E |
| L-06 | Der Bericht enthält keine Personendaten und wird nie automatisch verschickt; man sieht ihn vor dem Kopieren | M | E |
| L-07 | Mit Seed und Wahlfolge aus dem Bericht lässt sich der Ablauf als automatischer Test nachstellen | S | V |
| L-08 | Bei einem Fehler erscheint eine verständliche Fehlerseite mit dem Bericht-Knopf, nie eine weisse Seite | M | V |
| L-09 | Debug-Modus über `?debug=1`: Overlay mit Bildrate, Zeichenaufrufen, Dreiecken, Qualitätsstufe, Anzeigen und Seed, dazu Level-Sprung auch zu gesperrten Leveln | S | V |

## 5. Nicht-funktionale Anforderungen

### 5.1 Plattform und Bedienung

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| N-101 | Das Spiel läuft im Browser ohne Installation und ohne Login | M | E |
| N-102 | Die 3D-Szene füllt das ganze Fenster. Im breiten Fenster (Laptop) steht die Texttafel rechts, im hohen (Handy) unten. Die Kamera rückt das Gebäude in den freien Teil. Entschieden am 23.11.2026, ersetzt die frühere Hochformat-Spalte | M | E |
| N-103 | Unterstützt werden die aktuellen Versionen von Chrome, Safari (iOS und macOS), Firefox und Edge | M | V |
| N-104 | Bedienbar mit Touch, Maus und Tastatur (Tasten 1, 2, 3 und Enter) | S | V |
| N-105 | Lokal startet das Projekt mit `npm install` und `npm run dev` | M | E |
| N-106 | Sprache Deutsch in Schweizer Schreibweise (kein ß), Du-Form, Währung CHF | M | E |

### 5.2 Performance

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| N-201 | Alle 3D-Objekte bestehen aus einfachen Klötzen mit flachen Farben; gleiche Objekte werden als Instanzen gezeichnet | M | E |
| N-202 | Das Spiel läuft auf einem Mittelklasse-Handy flüssig; Zielwert mindestens 30 Bilder pro Sekunde | M | E |
| N-203 | Fällt die Bildrate darunter, reduziert das Spiel selbst Schatten und Kulisse | S | V |
| N-204 | Das erste Laden überträgt höchstens rund 1 MB | S | V |
| N-205 | Im Hintergrund-Tab wird nicht gerendert; die Pixeldichte ist auf 2 begrenzt | S | V |
| N-206 | Die erste Version nutzt keine Physik-Bibliothek; der Einsturz ist eine geskriptete Animation | S | V |
| N-207 | Ohne WebGL läuft ein Einfach-Modus ohne 3D, in dem alle Lerninhalte nutzbar sind | S | V |

### 5.3 Barrierefreiheit

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| N-301 | Anzeigen, Texte und Buttons sind HTML über der 3D-Fläche, nicht in die 3D-Szene gezeichnet | M | V |
| N-302 | Kontrast nach WCAG AA, Schrift mindestens 16 px, Touch-Ziele mindestens 44 px | S | V |
| N-303 | Keine Information nur über Farbe; jede Anzeige hat Beschriftung und Wert | M | V |
| N-304 | Bei der Systemeinstellung «Bewegung reduzieren» entfallen Wackeln der Kamera und starke Effekte | S | V |

### 5.4 Sicherheit und Datenschutz

Die App ist eine statische Seite ohne Server. Die Risiken liegen deshalb bei fremden Inhalten im Browser, bei Abhängigkeiten, beim öffentlichen Repository und bei dem, was die Gruppe in die Fälle schreibt.

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| S-01 | Kein Backend, keine Konten, keine Personendaten, kein Tracking, keine Cookies | M | E |
| S-02 | Keine Schlüssel oder Zugangsdaten im Repository oder im ausgelieferten Code; kein Aufruf von AI-Diensten aus dem Browser | M | V |
| S-03 | Zur Laufzeit werden keine Ressourcen von Dritten geladen (CDN, Schriften, Analyse); einzige Ausnahme sind Videos nach einem Klick | M | V |
| S-04 | Inhalte aus JSON und aus dem lokalen Speicher gelten als nicht vertrauenswürdig: Sie werden nur als Text eingefügt, nie als HTML, und nie ausgeführt | M | V |
| S-05 | Eine Content Security Policy per Meta-Tag erlaubt nur eigene Quellen und die Video-Hosts der Allowlist | M | V |
| S-06 | Video-Links: nur https, nur Hosts der Allowlist, Einbettung in einem eingeschränkten iframe | M | V |
| S-07 | Wenige Abhängigkeiten, Lockfile im Repository, Installation in der CI mit `npm ci`, `npm audit` in der CI, automatische Update-Hinweise | M | V |
| S-08 | GitHub: `main` ist geschützt (Pull Request und grüne CI), Workflows haben minimale Rechte, Secret Scanning mit Push-Schutz ist aktiv, alle mit Schreibrecht nutzen 2FA | S | V |
| S-09 | Fälle sind anonymisiert: keine echten Namen von Firmen, Kunden oder Personen und keine vertraulichen Daten von Arbeitgebern, weil das Repository öffentlich ist | M | V |
| S-10 | Nur eigene oder CC0-lizenzierte Assets; Nachweis in `CREDITS.md` | S | V |
| S-11 | Eine Seite «Rechtliches» (`public/rechtliches.html`) enthält Kontakt, Datenschutzhinweis (Hosting bei GitHub Pages, Speicher im Browser, Fehlerbericht, Videos), Haftungsausschluss, den Hinweis auf erfundene Fälle und auf mit AI erstellte Inhalte sowie die Lizenz. Sie ist eine statische Datei ohne Skript und ohne fremde Ressourcen, damit sie auch ohne JavaScript und bei einem Fehler im Spiel lesbar ist; ihr Text steht deshalb in der Datei selbst und nicht in `texts.ts` | M | V |
| S-12 | Die ausgelieferte Seite nennt keine Personendaten der Gruppe: keine Namen, keine Adressen, keine E-Mail-Adressen, keine Telefonnummern. Kontakt läuft über die Issues des Repositorys. Ein Test prüft die ausgelieferten Quellen auf E-Mail-Adressen | M | E |
| S-13 | Das Menü des Spiels und des Projekts verlinkt die Seite «Rechtliches»; der Link öffnet ein neues Fenster, damit ein laufender Durchgang nicht unterbrochen wird | M | V |

Grenze von S-05: GitHub Pages erlaubt keine eigenen HTTP-Header. Ein Schutz gegen das Einbetten der Seite in fremde Seiten (frame-ancestors) ist per Meta-Tag nicht möglich. Für ein Lernspiel ohne Konten ist das vertretbar.

### 5.5 Qualität und Tests

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| Q-01 | Die Spiellogik ist strikt von der 3D-Darstellung getrennt und läuft ohne Browser | M | E |
| Q-02 | Jedes Feature hat automatische Tests. Fehlen sie für berührten Code, werden mindestens zwei geschrieben: ein Normalfall und ein Grenz- oder Fehlerfall | M | E |
| Q-03 | Bei jeder Änderung läuft die gesamte Test-Suite lokal | M | E |
| Q-04 | Bei jedem Push und Pull Request laufen in GitHub Actions: Typprüfung, Lint, Unit-Tests, Inhaltsprüfung, Balance-Simulation, Build, End-to-End-Tests. Veröffentlicht wird nur bei grünem Lauf | M | E |
| Q-05 | Testabdeckung für Logik, Inhalte, Speicher und Logging: mindestens 90 % der Zeilen und Verzweigungen (Startwert) | S | V |
| Q-06 | Zufall kommt nur aus einem Generator mit Seed, damit jeder Ablauf wiederholbar ist | M | V |
| Q-07 | End-to-End-Tests in Handy- und Laptop-Grösse: ganzes Level, Einsturz mit Neustart, Neuladen mitten im Level, defekter Speicherstand, Fehlerbericht | M | V |
| Q-08 | Jeder Bugfix beginnt mit einem Test, der den Fehler zeigt | M | V |
| Q-09 | Eine manuelle Checkliste deckt ab, was Tests nicht sehen: Optik, Ton, echte Geräte | S | V |

Automatische Tests beweisen, dass Logik, Inhalte und Abläufe stimmen. Ob das Spiel gut aussieht, sich gut anfühlt und auf dem iPhone einer Mitstudentin läuft, zeigen sie nicht. Dafür braucht es Q-09 und Testrunden mit der Gruppe.

### 5.6 Hosting und Betrieb

| ID | Anforderung | Prio | Herk. |
|---|---|---|---|
| B-01 | Hosting auf GitHub Pages aus einem öffentlichen Repository; Veröffentlichung über GitHub Actions ab `main` | M | E |
| B-02 | Die Fälle samt Lösungen sind damit öffentlich einsehbar; das ist akzeptiert | – | E |
| B-03 | Version und Commit sind im Spiel sichtbar | S | V |

## 6. Technik

| Bereich | Entscheid | Herk. |
|---|---|---|
| Build | Vite | E |
| Sprache | TypeScript im strikten Modus | E |
| 3D | Three.js | E |
| Oberfläche | HTML und CSS ohne UI-Framework | V |
| Schema-Prüfung | Zod | V |
| Unit-Tests | Vitest | V |
| End-to-End-Tests | Playwright | V |
| Stilprüfung | ESLint und Prettier | V |

**Module**

| Ordner | Aufgabe | Darf abhängen von |
|---|---|---|
| `src/core` | Spielzustand, Anzeigen, Ziehung, Bewertung, Balance | nichts ausser `content`-Typen |
| `src/content` | Schema, Laden und Prüfen der JSON-Dateien | – |
| `src/storage` | `ProgressStore` und die localStorage-Umsetzung | `core` |
| `src/logging` | Logger, Ringpuffer, Fehlerbericht | – |
| `src/render` | Three.js-Szene: Gebäude, Stadt, Kamera, Effekte | `core` (nur lesend) |
| `src/ui` | HTML-Oberfläche: Anzeigen, Karten, Dialoge | `core`; aus `render` nur `director.ts` und `tuning.ts` (reine Funktionen und Zahlen ohne Three.js), damit Oberfläche und Szene denselben Ablauf kennen |
| `src/audio` | Geräusche | – |

## 7. Nicht im Umfang der ersten Version

- Backend, zentrale Resultate, Ranglisten
- Login oder Konten
- Weitere Sprachen
- Echte Physik
- Live-Anbindung an ein AI-Modell
- Videos als Inhalt (nur der technische Typ ist vorhanden)

## 8. Reihenfolge der Umsetzung

Das Spiel ist ab Meilenstein 2 ohne 3D spielbar. So kann die Gruppe Fälle schreiben und testen, während die Grafik entsteht, und das grösste Risiko (3D-Aufwand) gefährdet den Inhalt nicht.

| Nr. | Meilenstein | Ergebnis |
|---|---|---|
| M0 | Gerüst | Projekt, Tests, CI und Veröffentlichung laufen mit einer leeren Seite |
| M1 | Logik und Inhalte | Spiellogik, Schema, Prüf-Skripte, alles getestet, noch ohne Oberfläche |
| M2 | Spielbar ohne 3D | Ein Level von Anfang bis Ende im Einfach-Modus, mit Speichern und Logging |
| M3 | Gebäude in 3D | Gebäude, Wackeln, Neigung, Einsturz |
| M4 | Stadt und alle Level | Kulisse, fünf Level, Stadtansicht, Gesamtauswertung |
| M5 | Feinschliff | Ton, Barrierefreiheit, Performance, Fehlerbericht |
| M6 | Inhalte fertig | Alle Fälle freigegeben, Balance justiert, Testrunde mit der Gruppe |

## 9. Stand der Umsetzung

Stand 23.11.2026, erste Version (Meilensteine M0 bis M4).

**Umgesetzt:** Gerüst mit Tests und CI; Spiellogik, Schema, Prüf- und Balance-Skript; fünf Level mit je vier Theorie-Karten und zwölf Situationen (alle als Entwurf von Claude, fachlich nicht geprüft); Bauabnahme und verschärfte Balance; Vollbild-Layout; Grafik nach der Skizze; Einfach-Modus ohne 3D; Speichern, Logging, Fehlerbericht und Fehlerseite; Gebäude in 3D mit Neigung, Wackeln und Einsturz; Stadt mit Kulisse, Stadtansicht und Gesamtauswertung.

Was noch fehlt, steht als Liste zum Abhaken in Kapitel 10.

## 10. To-do

Was bis zur Abgabe noch zu tun ist, in der Reihenfolge, in der es sinnvoll ist. Wer einen Punkt erledigt, hakt ihn im selben Pull Request ab.

### Jetzt: damit die Gruppe testen kann

- [ ] Pull Request 1 durchsehen und mergen
- [ ] Spiel auf dem eigenen Handy und Laptop durchspielen, nach `docs/CHECKLIST.md` und `docs/CHECKLIST-VISUAL.md` (Q-09, G-81)
- [x] Repository öffentlich stellen und GitHub Pages einschalten, Schritte im README (B-01)
- [x] Variable `SHOW_DRAFTS=1` setzen, solange die Fälle Entwürfe sind (F-906)
- [ ] Link an die Gruppe schicken, zusammen mit `docs/TESTANLEITUNG.md`

### Gruppe: Inhalte (M6)

- [ ] Entscheiden: Platzhalter-Fälle von Claude überarbeiten oder durch eigene ersetzen
- [ ] Level 1, Risiken identifizieren: 12 Fälle und 4 Karten prüfen, `status` auf `freigegeben`
- [ ] Level 2, Risiken bewerten: 12 Fälle und 4 Karten prüfen, `status` auf `freigegeben`
- [ ] Level 3, Massnahmen planen: 12 Fälle und 4 Karten prüfen, `status` auf `freigegeben`
- [ ] Level 4, Risiken überwachen: 12 Fälle und 4 Karten prüfen, `status` auf `freigegeben`
- [ ] Level 5, Grenzen der AI: 12 Fälle und 4 Karten prüfen, `status` auf `freigegeben`
- [ ] Lernziele pro Level bestätigen oder umformulieren (R-04)
- [ ] `quelle` bei jedem Fall mit der echten Quelle füllen (Buch, Kapitel, Skript)
- [ ] Prüfen, ob die Spielzeit auf rund 60 Minuten kommt; sonst mehr Fälle oder Theorie (R-01)
- [ ] Offene Fragen in `docs/later/BRAINSTORMING.md` in der Gruppe klären

### Entwicklung: Feinschliff (M5)

- [x] Ton für Bauen, Wahl, Wackeln, Einsturz und Erfolg, im Browser erzeugt (F-801, F-804, F-805)
- [x] Stumm-Schalter, immer sichtbar, Wahl gespeichert (F-802, F-803)
- [ ] Theorie während der Situationen nachschlagen (F-506)
- [x] Debug-Overlay mit Bildrate, Anzeigen, Seed und Level-Sprung über `?debug=1` (L-09)
- [ ] Kontrast nach WCAG AA und Schriftgrössen messen statt schätzen (N-302)
- [ ] Bildrate auf einem Mittelklasse-Handy messen (N-202)
- [ ] Safari auf iOS und macOS sowie Firefox von Hand prüfen (N-103)
- [ ] Skript für die Inhaltsdokumentation aus den JSON-Dateien (F-908)

### Entwicklung: nach der ersten Testrunde

- [ ] Schwierigkeit mit der Gruppe testen: Ist die Bauabnahme bei 69 % richtig, zu streng oder zu mild? (F-211)
- [ ] Balance mit den echten Fällen justieren: Startwerte, Stufen, Sterne in `src/core/balance.ts` (O-4)
- [ ] Regeln für Sterne, Lernziele und Neigung in der Gruppe bestätigen oder ändern (F-205, F-602, F-603)
- [ ] Erlaubte Video-Hosts bestätigen, falls Videos dazukommen (F-504)
- [ ] Grafik auf echten Handys prüfen: Bildrate mit der dichten Stadt, Lesbarkeit der Tafel (N-202)
- [ ] Entscheiden, ob eine Schrift eingebunden wird (15.1; die Pixel-Schrift der Skizze ist mit D-02 vom Tisch); braucht eine Schriftdatei mit passender Lizenz (S-10)
- [ ] Rückmeldungen und Fehlerberichte der Gruppe abarbeiten, je mit einem Test zuerst (Q-08)

### GitHub

- [ ] `main` schützen: Pull Request und grüne CI als Pflicht (S-08)
- [ ] Secret Scanning mit Push-Schutz einschalten (S-08)
- [ ] 2FA bei allen mit Schreibrecht prüfen (S-08)
- [ ] Vor der Abgabe `SHOW_DRAFTS` wieder entfernen, sobald alle Fälle freigegeben sind (F-906)

### Abgabe (aus dem Auftrag)

- [ ] Konzept und Drehbuch (R-05)
- [ ] Dokumentation der Inhalte, Screenshots zählen (R-05, R-06)
- [ ] Teaser-Video, höchstens 3 Minuten (R-05)
- [ ] Evaluation: festlegen, wie das Feedback der Mitstudierenden zur Gruppe kommt, und auswerten (R-05, F-605)
- [ ] Sicherstellen, dass die Seite mindestens 60 Tage online bleibt (R-02)
- [ ] Bewertungsraster und Abgabetermine beim Dozenten einholen (O-10)

## 11. Grafik-Update

Aus dem Auftrag «Update 2», Teil B. Ziel: Das Spiel soll sich fertig und belohnend anfühlen. Es ändert sich keine Spielregel. Entschieden am 24.11.2026: Die fünf Level bekommen unterschiedliche Tageszeiten.

Stand: **U** = umgesetzt, **O** = offen.

| ID | Anforderung | Prio | Stand |
|---|---|---|---|
| G-01 | Änderungen des Grafik-Updates liegen nur in `src/render`, `src/ui`, `src/audio`. Braucht die Darstellung eine neue Information, liefert `core` sie als Zustand | M | U |
| G-02 | Nur Klötze mit flachen Farben: keine Texturen, Bilddateien oder externen Modelle; eigene Formen und Figuren | M | U |
| G-03 | Zufall für Dekoration kommt aus einem eigenen Generator in `render`; der Generator des Spiels läuft dadurch nie weiter | M | U |
| G-04 | Jede Animation ist überspringbar (Klick, Enter, Escape) und hält die Bedienung höchstens 4 Sekunden auf | M | U (Sequenzen nach einem Level: Klick, Enter, Escape, höchstens 3.75 Sekunden; Schlussbildschirm und Startseite halten niemanden auf, weil Text und Knöpfe von Anfang an da sind) |
| G-05 | Bei «Bewegung reduzieren»: keine Kamerafahrten, kein Kamerawackeln, kein Blitzen; stattdessen Überblendung auf das Endbild | M | U für alles bisher Umgesetzte |
| G-06 | `?renderer=none` bleibt vollständig spielbar; jeder neue Bildschirm hat dort eine Text-Entsprechung | M | U |
| G-07 | Alle Farben stehen in `src/render/palette.ts`, alle Zeiten und Mengen in `src/render/tuning.ts` | M | U |
| G-08 | Leistungsgrenzen gemäss `docs/PERFORMANCE.md`: Zeichenaufrufe höchstens das 1.5-Fache des Ist-Zustands, höchstens 80 kB zusätzliche Übertragung, mindestens 30 Bilder pro Sekunde auf einem Mittelklasse-Handy | M | U (Messung und Test), Bildrate nur auf echten Geräten prüfbar |
| G-09 | Jede neue Darstellung nennt, was sie auf Qualitätsstufe 0, 1 und 2 zeigt; Stufe 0 zeigt keine Dekoration ausser Wolken | M | U (Regel in `director.ts`) |
| G-10 | Regie-Schicht `src/render/director.ts`: reine Funktionen ohne Three.js, die aus dem Spielzustand Anweisungen für die Szene berechnen; vollständig unit-getestet | M | U |
| G-20 | Himmel als Farbverlauf passend zur Tageszeit; ein gerichtetes Licht und ein Umgebungslicht; weiche Schatten nur auf Stufe 2; leichter Dunst zum Stadtrand | M | U |
| G-21 | Tageszeiten: Level 1 Morgen, 2 Mittag, 3 Nachmittag, 4 Abendlicht, 5 Nacht mit leuchtenden Fenstern und Strassenlampen; Startseite Mittag; Schlussansicht Abend mit Übergang zur Nacht | M | U |
| G-30 | Wolken: 6 bis 10 Klotz-Wolken in zwei Höhen, ziehen langsam, mit Schatten auf der Stadt (alle Stufen) | S | U (auf Stufe 2 echte Schatten, sonst weiche Flecken; Wolken weichen dem Gebäude aus) |
| G-31 | Flugzeug quert alle 20 bis 40 Sekunden, mit Schatten; nie über der Bildmitte während einer Entscheidung (Stufe 1, 2) | S | U (während eines Levels fliegt es immer seitlich am Gebäude vorbei) |
| G-32 | Heissluftballon und Vogelschwarm (Stufe 2) | K | U |
| G-33 | Verkehr mit Bus, Lieferwagen und Tram; Fahrzeuge fahren an Kreuzungen nicht ineinander (Stufe 1, 2) | S | U (eine gemeinsame Ampelphase für alle Kreuzungen; getestet über zehn simulierte Minuten) |
| G-34 | Fussgänger auf Trottoirs mit einfacher Lauf-Animation (Stufe 2) | K | U |
| G-35 | Bäume wiegen leicht, Wasserflächen schimmern, Rauch aus einzelnen Kaminen (Stufe 1, 2) | K | U |
| G-36 | Nachts leuchten Fenster zufällig, Fahrzeuge haben Lichter (Stufe 1, 2) | S | U |
| G-40 | Gebäudetypen: `projekt.gebaeude` bestimmt Fassade, Fensterraster, Farben und Dachaufbau; die fünf Gebäude sind in der Stadtansicht auf einen Blick unterscheidbar | M | U |
| G-41 | Stockwerk setzen: Kran schwenkt ein, Stockwerk senkt sich ab und federt, Staub, Arbeiter reagieren; höchstens 1.2 Sekunden | S | U (Kran schwenkt, Stockwerk federt, Staub; die Arbeiter reagieren noch nicht auf das Setzen) |
| G-42 | Reaktion auf die Wahl am neuen Stockwerk (gut: grüner Schein; riskant: versetzt, Risse, ein Brocken fällt); die Einstufung steht immer auch als Text da | S | U (grüner Rahmen statt Schein, weil die Klötze nicht leuchten können; Risse und ein fallender Brocken) |
| G-43 | Wackeln und Neigung bewegen sich weich; im kritischen Bereich lösen sich kleine Teile, die Arbeiter treten zurück | S | U (Neigung folgt weich; im kritischen Bereich treten die Arbeiter zurück, lose Teile fallen nur nach riskanten Entscheiden) |
| G-44 | Fertigstellung: Dach wird aufgesetzt, Gerüst und Kran verschwinden, der Bauzaun weicht einem Vorplatz mit Bäumen | S | U |
| G-45 | Einsturz: Stockwerke kippen nacheinander in Neigungsrichtung, Staubwolke, Trümmer bleiben liegen, Schild «Baustopp», kurzes Kamerawackeln | S | U (das Wort «Baustopp» steht in der Auswertung, weil Klötze keine Schrift tragen) |
| G-50 | Bildschirm «Level bestanden»: Fertigstellung, Kameraschwenk im Viertelkreis, Banner «Bauabnahme bestanden», Sterne einzeln, dann die Auswertung; Feier nach Sternen (3: Feuerwerk, Fahne, Jubel; 2: Konfetti, Fahne; 1: nur Banner) | M | U (der Schwenk geht 45 Grad zur Seite und zurück statt 90 Grad weiter, damit nach der Sequenz dieselbe Ansicht steht; die Arbeiter jubeln oder nicken noch nicht) |
| G-51 | Bildschirm «Bauabnahme nicht bestanden»: Figur mit Klemmbrett, Stempel «Nicht abgenommen», Absperrband; kein Jubel, kein Einsturz | M | U |
| G-52 | Bildschirm «Einsturz»: Sequenz aus G-45, dann die Auswertung | M | U |
| G-53 | Eigener Schlussbildschirm nach fünf Leveln: Kameraflug, Flugzeug mit Banner, Übergang zur Nacht, Feuerwerk, Titel nach Sternen (15: Goldene Stadt; 11 bis 14: Solide Stadt; 5 bis 10: Stadt mit Baustellen), Gesamtauswertung als eigene Seite | M | U (das Banner am Flugzeug trägt pro Stern einen Klotz statt einer Zahl, weil Klötze keine Schrift tragen) |
| G-54 | Schlussbildschirm: «Stadt ansehen» (Oberfläche aus, Kamera frei), «Bild speichern» (PNG, nichts wird hochgeladen), «Nochmals spielen» | S | U |
| G-55 | Startseite: Schriftzug, langsamer Kameraflug, ein Hauptknopf («Spielen» oder «Weiterspielen»), Bauplätze zeigen den Zustand; Einleitungstext nur, solange kein Level abgeschlossen ist | M | U |
| G-56 | Levelstart: Die Kamera fliegt von der Stadtansicht zum Bauplatz | S | U (die Kamera gleitet von der Stadtansicht zum Bauplatz) |
| G-57 | Jeder Bildschirm setzt beim Erscheinen den Fokus auf seine Überschrift | M | U |
| G-60 | Anzeigen mit Symbol (Münze, Uhr, Gebäude); Wertänderung zählt sichtbar, die Differenz schwebt kurz daneben; unter 30 pulsiert der Rahmen ruhig | S | U |
| G-61 | Fortschrittspunkte zeigen das Symbol der Einstufung mit kurzer Animation | K | U |
| G-62 | Karten und Dialoge einheitlich; Übergänge zwischen Bildschirmen 150 bis 250 ms | S | U (Übergänge 200 ms) |
| G-63 | Handy: Das Textfeld lässt sich auf etwa ein Drittel einklappen und klappt beim Setzen eines Stockwerks kurz von selbst ein | S | U |
| G-64 | Laptop: Ein Knopf blendet die Spalte aus | S | U |
| G-65 | Theorie-Grafiken im selben Stil wie das Spiel | K | U |
| G-70 | Ton: Geräusche für Fertigstellung, Sterne, Feuerwerk, Stempel und Flugzeug, leise Stadt-Atmosphäre; alles über den Stumm-Schalter; keine Information nur über Ton | S | U (alle Geräusche im Browser erzeugt; mit dem Stumm-Schalter aus F-802) |
| G-80 | E2E-Tests für die neuen Bildschirme, für reduzierte Bewegung, für `?renderer=none` und für die Zeichenaufrufe; ein Lauf speichert Bildschirmfotos als Artefakt der CI | M | U |
| G-81 | `docs/CHECKLIST-VISUAL.md`: was auf echten Geräten zu prüfen ist, inklusive Ton und Bildrate | S | U |

## 12. Nachtest zu Update 2

Aus dem Auftrag «Nachtest zu Update 2» vom 24.11.2026. Stand: **U** = umgesetzt, **O** = offen.

| ID | Anforderung | Prio | Stand |
|---|---|---|---|
| T-01 | Dreiecke: höchstens 150’000 auf Qualitätsstufe 1 und 80’000 auf Stufe 0, als Grenzen in `tuning.ts` und per E2E-Test geprüft; am Handy startet das Spiel auf Stufe 1 | M | U (verdeckte Flächen werden nicht weggelassen, siehe `docs/PERFORMANCE.md`; die Bildrate ist auf keinem echten Gerät gemessen) |
| T-02 | Feier bei bestandenem Level: Banner zuerst, Sterne gross über dem Bild und nach spätestens 2 Sekunden alle sichtbar, bei 3 Sternen mindestens drei Explosionen mit je 30 bis 60 Klötzen, bei 2 Sternen Konfetti über die ganze Bildbreite; das Textfeld bleibt währenddessen eingeklappt. Dasselbe sinngemäss im Schlussbildschirm | M | U |
| T-03 | Level 5: Die Baustelle hat eigene Scheinwerfer; Stockwerke, Neigung und Warnzeichen sind nachts so gut lesbar wie am Tag | M | U |
| T-04 | Anzeigen brechen kein Wort um. Unter 430 px zeigen sie nur Symbol und Wert; die Beschriftung bleibt als `aria-label` | M | U |
| T-05 | Schlussbildschirm: Level und Sterne in zwei Spalten, Sterne rechtsbündig; «3 von 3 Sternen» bleibt für Bildschirmleser | S | U |
| T-06 | Ton-Knopf: Lautsprecher als eingebettetes SVG, durchgestrichen im stummen Zustand; Beschriftung «Ton: an» und «Ton: aus»; `aria-pressed` und `aria-label` gesetzt | S | U |
| T-07 | Handy: Liegen die Optionen unter dem sichtbaren Bereich, führt ein Hinweis «Was tust du? ↓» am Fuss des Textfelds mit einem Tipp dorthin. Während einer Situation darf das Textfeld 65 % der Höhe einnehmen | M | U |
| T-08 | `index.html` zeigt einen statischen Ladezustand (Schriftzug und «Wird geladen …») ohne Skript und ohne Inline-Stil; er verschwindet, sobald die Oberfläche steht | S | U |
| T-09 | `docs/CONTENT-REPORT.md` listet pro Level die betroffenen Situationen mit den Zeichenzahlen der drei Optionen nebeneinander | S | U |

## 13. Mechaniken (Update 3)

Aus dem Auftrag «Update 3 – Neue Spielmechaniken». Drei Mechaniken verlängern das Spiel um rund 15 bis 20 Minuten und machen das Budget zu einer echten Entscheidungsgrösse. Anders als das Grafik-Update ändert dieses Kapitel Spielregeln. Anforderung F-202 («genau drei Optionen») gilt weiterhin, aber nur für Situationen.

Entschieden am 24.11.2026 (Fynn): Rundgang in Level 1, Ereignisse und Massnahmen in Level 3, 4 und 5; beide zählen für die Bauabnahme nach Qualität des Entscheids; Beispielinhalte von Claude Code als Entwurf mit Autor «CC»; ein Teil der Vorhersagen stammt von einer AI, die sich irren kann.

Stand: **U** = umgesetzt, **O** = offen.

### 13.1 Grundsätze

| ID | Anforderung | Prio | Stand |
|---|---|---|---|
| M-01 | Datengetrieben: Ein Level hat Rundgang oder Ereignisse genau dann, wenn seine Datei den Block `rundgang` oder `ereignisse` enthält. Kein Level-spezifischer Code | M | U (Schema) |
| M-02 | Alle Regeln liegen in `src/core`, alle Zahlen in `src/core/balance.ts`. Jede Regel hat Unit-Tests, bevor Oberfläche oder 3D entstehen | M | U |
| M-03 | Sämtlicher Zufall (Ziehung, Eintreten von Ereignissen) wird beim Start des Durchgangs aus dem Seed bestimmt und im Spielstand gespeichert. Ein Durchgang ist aus Seed und Eingaben vollständig wiederholbar | M | U |
| M-04 | Kein Zeitdruck, keine Geschicklichkeit. Alles ist mit Tastatur bedienbar und läuft mit `?renderer=none` als Text | M | U |
| M-05 | Schema der Inhalte Version 2; Level-Dateien ohne die neuen Blöcke bleiben gültig | M | U |
| M-06 | Spielstand Version 3: abgeschlossene Level und Sterne bleiben erhalten, ein laufender Durchgang wird mit einmaligem Hinweis verworfen. Ist nur der laufende Durchgang unlesbar, gilt dasselbe | M | U |
| M-07 | `docs/IMPORT.md` beschreibt beide Formate; `content:report` zeigt Rundgang-Stellen und Ereignisse mit Status und führt von Claude erstellte Inhalte in einer eigenen Liste | M | U |
| M-08 | Log-Ereignisse `tour.start`, `tour.classify`, `tour.finish`, `event.forecast`, `event.verify`, `event.strategy`, `event.resolve`, je mit IDs und Anzeigewerten; der Fehlerbericht enthält sie | M | U |

### 13.2 Baustellen-Rundgang

| ID | Anforderung | Prio | Stand |
|---|---|---|---|
| M-10 | Nach der Theorie und vor Situation 1 geht die Spielerin oder der Spieler über die Baustelle. Eine AI-Drohne hat vorab Stellen markiert | M | U |
| M-11 | Pro Durchgang 8 Stellen: 3 echte Risiken, von der AI gefunden; 2 Fehlalarme; 2 echte Risiken, von der AI übersehen; 1 Stelle ohne Risiko und ohne Markierung. Jeder Ort kommt höchstens einmal vor | M | U |
| M-12 | Jede Stelle öffnet eine Karte mit der Beobachtung und den Knöpfen «Ins Risikoregister» und «Kein Risiko». Die Wahl ist bis zum Abschluss änderbar; ein Zähler zeigt «x von 8 beurteilt»; «Rundgang beenden» ist jederzeit möglich, nicht beurteilte Stellen zählen als «Kein Risiko» | M | U |
| M-13 | Wirkung: 7 oder 8 richtig geben + klein auf die Start-Stabilität und 2 Punkte für die Bauabnahme; 5 oder 6 lassen die Stabilität unverändert und geben 1 Punkt; 0 bis 4 kosten − klein und geben 0 Punkte | M | U |
| M-14 | Die Auflösung zeigt alle 8 Stellen mit richtig oder falsch, der Erklärung und einem Hinweis, ob die Drohne richtig lag. Briefing und Auswertung nennen den Rundgang und die Punkte | M | U |
| M-15 | Darstellung: Kamera über der ganzen Baustelle, die Drohne fliegt eine Runde und setzt Markierungen; jede Stelle ist zusätzlich ein HTML-Knopf in einer Liste «Orte»; beurteilte Stellen zeigen vor der Auflösung nur «beurteilt» | S | U (Kamera bleibt auf der Baustelle; Knöpfe über den Pins sind HTML) |

Balance mit Rundgang: In der Simulation beurteilt die sorgfältige Spielweise den Rundgang gut, die vertretbare mittel, die riskante schlecht; wer zufällig wählt, wirft für jede Stelle eine Münze. Weil zufälliges Spielen dadurch häufiger scheitert, wurde in Level 1 eine Wirkung angepasst (L1-S01, riskante Option: Stabilität «-gross» zu «-mittel»). Der Wert liegt mit 89 % knapp unter der Grenze von 90 %.

### 13.3 Ereignisse und Massnahmen

| ID | Anforderung | Prio | Stand |
|---|---|---|---|
| M-20 | Pro Durchgang 3 Ereignis-Runden, nach dem 2., 4. und 6. Entscheid: Meldung mit Wahrscheinlichkeit und Auswirkung, Wahl einer Strategie, Kosten sofort, Auflösung nach dem nächsten Stockwerk | M | U |
| M-21 | Vier Strategien in fester Reihenfolge: Vermeiden (keine Auswirkung), Vermindern (jede Auswirkung eine Stufe kleiner), Übertragen (Auswirkung auf das Budget entfällt), Akzeptieren (volle Auswirkung, kostenlos). Kosten und Wirkung sind vor der Wahl sichtbar; nicht verfügbare Strategien sind gesperrt und nennen den Grund | M | U |
| M-22 | Wahrscheinlichkeit: tief 20 %, mittel 40 %, hoch 60 % | M | U |
| M-23 | AI-Prognose: Ein Ereignis kann seine Wahrscheinlichkeit als Prognose einer AI zeigen, mit Begründung. «Im Team prüfen» kostet 3 Punkte Zeit und zeigt die tatsächliche Wahrscheinlichkeit. Die Auswertung hält fest, ob einer unzuverlässigen Prognose ungeprüft vertraut wurde | M | U |
| M-24 | Reihenfolge: Kosten der Strategie sofort; Auswirkung des Ereignisses bei der Auflösung, nach der Wirkung des Entscheids derselben Runde. Fällt eine Anzeige auf 0, stürzt das Gebäude ein | M | U |
| M-25 | Punkte: Eine empfohlene Strategie gibt 1 Punkt, unabhängig vom Ausgang. Die Empfehlung bezieht sich auf die tatsächliche Wahrscheinlichkeit | M | U |
| M-26 | Bauabnahme: Die Schwelle ist ein Anteil von 0.69 der möglichen Punkte, gerundet auf die nächste ganze Zahl (ohne neue Mechaniken 11 von 16). Briefing und Sterne folgen derselben Logik. Ersetzt die Rundung von F-211 | M | U |
| M-27 | Auswertung pro Ereignis: «Gut entschieden», «Gut entschieden, trotzdem Pech», «Glück gehabt» oder «Hier hat die Vorsorge gefehlt». Nach einem Einsturz erscheinen Ereignisse, die dazu beigetragen haben, in der Liste der Ursachen | M | U (fünfte Aussage «Sicher, aber teuer» zu bestätigen) |
| M-28 | Darstellung: Das Ereignis kündigt sich in der Szene an (Wolken, stehender Lastwagen, leere Arbeitsplätze, Funken am Kran, Figur mit Aktenkoffer). Die gewählte Massnahme wird als Bauteil sichtbar und bleibt am fertigen Gebäude. Tritt das Ereignis ein, spielt eine Szene von höchstens 2 Sekunden, überspringbar | S | U (Bewegung und Erkennbarkeit auf echten Geräten zu prüfen) |
| M-29 | Balance: Die Simulation prüft pro Level mit Ereignissen die sechs Kombinationen aus dem Auftrag, Abschnitt 5; keine einzelne Strategie ist immer richtig | M | O (Simulation U; drei Bedingungen offen, siehe 13.4) |


Offen zu M-27, bitte bestätigen: Der Auftrag nennt vier Aussagen. Für einen Fall passt keine davon: Jemand wählt mehr Schutz, als das Risiko wert war (zum Beispiel «Vermeiden», wo «Akzeptieren» empfohlen ist). Das ist weder Glück noch fehlende Vorsorge. Die Regeln kennen dafür eine fünfte Aussage, Arbeitstitel «Sicher, aber teuer». Sie gibt wie jede nicht empfohlene Strategie keinen Punkt.

Ebenfalls festgelegt, weil der Auftrag es offen lässt:

- Ein Ereignis wird nur angekündigt, wenn danach noch ein Stockwerk folgt, auf dem es aufgelöst werden kann. Ein Level mit sechs Entscheiden hat darum zwei Runden, eines mit acht alle drei.
- Fällt eine Anzeige schon durch die Kosten der Strategie oder durch die Prüfung im Team auf null, stürzt das Gebäude sofort ein.
- Das oberste Stockwerk zeigt die Anzeigen von jetzt, nicht die vom Moment, als es gesetzt wurde: Was ein Ereignis seither gekostet hat, sieht man an der Neigung.
- Wurde eine empfohlene Strategie gewählt und das Ereignis richtete keinen Schaden an (weil es ausblieb oder vermieden wurde), heisst es «Gut entschieden»; «trotzdem Pech» nur, wenn trotz empfohlener Strategie Schaden blieb.

### 13.4 Balance mit Ereignissen: Stand und offene Entscheidung

`npm run simulate:balance` spielt jedes Level mit Ereignissen in 5000 Durchgängen pro Spielweise, mit denselben Schritten wie das Spiel. Gemessen in Level 3, 4 und 5 (die Werte der drei Level liegen innerhalb von einem Prozentpunkt):

| Spielweise (gute Entscheide, ausser «zufällig») | Auftrag | Gemessen | Stand |
|---|---|---|---|
| Immer empfohlen, alle drei Ereignisse treten ein | kein Einsturz, bestanden | 0 Einstürze, 0 nicht bestanden | erfüllt, erzwungen |
| dito | jede Anzeige mindestens 30 | tiefste Anzeige 14; in der Hälfte der Durchgänge mindestens 32 | **offen** |
| Erst alle Prognosen prüfen, dann empfohlen | kein Einsturz | 0 Einstürze | erfüllt, erzwungen |
| Immer akzeptieren | mindestens 40 % scheitern | 5 % scheitern; 52 % scheitern oder enden mit einer kritischen Anzeige | **offen** |
| Immer vermeiden | Zeit unter 20 in mindestens 50 % | 97 % | erfüllt, erzwungen |
| Immer vermindern | Budget unter 30 in mindestens 50 % | 88 % | erfüllt, erzwungen |
| Immer übertragen | Budget unter 30 in mindestens 50 % | 54 % | erfüllt, erzwungen |
| Zufällige Entscheide, zufällige Strategien | 60 bis 90 % scheitern | 94 % | **offen** |

«Erzwungen» heisst: Wird die Bedingung verletzt, bricht `npm run check` ab. Die drei offenen Bedingungen werden gemessen und mit «OFFEN» ausgegeben, brechen aber nicht ab, bis entschieden ist, was für sie gilt.

Warum die drei nicht zusammen mit den anderen zu erfüllen sind:

- Gute Entscheide kosten in Level 3 bis 5 je 6 Punkte Budget oder 6 Punkte Zeit. Nach acht Entscheiden stehen Budget und Zeit zusammen bei 104, einzeln zwischen 40 und 64; die Stabilität steht immer bei 100. In der ungünstigsten Ziehung bleiben also 10 Punkte Abstand zu 30. Das reicht für eine einzige kleine Massnahme. Eine Mindestanzeige von 30 lässt sich nur halten, wenn empfohlene Strategien fast nichts kosten oder ihre Kosten auf der Stabilität liegen. Dann ist das Budget gerade keine Entscheidungsgrösse.
- Wer gut entscheidet und alles akzeptiert, hat genug Punkte für die Bauabnahme (16 von 19, nötig 13). Scheitern kann er nur durch Einsturz. Dafür müssten zwei bis drei Ereignisse dieselbe Anzeige um zusammen 50 bis 60 Punkte senken, und zwar in 40 % der Durchgänge. Solche Ereignisse dürften mit der empfohlenen Strategie aber fast nichts kosten (erster Punkt). Empfohlen wäre dann immer «Vermeiden», und die Regel «jede Strategie mindestens einmal empfohlen» fiele.
- Zufällig gewählte Strategien treffen die empfohlene in rund 28 % der Fälle, zufällig gewählte Optionen holen die Hälfte der Punkte. Die Ereignisse heben die Schwelle (13 von 19) also stärker, als sie zufälligen Spielern Punkte bringen.

Vorschlag, zu entscheiden von Fynn (ändert Werte in `src/core/balance.ts`):

1. Mindestanzeige bei empfohlenen Strategien: 10 statt 30 (gemessen 14).
2. «Immer akzeptieren»: mindestens 40 % der Durchgänge scheitern **oder enden mit einer Anzeige im kritischen Bereich** (gemessen 52 %). Wer nichts tut, bekommt dann meist ein schiefes Gebäude mit Warnschild statt eines Einsturzes.
3. Zufälliges Spielen in Leveln mit Ereignissen: 60 bis 95 % statt 60 bis 90 %.

## 14. Ein Projekt, fünf Phasen (Update 4)

Aus dem Entscheid vom 29.11.2026 (Fynn): Konzept A «Ein Projekt, fünf Phasen» mit einem IT-Projekt als durchgehendem Fall (O-3). Das Konzept mit Begründung und Zeitbudget steht im Dokument «Risk Tower: Ein Projekt, fünf Phasen (Konzept A)». Dieses Kapitel ist die verbindliche Fassung davon.

Die Umsetzung läuft in zwei Schritten. Zuerst das **Fundament** (14.1 bis 14.8): Register, Phasenablauf, Schema, Speicherstand, Textmodus und die Schnittstelle für die Spielarten. Danach die **fünf Spielarten** (14.9), jede in einem eigenen Modul, sodass sie parallel entstehen können. Wie ein Modul gebaut wird, steht in `docs/PHASES.md`.

Herkunft: **E** = entschieden (Fynn, 29.11.2026, Konzept A), **V** = Vorschlag von Claude, von Fynn noch nicht bestätigt. Stand: **U** = umgesetzt, **O** = offen.

Noch nicht bestätigt und darum als **V** geführt sind vor allem: dass das frühere Spiel unter `?klassik=1` bleibt (P-01), die Zahlen und Regeln des Turms und der Balance (14.11), die neue Ziehung nach einem gescheiterten Anlauf (P-22), die Zahlen in P-12, P-20, P-21 und P-23, und der Entwurf des Falls «Kundenportal Talberg» (P-63).

### 14.1 Übergang

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-01 | Das Projekt in fünf Phasen ist das Spiel: Die Adresse ohne Zusatz öffnet es (Entscheid Fynn, 29.11.2026: fertigstellen und live schalten). Das frühere Spiel mit fünf Leveln bleibt unter `?klassik=1` erreichbar, mit eigenem Code-Paket, das nur dann geladen wird; im Menü führt je ein Link vom einen zum anderen. Die frühere Adresse `?projekt=1` öffnet weiterhin das Projekt. Kapitel 3 bis 13 gelten für das frühere Spiel und für alles, was das Projekt daraus übernimmt (Situationen, Anzeigen, Bild, Ton, Speichern, Logging) | M | E (Verbleib des früheren Spiels V) | U |
| P-02 | Das Projekt hat ein Bild: einen Turm in fünf Abschnitten (14.11, P-72). Die Spielarten werden auf der Baustelle im Bild gespielt (14.12, Entscheid Fynn, 29.11.2026: «wie ein Formular ausfüllen» war der Mangel der reinen Textfassung). Jede bleibt als Text vollständig spielbar (M-04); mit `?renderer=none` oder ohne WebGL läuft das ganze Projekt ohne Bild (G-06) | M | E | U |
| P-03 | Beide Spiele teilen sich Speicherstand, Logging und Fehlerbericht. Der Stand des einen bleibt unberührt, wenn man das andere spielt. «Projekt zurücksetzen» löscht nur das Projekt; «Fortschritt löschen» im Spiel mit fünf Leveln löscht wie bisher alles (F-705) | M | V | U |

### 14.2 Ablauf einer Phase

1. **Start:** Die Startseite stellt den Fall und die fünf Phasen vor.
2. **Briefing:** Die Phase nennt ihren Prozessschritt und ihre Lernziele. Ab Phase 2 gibt die Geschäftsleitung eine Tranche frei (P-20).
3. **Nachmeldung** (nur Phase 2 und 3, nur wenn im Register echte Risiken fehlen): Das Team meldet übersehene Risiken (P-23).
4. **Theorie:** Zwei bis vier Karten zum Prozessschritt.
5. **Spielart:** Das Minigame der Phase. Es liest und verändert das Register.
6. **Situationen:** Zwei bis drei Situationen im bisherigen Format als Übergang.
7. **Abnahme:** Bestanden, nicht bestanden oder eingestürzt. Im ersten Fall geht es mit Register und Anzeigen in die nächste Phase, sonst beginnt diese Phase neu (P-22).
8. **Schluss:** Nach Phase 5 zeigt das Spiel den Lebenslauf jedes Risikos (P-40).

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-04 | Es gibt fünf Phasen in fester Reihenfolge, je eine pro Prozessschritt: Identifizieren, Bewerten, Massnahmen, Überwachen, Grenzen der AI. Die Themen aus F-401 bis F-405 bleiben | M | E | U |
| P-05 | Jede Phase läuft in den Abschnitten aus 14.2 ab. In jedem Abschnitt ist genau festgelegt, welche Eingaben gelten; alles andere wird abgelehnt | M | E | U |
| P-06 | Für die Situationen einer Phase gelten F-201 bis F-212 unverändert (drei Optionen, Wirkung auf die Anzeigen, Punkte 2/1/0, gemischte Reihenfolge). Pro Durchgang werden sie aus dem Pool der Phase gezogen | M | E | U |
| P-07 | Die Theorie kann übersprungen werden, sobald die Phase einmal begonnen wurde (zweiter Anlauf), wie F-505 | S | V | U |

### 14.3 Risikoregister

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-10 | Das Register ist Teil des Spielstands und gehört der Spielerin oder dem Spieler. Pro Eintrag hält es fest: Risiko, Herkunft (Erkundung, Nachmeldung, Überwachung), Phase der Aufnahme, ob sauber formuliert, Bewertung (Wahrscheinlichkeit und Auswirkung je tief, mittel, hoch; im Team geprüft oder nicht), ob unter den wichtigsten, Massnahme (eine der vier Strategien aus M-21), Status (offen, eingetreten, erledigt) und den Vermerk «beruht auf ungeprüfter AI-Angabe» | M | E | U |
| P-11 | Das Register ist während des ganzen Projekts mit einem Knopf aufklappbar und zeigt alle Einträge mit Bewertung, Massnahme und Status | M | E | U |
| P-12 | Hinter dem Register liegt ein fester Vorrat pro Projekt. Pro Projekt-Durchgang zieht der Seed 10 echte und 4 Scheinrisiken; der Vorrat hat mindestens je 4 und 1 mehr (also 14 und 5), damit zwei Durchgänge sich unterscheiden. Die Ziehung gilt für das ganze Projekt und ändert sich bei einem neuen Anlauf einer Phase nicht | M | V | U |
| P-13 | Jedes echte Risiko hat Ort, Ursache, Ereignis und Folge, eine wahre Wahrscheinlichkeit und Auswirkung, eine AI-Schätzung mit Begründung, die davon abweichen kann, einen Schaden auf die Anzeigen und eine empfohlene Strategie. Jedes Scheinrisiko hat eine Erklärung, warum es keines ist, und ebenfalls eine AI-Schätzung | M | E | U (Schema) |
| P-14 | Nur was im Register steht, kann in späteren Phasen bewertet und behandelt werden. Auch Scheinrisiken können aufgenommen werden; sie bleiben bis zum Schluss sichtbar | M | E | U |
| P-15 | Ein Eintrag kann nur ein Risiko der Ziehung sein, und jedes höchstens einmal. Bewertung, Massnahme und Status lassen sich nur an vorhandenen Einträgen setzen. Verstösse sind Fehler der Spielart, kein Spielzug, und brechen mit einer klaren Meldung ab | M | V | U |
| P-16 | Solange eine Spielart nicht gebaut ist, setzt ihr Platzhalter das Register auf einen Standardstand: alle gezogenen echten Risiken, richtig bewertet, die fünf wichtigsten mit der empfohlenen Massnahme. So bleibt das Projekt von Anfang bis Schluss spielbar, und jede Spielart kann einzeln entwickelt und getestet werden | M | V | U |

### 14.4 Anzeigen, Abnahme, Scheitern

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-20 | Budget, Zeit und Stabilität gelten für das ganze Projekt und laufen von Phase zu Phase durch. Zu Beginn jeder Phase ab der zweiten gibt die Geschäftsleitung eine Tranche frei: 12 Punkte Budget und 24 Punkte Zeit, nie über 100. Mehr Zeit als Budget, weil jede Phase Zeit kostet und nur Phase 3 und 4 Budget (P-71) | M | E (Zahlen V) | U |
| P-21 | Keine Phase beginnt mit einer Anzeige unter 30. Liegt eine darunter, wird sie auf 30 gehoben. Ein schwacher Start bleibt spürbar, aber die Phase bleibt gewinnbar | M | V | U |
| P-22 | Fällt eine Anzeige auf null, stürzt der Abschnitt ein, und die Phase beginnt neu, mit dem Register und den Anzeigen vom Start dieser Phase. Das Projekt geht nicht verloren. Dasselbe gilt für eine nicht bestandene Abnahme. Beim neuen Anlauf zieht der Seed die Situationen und den Zufall der Spielart neu; die Risiken des Projekts bleiben dieselben | M | E (neue Ziehung V) | U |
| P-23 | Zu Beginn von Phase 2 und 3 meldet das Team höchstens zwei echte Risiken, die im Register fehlen. Jedes kann für 4 Punkte Zeit nachgetragen werden. Wer nicht nachträgt, spielt ohne sie weiter | M | E (Zahlen V) | U |
| P-24 | Abnahme pro Phase: Punkte der Spielart plus Punkte der Situationen, Schwelle 69 % wie F-211. Sterne pro Phase nach den Regeln zu F-603 (Anteil der Punkte und tiefste Anzeige am Ende der Phase); am Schluss die Summe (höchstens 15) | M | E | U |
| P-25 | Eine bestandene Phase lässt sich nach dem ersten Durchspielen einzeln wiederholen, mit dem Standardregister aus P-16, damit sie nicht vom früheren Spiel abhängt | S | E | O |

### 14.5 Spielarten als Module

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-30 | Jede Spielart ist ein Modul mit drei Teilen: Regeln (`src/core/phases/<id>.ts`), Inhaltsschema und Inhaltsregeln (`src/content/phases/<id>.ts`), Darstellung (`src/ui/phases/<id>.ts`). Die fünf Module heissen `erkundung`, `matrix`, `massnahmen`, `leitstand`, `untersuchung`. Der Ablauf kennt nur die Schnittstelle, kein Modul im Einzelnen | M | E | U |
| P-31 | Die Regeln einer Spielart sind reine Funktionen: Start aus Projekt, Phase, Ziehung, Seed, Register und Anzeigen; ein Schritt aus Zustand und Eingabe ergibt neuen Zustand, neues Register und eine Wirkung auf die Anzeigen; dazu «fertig?», Punkte und ein Spielzug pro Spielweise für die Simulation. Kein Zufall ausser aus dem Seed, keine Uhr (M-03) | M | E | U |
| P-32 | Die Darstellung zeichnet den Zustand und sendet Eingaben; sie enthält keine Regeln. Sie ist reines HTML, mit Tastatur bedienbar (N-104) und setzt Text nur mit `textContent` (S-04) | M | E | U |
| P-33 | Zahlen einer Spielart stehen in `BALANCE.project.phases.<id>`, ihre Texte in `T.project.phases.<id>`, ihre Inhalte im Block `spiel` der Datei `content/projekt/phase-N.json`. Ein Modul ändert ausserhalb dieser Stellen und seiner eigenen Dateien nichts; braucht es mehr von der Schnittstelle, wird das Fundament erweitert, nicht umgangen | M | E | U |
| P-34 | Aus der Bewertung im Register ergibt sich eine Rangfolge (Wahrscheinlichkeit mal Auswirkung, bei Gleichstand in der Reihenfolge der Aufnahme). Nur die obersten fünf bekommen in Phase 3 eine Massnahme | M | E | U (Logik) |

### 14.6 Schluss

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-40 | Nach Phase 5 zeigt das Spiel den Lebenslauf jedes gezogenen echten Risikos: gefunden, nachgemeldet oder übersehen; richtig, falsch oder nicht bewertet; unter den wichtigsten oder nicht; welche Massnahme und ob es die empfohlene war; Status. Dazu die fälschlich aufgenommenen Scheinrisiken und die Zahl der zu Recht weggelassenen | M | E | U |
| P-41 | Die Auswertung zeigt pro Phase Sterne, Punkte und Anzahl Anläufe, dazu die Summe der Sterne und die aktive Spielzeit (F-108) | M | E | U |
| P-42 | Das abgeschlossene Projekt bleibt gespeichert und sichtbar, bis ein neues begonnen wird | S | V | U |

### 14.7 Speichern, Logging, Fehlerbericht

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-50 | Spielstand Version 4: zusätzlich zum bisherigen Stand das Projekt mit Seed, Phase, Anlauf, Prüfpunkt (Register und Anzeigen vom Start der Phase), den Eingaben des laufenden Anlaufs und den Ergebnissen der bestandenen Phasen. Ein Stand der Version 3 wird vollständig übernommen, auch ein laufendes Level | M | E | U |
| P-51 | Der Zustand einer Phase wird nicht gespeichert, sondern beim Laden aus Prüfpunkt, Seed und Eingaben neu gespielt. Darum braucht keine Spielart ein eigenes Speicherformat, und derselbe Ablauf ergibt immer denselben Zustand (Q-06). Eingaben sind schlichte Daten: ein Typ und höchstens sieben einfache Werte | M | V | U |
| P-52 | Lässt sich ein gespeicherter Anlauf nicht mehr nachspielen (geänderte Regeln oder Inhalte), wird nur dieser Anlauf verworfen, mit Hinweis. Passt auch der Prüfpunkt nicht mehr, wird das Projekt verworfen, mit Hinweis. Die Level bleiben in beiden Fällen erhalten. Ist nur das Projekt im Stand unlesbar, gilt dasselbe (F-704) | M | V | U |
| P-53 | Log-Ereignisse `project.start`, `project.resume`, `project.reset`, `project.finish`, `phase.start`, `phase.late.add`, `phase.theory.skip`, `phase.game.start`, `phase.game.finish`, `choice.made`, `phase.collapse`, `phase.finish`, `phase.retry`, `phase.next`, je mit IDs und Anzeigewerten. Jede Spielart loggt ihre Züge unter `phase.<id>.…` | M | E | U |
| P-54 | Der Fehlerbericht enthält für das Projekt Seed, Phase, Anlauf, Prüfpunkt und Eingaben in einer Zeile `PROJEKT-REPLAY`, aus der sich der Ablauf als Test nachstellen lässt (L-07). Er enthält nur IDs und Zahlen (L-06) | M | E | U |

### 14.8 Inhalte und Prüfung

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-60 | Schema der Inhalte Version 3. Das Projekt besteht aus `content/projekt/projekt.json` (Fall, Orte, Risiken) und `phase-1.json` bis `phase-5.json` (Lernziele, Theorie, Situationen, Block `spiel`). Die Level-Dateien tragen ebenfalls Version 3 und sind sonst unverändert | M | E | U |
| P-61 | `validate:content` prüft das Projekt als Ganzes mit Datei, Feld und Grund; `docs/IMPORT.md` beschreibt die Formate und alle Regeln. Jede Spielart bringt Schema und Regeln für ihren Block `spiel` mit | M | E | U |
| P-62 | `content:report` zeigt für das Projekt Risiken und Situationen mit Status und Autor, die Verteilung der AI-Schätzungen und der empfohlenen Strategien | M | E | U |
| P-63 | Der Fall der ersten Version ist ein IT-Projekt: «Kundenportal Talberg», die Einführung eines Kundenportals bei einem erfundenen Energieversorger, mit fünf Orten, 17 echten und 8 Scheinrisiken. Alle Texte sind Entwürfe von Claude Code (Autor «CC», Status `entwurf`) und fachlich nicht geprüft. Für den Fall als Ganzes ist eine Person der Gruppe verantwortlich | M | V | U (Entwurf) |
| P-64 | Für Entwürfe gilt F-906: Der veröffentlichte Build bietet das Projekt nur an, wenn genug freigegebene Risiken und Situationen für einen Durchgang vorhanden sind. Dasselbe gilt für Inhalte im Block `spiel` (Hinweise, Meldungen, Beweisstücke): Jede Spielart, deren Inhalte einen Status haben, entfernt Entwürfe selbst und meldet, ob genug für einen Durchgang bleibt (`selectReleased`) | M | E | U |
| P-65 | `simulate:balance` spielt das ganze Projekt pro Spielweise (sorgfältig, vertretbar, riskant, zufällig) und bricht ab, wenn sorgfältiges Spielen eine Phase wiederholen muss oder riskantes Spielen ohne Wiederholung durchkommt. Weitere Bedingungen folgen mit den Spielarten | M | E | U |
| P-66 | Tests: jede Regel aus 14.3 bis 14.7 als Unit-Test, die Wiedergabe aus Seed und Eingaben, und End-to-End in beiden Fenstergrössen: ganzes Projekt, nicht bestandene Abnahme und Einsturz mit Neustart der Phase, Neuladen mitten in der Phase, defekter Stand, Fehlerbericht kopieren, Tastatur | M | E | U |

### 14.9 Die fünf Spielarten

Jede Spielart entsteht in einem eigenen Arbeitsstrang. Hier steht, was sie leisten muss und was sie am Register ändert. Die Einzelheiten (Schritte, Punkte, Inhaltsformat) legt jeder Strang fest und trägt sie **zuerst hier** und in `docs/IMPORT.md` ein, dann in den Code. Für alle gilt: kein Zeitdruck, keine Geschicklichkeit, als Text spielbar (M-04), AI-Bezug in jeder Phase.

Die Nummern P-100 bis P-149 sind für Phase 1 reserviert, P-150 bis P-199 für Phase 2, P-200 bis P-249 für Phase 3, P-250 bis P-299 für Phase 4, P-300 bis P-349 für Phase 5.

| ID | Phase und Spielart | Was man tut | Wirkung auf das Register | Baut auf | Stand |
|---|---|---|---|---|---|
| P-100 | 1 Identifizieren: Erkundung (`erkundung`) | Fünf Orte des Projekts besuchen. An jedem liegen Hinweise (Gespräch, Dokument, Beobachtung, Vorschlag der AI). Es gibt 12 Erkundungsschritte für rund 18 Hinweise. Pro Hinweis: ins Register oder nicht; bei der Aufnahme die saubere Formulierung (Ursache, Ereignis, Folge) aus drei Varianten wählen. Ein AI-Brainstorming liefert auf einen Schlag mehrere Risiken, darunter generische oder erfundene | Neue Einträge mit Herkunft «Erkundung», auch Scheinrisiken; Vermerk, ob sauber formuliert und ob ungeprüft von der AI übernommen | Rundgang M-10 bis M-15 |U (Text; Einzelheiten P-101 bis P-113) |
| P-150 | 2 Bewerten: Risikomatrix (`matrix`) | Die Karten aus dem eigenen Register einzeln einstufen: zwei Fragen (Wahrscheinlichkeit, Auswirkung), gestützt auf Tatsachen aus dem Projekt. Nach jeder Karte kommt die Rückmeldung. Die AI schlägt für jede Karte ein Feld vor und begründet es; ein Teil ist falsch. «Im Team prüfen» zeigt die wahre Einstufung, kostet Zeit und geht nur viermal. Danach die fünf wichtigsten wählen | Bewertung pro Eintrag, «geprüft», die fünf wichtigsten; Vermerk bei ungeprüft übernommener AI-Einstufung | Prüfung im Team M-23 | U (Text), Einzelheiten unten |
| P-200 | 3 Massnahmen: Planen und Zeitraffer (`massnahmen`) | Für jedes der fünf wichtigsten Risiken eine der vier Strategien wählen und aus Budget und Zeit bezahlen; der Rest ist Reserve. Dann läuft das Projekt in sechs Abschnitten im Zeitraffer, und der Seed entscheidet, welche Risiken eintreten. Vorgesorgte treffen abgeschwächt, übersehene und falsch eingestufte voll. Die AI schlägt einen Plan mit Kostenschätzung vor, der nicht blind übernommen werden darf. Einzelheiten: P-201 bis P-212 | Massnahme pro Eintrag, Status «eingetreten», Vermerk bei ungeprüft übernommenem AI-Plan | Ereignisse M-20 bis M-28 | U (Text; Inhalte Entwurf) |
| P-250 | 4 Überwachen: Leitstand (`leitstand`) | Sechs Projektwochen. Jede bringt drei bis vier Meldungen (Kennzahl, Warnung der AI, Meldung aus dem Team). Pro Woche zwei davon prüfen und bei jeder entscheiden: nichts tun, beobachten, eskalieren. Früh erkannte Abweichungen kosten wenig, spät erkannte viel. Ein Teil der AI-Warnungen ist Fehlalarm, zwei echte Abweichungen meldet die AI nicht. Einzelheiten: P-251 bis P-264 | Status offen, eingetreten, erledigt; neu erkannte Risiken mit Herkunft «Überwachung» | neu | U (Text) |
| P-300 | 5 Grenzen der AI: Untersuchung (`untersuchung`) | Ein Nachbarprojekt ist gescheitert. Als Gutachterin oder Gutachter zehn Beweisstücke einordnen (Halluzination, Datenschutzverstoss, fehlende Verantwortung, in Ordnung) und die Hauptursache benennen. Danach prüft der Bericht das eigene Register auf dieselben Muster | Liest die Vermerke «ungeprüfte AI-Angabe» und zeigt sie; ändert sonst nichts | Einstufung des Rundgangs M-11 | U (Text, Inhalte Entwurf) |

#### Phase 5: Untersuchung (P-300 bis P-349)

Herkunft und Stand wie oben. Alle Zahlen stehen in `BALANCE.project.phases.untersuchung` und sind Vorschläge (**V**), ebenso der Fall «Tarifwechsel 2026» mit seinen 26 Beweisstücken (Autor «CC», Status `entwurf`).

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-301 | Die Untersuchung beginnt mit dem Fall des Nachbarprojekts. Pro Durchgang zieht der Seed 10 Beweisstücke aus dem Vorrat: 3 Halluzinationen, 2 Datenschutzverstösse, 2 mit fehlender Verantwortung, 3 in Ordnung, in gemischter Reihenfolge. Der Vorrat hat pro Befund mindestens eines mehr, damit zwei Durchgänge sich unterscheiden. Auch die Reihenfolge der Hauptursachen mischt der Seed | M | V | U |
| P-302 | Jedes Beweisstück wird einzeln einem von vier Befunden zugeordnet (Halluzination, Datenschutzverstoss, fehlende Verantwortung, in Ordnung). Gleich danach folgen Auflösung und Erklärung. Richtig gibt 2 Punkte; ein Problem erkannt, aber falsch benannt, gibt 1 Punkt; ein übersehenes Problem oder ein falscher Alarm gibt 0 Punkte und kostet 2 Punkte Stabilität | M | V | U |
| P-303 | Vor dem Befund kann ein Beweisstück nachgeprüft werden: Die Prüfung zeigt, was dahintersteckt (gibt es die Quelle, stimmt die Zahl, ist das Werkzeug freigegeben). Das geht dreimal pro Durchgang, einmal pro Beweisstück, und kostet je 2 Punkte Zeit. Ein Teil der Beweisstücke lässt sich ohne Prüfung nicht sicher einordnen | M | V | U |
| P-304 | Nach dem letzten Beweisstück zeigt die Spielart das Dossier im Überblick und fragt nach der Hauptursache: drei bis vier Antworten, genau eine gut, mindestens eine vertretbar und eine riskant. Gut gibt 4 Punkte, vertretbar 2 Punkte und kostet 2 Punkte Stabilität, riskant 0 Punkte und kostet 6 Punkte Stabilität. Die Spielart hat damit höchstens 24 Punkte | M | V | U |
| P-305 | Zum Schluss prüft der Bericht das eigene Register auf dieselben Muster und zeigt: Einträge mit dem Vermerk «ungeprüfte AI-Angabe», Bewertungen, die ungeprüft von der AI übernommen wurden, und Einträge, die Scheinrisiken sind. Er sagt auch, wenn nichts gefunden wurde oder das Register leer ist. Der Bericht liest nur: Er ändert weder Register noch Anzeigen und gibt keine Punkte | M | E | U |
| P-306 | Inhalte im Block `spiel` von `phase-5.json`: der Fall, die Beweisstücke (Art, Titel, Kopfzeile, Inhalt, Befund, Ergebnis der Prüfung, Erklärung, Autor, Status) und die Hauptursachen. `validate:content` prüft IDs, Mindestmengen pro Befund und die Einstufungen der Hauptursachen (`docs/IMPORT.md`). Der veröffentlichte Build zeigt nur freigegebene Beweisstücke und bietet das Projekt nicht an, wenn sie den Vorrat nicht mehr füllen (P-64) | M | E | U |
| P-307 | Simulation: Sorgfältiges Spielen ordnet alles richtig ein und nennt die gute Hauptursache; vertretbares erkennt jedes Problem, benennt aber jedes zweite falsch, und nennt die vertretbare Hauptursache; riskantes winkt alles als «in Ordnung» durch und nennt eine riskante Hauptursache; zufälliges wählt zufällig und prüft gelegentlich nach. Auch das schlechteste Spiel allein bringt die Phase nicht zum Einsturz (höchstens 20 Punkte Stabilität bei einem Start ab 30, P-21) | M | V | U |
| P-308 | Log-Ereignisse `phase.untersuchung.open`, `.check`, `.classify`, `.cause`, `.report`, je nur mit IDs und Zahlen (P-53) | M | E | U |
| P-309 | Darstellung als Text mit einem Bildschirm pro Schritt; die vier Befunde liegen auf den Tasten 1 bis 4, «Weiter» auf Enter (N-104). Entwürfe sind für Autorinnen und Autoren markiert (F-906) | M | E | U |
| P-310 | Abnahme mit dem Hammer: Die Spielart heisst im Bild so. Regeln, Punkte und Texte bleiben P-301 bis P-305. Die Bauleitung der AI hat über Nacht den Nachbarbau zum Fall hochgezogen; jedes Beweisstück ist eines seiner Bauteile. Der Befund ist das Urteil der Abnahme: «In Ordnung» lässt das Bauteil stehen, die drei anderen beanstanden es als hohl | M | E | U |
| P-311 | Bild (P-81): Der Nachbarbau steht vor dem Turm, mit einem Bauteil pro Beweisstück in der Reihenfolge des Dossiers. Das Bauteil auf dem Tisch ist hervorgehoben; ein abgeklopftes trägt eine Hammermarke. Nach dem Befund zeigt es das Ergebnis: zu Recht beanstandet bröckelt es (Loch mit Schutt), zu Recht belassen steht es mit grünem Haken, ein übersehenes Problem bleibt als Riss mit rotem Zeichen stehen, ein zu Unrecht beanstandetes gutes Bauteil ist beschädigt. Was ein Bauteil vor dem Befund zeigt, verrät nichts über das Beweisstück | M | E | U |
| P-312 | Bedienung im Bild (P-76): Ein Tipp auf das hervorgehobene Bauteil klopft es ab (`check`), solange es noch nicht abgeklopft ist und Prüfungen übrig sind; dasselbe geht mit dem Knopf in der Karte. Die vier Befunde bleiben auf den Tasten 1 bis 4. Ohne Bild bleibt die Spielart unverändert | M | E | U |
| P-313 | Tests zu P-310 bis P-312 und P-81: Bauteile aus dem Zustand (offen, auf dem Tisch, abgeklopft, die vier Ergebnisse), nichts wählbar ausser dem Bauteil auf dem Tisch; End-to-End in 3D und am Handy: abklopfen im Bild, Befund, nächstes Bauteil, Neuladen | M | E | U |

Offen für Phase 5: Die Texte des Falls sind fachlich nicht geprüft. Ob falsche Befunde Stabilität kosten sollen und ob drei Prüfungen die richtige Zahl sind, zeigt erst das Spielen. Datenschutz hat im eigenen Register kein Gegenstück; der Bericht prüft dort nur Halluzination und fehlende Prüfung.

#### Phase 1: Erkundung (P-101 bis P-149)

Die Einzelheiten zu P-100. Die Zahlen stehen in `BALANCE.project.phases.erkundung` und sind Vorschläge (**V**), bis Fynn sie bestätigt.

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-101 | Zu jedem gezogenen Risiko (10 echte, 4 Scheinrisiken, P-12) liegt genau ein Hinweis am Ort des Risikos: ein Gespräch, ein Dokument, eine Beobachtung oder eine Auswertung der AI. Welche Hinweise es gibt, bestimmt die Ziehung des Projekts; ihre Reihenfolge und die Reihenfolge der Formulierungen bestimmt der Seed des Anlaufs (M-03). Zusammen mit den fünf Vorschlägen des AI-Brainstormings (P-105) sind das 19 Hinweise | M | E (Zahl V) | U |
| P-102 | Die Erkundung hat 12 Schritte. Einen Hinweis untersuchen kostet einen Schritt, das AI-Brainstorming ebenfalls. Orte wechseln, den nächsten Ort öffnen (P-118), einen untersuchten Hinweis erneut ansehen und entscheiden kosten nichts. Ein Hinweis lässt sich nur an seinem Ort untersuchen. Bis zu zwei Zusatzschritte lassen sich für je 5 Punkte Zeit kaufen, solange die Zeit danach über null bleibt | M | E (Zusatzschritte V) | U |
| P-103 | Zu jedem untersuchten Hinweis entscheidet man einmal: «Ins Risikoregister» oder «Kein Risiko». Der Entscheid gilt und lässt sich nicht mehr ändern. Gleich danach zeigt der Hinweis die Antwort: richtig oder falsch, ob es ein Risiko ist, die Erklärung und bei einer Aufnahme, ob die Formulierung sauber ist oder welchen Mangel sie hat. Das Register hält fest, was entschieden wurde, auch ein aufgenommenes Scheinrisiko (P-14). Was nicht untersucht oder nicht entschieden ist, steht nicht im Register (wie M-12) | M | E (Fynn, 1.12.2026: Rückmeldung sofort; endgültiger Entscheid V) | U |
| P-104 | Wer einen Hinweis aufnimmt, wählt eine von drei Formulierungen. Genau eine ist sauber: Ursache, Ereignis und Folge des Risikos. Die anderen zwei haben einen Mangel (zum Beispiel nur die Folge, eine Massnahme statt eines Risikos, ein heutiges Problem). Der Eintrag hält fest, ob er sauber formuliert ist (P-10). Auch ein Scheinrisiko hat drei Formulierungen, damit die Auswahl nichts verrät | M | E | U |
| P-105 | Das AI-Brainstorming lässt sich einmal starten, und zwar erst, wenn der zweite Ort offen ist (P-118; gibt es nur einen Ort mit Hinweisen, sofort). Es liefert auf einen Schlag fünf Vorschläge aus der Ziehung: drei echte Risiken und zwei Scheinrisiken, je mit Titel, Ort und der Begründung der AI. Pro Vorschlag: ungeprüft übernehmen (Eintrag mit dem Vermerk «beruht auf ungeprüfter AI-Angabe» und nicht sauber formuliert), verwerfen, oder am Ort prüfen (den Hinweis untersuchen, kostet einen Schritt; der Ort muss dafür offen sein). «Alle übernehmen» übernimmt alle offenen Vorschläge. Wer am untersuchten Hinweis entscheidet, ersetzt die Übernahme; der Vermerk fällt weg. Ob ein ungeprüft übernommener oder verworfener Vorschlag stimmt, zeigt erst die Auswertung | M | E (Zahlen V) | U |
| P-106 | Die Erkundung lässt sich jederzeit abschliessen. Danach zeigt eine Auswertung noch einmal jeden untersuchten oder übernommenen Hinweis mit richtig oder falsch und der Erklärung, bei einer unsauberen Formulierung den Mangel, und die Punkte. Von den nicht untersuchten Hinweisen nennt sie nur die Zahl: Was fehlt, meldet später das Team (P-23) | M | V | U |
| P-107 | Punkte für die Abnahme (P-24), höchstens 6. Gefunden: 8 oder mehr echte Risiken im Register geben 3 Punkte, 6 oder 7 geben 2, 4 oder 5 geben 1. Aussortiert: kein Scheinrisiko im Register und mindestens 4 echte gibt 1 Punkt. Formuliert: 6 oder mehr echte Risiken sauber formuliert geben 2 Punkte, 3 bis 5 geben 1 | M | V | U |
| P-108 | Die Erkundung trägt Einträge mit Herkunft «Erkundung» und der Nummer der Phase ein. Stehen beim Start schon Risiken im Register, bleiben sie unverändert; ihr Hinweis gilt als erledigt, und sie zählen bei den Punkten mit. Die Erkundung verändert die Anzeigen nur über gekaufte Zusatzschritte | M | V | U |
| P-109 | Eingaben: `overview`, `visit`, `nextPlace`, `ai`, `open`, `examine`, `fly`, `enter`, `dismiss`, `brainstorm`, `adopt`, `adoptAll`, `reject`, `buyStep`, `finish`, `close`. Jede wird geprüft; was im aktuellen Zustand nicht geht, bricht mit einer klaren Meldung ab (P-05). Log-Ereignisse `phase.erkundung.visit`, `.place`, `.examine`, `.enter`, `.dismiss`, `.brainstorm`, `.adopt`, `.reject`, `.step.buy`, `.finish`, nur mit IDs und Zahlen (P-53) | M | E | U |
| P-110 | Inhalte im Block `spiel.hinweise` von `phase-1.json`: pro Hinweis ID, Risiko, Art, Titel, Text, zwei mangelhafte Formulierungen mit Mangel, bei Scheinrisiken zusätzlich die scheinbar saubere Formulierung, Autor und Status. Geprüft wird: eindeutige IDs nach Muster, jedes Risiko des Projekts hat genau einen Hinweis, die Formulierungen unterscheiden sich, ein freigegebenes Risiko hat einen freigegebenen Hinweis (F-906). Einzelheiten in `docs/IMPORT.md` | M | E | U |
| P-111 | Simulation (P-65): Sorgfältig geht Ort für Ort, kauft einen Zusatzschritt, sobald die Schritte aufgebraucht sind und noch ein Hinweis offen ist, untersucht jeden Hinweis und entscheidet richtig mit sauberer Formulierung. Vertretbar öffnet den zweiten Ort, übernimmt das AI-Brainstorming ungeprüft, untersucht den Rest und formuliert jeden zweiten Eintrag unsauber. Riskant öffnet den zweiten Ort und übernimmt nur das AI-Brainstorming. Zufällig tut bei jedem Zug etwas Erlaubtes | M | E | U |
| P-112 | Darstellung als Text (P-02) in kurzen Ansichten: Übersicht mit den offenen Orten, Schritten, «Weiter zum nächsten Ort», dem AI-Brainstorming (erst ab dem zweiten Ort sichtbar), dem Zusatzschritt (erst sichtbar, wenn die Schritte aufgebraucht sind) und Abschluss; ein Ort mit seinen Hinweisen; ein Hinweis mit den drei Formulierungen (Tasten 1 bis 3) und «Kein Risiko» (Taste 4), nach dem Entscheid mit der Antwort (P-103); das AI-Brainstorming; die Auswertung. Enter führt zum nächsten offenen Schritt: zum nächsten Ort, sobald an den offenen Orten alles entschieden ist, und zum Abschluss erst, wenn kein Ort und kein Schritt mehr übrig ist | M | E | U |
| P-113 | Tests: jede Regel aus P-101 bis P-108 und jede Eingabe mit Normal- und Fehlerfall, Start mit leerem, vollem und mit Scheinrisiken besetztem Register, Wiedergabe aus Seed und Eingaben, die vier Spielweisen, jede Inhaltsregel mit einer ungültigen Datei, End-to-End in beiden Fenstergrössen | M | E | U |
| P-114 | Drohnenflug: Die Eingabe `fly` fliegt eine Stelle im Bild an. Sie ersetzt dort Ortswechsel und Untersuchen in einem Zug: Ein noch nicht untersuchter Hinweis kostet einen Schritt («Anflug») und wird geöffnet; ein schon untersuchter wird ohne Kosten geöffnet. Ohne Schritte, bei unbekannter Stelle, an einem Ort, der noch nicht offen ist (P-118), oder bei einem Risiko, das schon im Register stand, bricht sie ab. Schritte, Punkte und Register bleiben wie in P-102 bis P-108 | M | E (Fynn, 29.11.2026: Drohnenflug) | U |
| P-115 | Bild der Erkundung (P-75): Jeder Hinweis ist eine Stelle auf der Baustelle mit Markierung, gruppiert nach den fünf Orten des Projekts; die Stellen eines Ortes tragen dasselbe Requisit. Im Bild stehen nur die Stellen der offenen Orte (P-118); jede Stelle hat von Anfang an ihren festen Platz. Die Markierung ist hell (offen), orange mit Ausrufezeichen (von der AI vorgeschlagen, erst nach deren Flug), grün oder rot, sobald am Hinweis entschieden ist (P-103), und dunkel mit Strich für ungeprüft Übernommenes oder Verworfenes, das erst die Auswertung auflöst. Startet die AI ihr Brainstorming, fliegt die Drohne eine Runde | M | E | U |
| P-116 | Karte neben dem Bild (P-76): statt Übersicht und Ortsseiten eine kurze Karte mit dem aktuellen Ort («Ort 2 von 5») und seiner Beschreibung, Schritten, Zahl der Einträge, «Weiter zu: nächster Ort», dem AI-Brainstorming (erst ab dem zweiten Ort sichtbar), dem Zusatzschritt (erst sichtbar, wenn die Schritte aufgebraucht sind), dem Abschluss und einer Liste der Stellen der offenen Orte, die von Anfang an offen ist und sich einklappen lässt (Fynn, 1.12.2026); sie dient auch der Tastatur. Ein angeflogener Hinweis zeigt seinen Text und den «Satzkran»: Die drei Formulierungen hängen als Tafeln am Ausleger (Tasten 1 bis 3), dazu «Kein Risiko» (Taste 4). Nach dem Entscheid steht an derselben Stelle die Antwort (P-103), und Enter führt zurück. Ohne Bild gilt unverändert P-112 | M | E (Fynn, 29.11.2026: Satzkran als zweiter Schritt) | U (Tafeln als ganze Sätze; Blöcke für Ursache, Ereignis und Folge einzeln bräuchten neue Inhalte, siehe 14.10) |
| P-117 | Tests zu P-114 bis P-116: `fly` mit Normal- und Fehlerfällen, Stellen und Markierungen aus dem Zustand, Auflösung gleich nach dem Entscheid am Hinweis und für Übernommenes erst in der Auswertung; End-to-End in 3D in beiden Fenstergrössen: Stelle im Bild antippen, Tafel wählen, derselbe Flug mit der Tastatur über die Liste, Neuladen | M | E | U |
| P-118 | Ort für Ort: Die Orte, an denen etwas zu untersuchen ist, öffnen sich in der Reihenfolge des Projekts. Am Anfang ist nur der erste offen. Die Eingabe `nextPlace` öffnet den nächsten; sie kostet nichts, ist jederzeit erlaubt (auch wenn am offenen Ort noch Hinweise liegen) und bricht ab, wenn alle Orte offen sind. Offene Orte bleiben offen. An einem Ort, der noch nicht offen ist, lässt sich nichts besuchen oder untersuchen | M | E (Fynn, 1.12.2026: Ort für Ort) | U |
| P-119 | Tests zu P-103 und P-118: ein Entscheid pro Hinweis mit Antwort, zweiter Entscheid abgelehnt; Reihenfolge der Orte, gesperrter Ort, `nextPlace` am Ende, Brainstorming erst ab dem zweiten Ort und sofort bei nur einem Ort; die vier Spielweisen vom Start weg; End-to-End: Antwort nach dem Entscheid, Markierung im Bild, nächster Ort | M | E | U |

#### Phase 2: Risikomatrix, eine Kiste aufs Mal (P-151 bis P-199)

Fynn, 1.12.2026: Die Spielart war schwer zu verstehen («Ballasting»). Sie ist darum neu gebaut: eine Karte aufs Mal, zwei Fragen, Rückmeldung nach jedem Zug. Der Entscheid ist von Fynn (Herkunft **E**); Zahlen und Einzelheiten sind Vorschläge von Claude (Herkunft **V**), ausser was schon in P-150 steht.

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-151 | Jeder Eintrag des Registers ist eine Karte. Die Karten kommen einzeln, in der Reihenfolge des Registers; es ist immer genau eine Karte offen. Die Karte zeigt Titel und Formulierung, dazu je eine Tatsache aus dem Projekt zur Wahrscheinlichkeit und zur Auswirkung (P-160) und den Vorschlag der AI mit Begründung (P-13). Echte und Scheinrisiken sehen gleich aus. Die Platte ist zu Beginn leer | M | E | U |
| P-152 | Die offene Karte wird mit zwei Antworten eingestuft: Wahrscheinlichkeit (tief, mittel, hoch) und Auswirkung (tief, mittel, hoch). Die Antworten lassen sich ändern, bis die Karte gesetzt ist (`aim`). «Karte setzen» (`place`) geht erst mit beiden Antworten und ist endgültig. «Vorschlag der AI übernehmen» (`accept`) setzt die Karte ohne eigene Antworten auf das Feld der AI | M | E | U |
| P-153 | «Im Team prüfen» geht pro Anlauf viermal und kostet je 3 Punkte Zeit, nur für die offene Karte und nur bevor sie gesetzt ist. Die Karte kommt auf ihr wahres Feld und zählt als richtig eingestuft. Bei einem Scheinrisiko sagt das Team, dass es keines ist, mit der Erklärung aus dem Projekt; die Karte kommt ins tiefste Feld und bleibt im Register (P-14) | M | E (Zahlen V) | U |
| P-154 | Rückmeldung nach jeder Karte, bevor die nächste kommt: richtig, knapp daneben oder falsch eingestuft; die eigene Einstufung und das wahre Feld; pro Achse, ob zu hoch oder zu tief; die Aussage des Teams (P-160); ob der Vorschlag der AI stimmte; die Punkte der Karte. «Nächste Karte» (`next`) führt weiter. Das Register trägt danach die wahre Einstufung; «geprüft» nur nach der Prüfung im Team. Wer den Vorschlag der AI übernommen hat, bekommt den Vermerk «beruht auf ungeprüfter AI-Angabe»; ein Vermerk aus Phase 1 bleibt in jedem Fall | M | E | U |
| P-155 | Nach der Rückmeldung zur letzten Karte führt `next` zur Auswahl der wichtigsten. Eine Karte auslassen oder zurückgehen ist nicht möglich | M | V | U |
| P-156 | Danach wählt man die fünf wichtigsten Risiken (P-34); bei weniger wählbaren Karten entsprechend weniger. Die Matrix zeigt dafür alle Karten auf ihrem wahren Feld. Karten, die sich als «kein Risiko» herausgestellt haben, sind nicht wählbar. Erst der Abschluss der Auswahl setzt die Markierung im Register | M | E | U |
| P-157 | Punkte: 2 für eine Karte auf ihrem wahren Feld, 1 für ein Feld daneben (ein Schritt auf einer Achse), sonst 0. Ein Scheinrisiko gehört ins tiefste Feld. Dazu 1 Punkt pro gewählte Karte, die wirklich zu den wichtigsten gehört; bei Gleichstand an der Grenze zählen alle gleichrangigen. Höchstzahl: 2 pro Karte plus 1 pro wichtigstes echtes Risiko (höchstens 5) | M | V | U |
| P-158 | Nach der Auswahl zeigt eine Auflösung pro Karte noch einmal: richtig, knapp daneben oder falsch eingestuft, die eigene Einstufung und das wahre Feld («deine Einstufung → richtig wäre»), ob der Vorschlag der AI stimmte und ob die Wahl passte (K-07). Die Punkte stehen vorher fest. Ein neuer Anlauf zieht die Risiken neu (P-22), abschreiben lässt sich also wenig | M | E | U |
| P-159 | Ist das Register leer, entfällt die Spielart (0 von 0 Punkten); die Phase besteht dann aus den Situationen | S | V | U |
| P-160 | Inhalte in `phase-2.json`: `spiel.tatsachen` hält pro Risiko (echt oder Schein) höchstens einen Eintrag mit zwei Sätzen, einem zur Wahrscheinlichkeit und einem zur Auswirkung. Sie nennen Beobachtungen, nicht die Stufe. `spiel.teamAussagen` hält pro echtes Risiko höchstens eine Aussage des Teams zur wahren Einstufung. Beides mit Autor und Status. Fehlt ein Eintrag oder ist er im veröffentlichten Build ein Entwurf (P-64), zeigt die Karte nur die Formulierung, die Rückmeldung nur die Einstufung. Karten, wahre Einstufung und AI-Schätzung kommen aus `projekt.json` | M | V | U (Entwürfe) |
| P-161 | Simulation: «sorgfältig» prüft die Karten, bei denen die AI am weitesten danebenliegt, und stuft den Rest richtig ein; «vertretbar» prüft die Hälfte der möglichen Male und nur grobe Fehler, übernimmt sonst die AI; «riskant» übernimmt alles von der AI und wählt die ersten Karten des Registers als die wichtigsten; «zufall» würfelt | M | V | U |
| P-162 | Log-Ereignisse `phase.matrix.aim`, `.place`, `.accept`, `.check`, `.next`, `.pick`, `.pickRanked`, `.finish`, `.close`, je nur mit IDs und Zahlen | M | E | U |
| P-163 | Tests: jede Regel P-151 bis P-161 als Unit-Test, dazu leeres Register, Register mit Scheinrisiko und mit weniger als fünf Karten, Wiedergabe aus den Eingaben; End-to-End in beiden Fenstergrössen: ganze Spielart, Rückmeldung nach einer richtigen und einer falschen Karte, Prüfung im Team und ihre Grenze, Scheinrisiko, Neuladen, Tastatur, Breite | M | E | U |
| P-164 | Statik-Check pro Karte: Die Platte reagiert auf die Karte, die eben gesetzt wurde. Liegt sie richtig, bleibt die Platte gerade. Liegt sie 1, 2 oder mehr Schritte neben ihrem wahren Feld, gilt leichte, deutliche oder starke Schieflage, zur Seite, auf der zu viel angesetzt wurde. Mit der nächsten Karte kommt die Platte zur Ruhe. Die Schieflage kostet Stabilität: 5, 10 oder 20 Punkte für leichte, deutliche oder starke Schieflage, beim Setzen der Karte und ebenso beim Übernehmen des Vorschlags der AI; eine richtig gesetzte oder im Team geprüfte Karte kostet keine. Fällt die Stabilität dabei auf null, stürzt der Turm ein, und die Phase beginnt neu (P-22). Der Satz dazu und der Abzug stehen mit und ohne Bild in Worten da; an den Punkten für die Abnahme ändert die Schieflage nichts | M | E (Fynn, 29.11.2026: Statik-Check; 1.12.2026: pro Karte; 1.12.2026: kostet 5 / 10 / 20 Stabilität, der Turm kann einstürzen; Schwellen V) | U |
| P-165 | Bild der Matrix (P-78): eine Geschossplatte mit neun Feldern auf dem Turm, grün im tiefsten Feld bis rot im höchsten; tiefe Wahrscheinlichkeit vorne, tiefe Auswirkung links. Die offene Karte erscheint als schwebende Kiste mit Marke über dem Feld, sobald beide Antworten stehen. Die gesetzte Kiste steht während der Rückmeldung auf dem gewählten Feld, mit grünem, gelbem oder rotem Deckel (rot zusätzlich mit Balken); mit der nächsten Karte rutscht eine falsch gesetzte Kiste auf ihr wahres Feld. Eine im Team geprüfte Kiste trägt ein grünes Band. Die Platte neigt sich nach P-164 und zittert. Die gewählten wichtigsten Kisten tragen Gurte. Die Kamera geht nah an die Platte | M | E | U |
| P-166 | Bedienung im Bild (P-76): ein Tipp auf ein Feld beantwortet beide Fragen auf einmal (`aim`); gesetzt wird mit «Karte setzen» in der Karte. In der Auswahl der wichtigsten sichert ein Tipp auf eine Kiste sie mit Gurten (`pick`). Die Karte daneben zeigt die offene Karte mit Tatsachen, Vorschlag der AI, den zwei Fragen, «Karte setzen», «Vorschlag der AI übernehmen» und «Im Team prüfen»; die Matrix als Tabelle ist aufklappbar. Ohne Bild steht die Tabelle offen da | M | E | U |
| P-167 | Tests zu P-164 bis P-166: Schieflage in Ruhe, nach Stufen und nach Richtung; Abzug an Stabilität je Stufe, keiner für richtige und geprüfte Karten, Einsturz und Neustart der Phase; Kisten aus dem Zustand (schwebend, gesetzt, gerutscht), Gurte, leeres Register; End-to-End in 3D: Feld antippen, Karte setzen, Rückmeldung, Tastaturweg, Neuladen; als Text: der Satz zur Schieflage | M | E | U |

Offen für Phase 2: Die Karte in der Matrix ist eine Zahl; ziehen mit dem Finger gibt es nicht (Tippen auf das Feld). Ob 3 Punkte Zeit pro Prüfung spürbar genug sind, zeigt erst das Spielen.
#### Phase 4: Leitstand (P-251 bis P-268)

Alle Zahlen sind Vorschläge (**V**) und stehen in `BALANCE.project.phases.leitstand`. Die Texte der Meldungen sind Entwürfe von Claude Code (Autor «CC», Status `entwurf`).

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-251 | Der Leitstand dauert sechs Wochen. Jede Woche zeigt drei bis vier Meldungen mit ihrer Quelle (Kennzahl, Warnung der AI, aus dem Team). Pro Woche lassen sich höchstens zwei prüfen; erst die Prüfung zeigt den Befund. Ungeprüfte Meldungen verfallen mit der Woche | M | E (Zahlen V) | U |
| P-252 | Hinter den Meldungen stehen pro Durchgang vier echte Abweichungen, jede zu einem gezogenen echten Risiko. Der Seed wählt sie aus dem Vorrat, bevorzugt zu Risiken, die im Register noch offen sind, und legt fest, in welcher Woche (1 bis 5, höchstens zwei pro Woche) jede beginnt. Alle übrigen Meldungen sind Fehlalarme; keiner erscheint zweimal | M | V | U |
| P-253 | Eine Abweichung meldet sich in drei aufeinanderfolgenden Wochen, jedes Mal deutlicher: Frühzeichen (unter der Schwelle), Schwelle überschritten, akut. Der Befund nennt Wert und Schwelle, sodass sich die Stufe ablesen lässt | M | V | U |
| P-254 | Zwei der vier Abweichungen meldet die AI in keiner Woche; sie zeigen sich nur in Kennzahlen und im Team. Mindestens eine Abweichung meldet die AI. Wer nur die Warnungen der AI liest, kann den Leitstand darum nicht bestehen. Ein Teil der Warnungen der AI ist Fehlalarm | M | E (Anzahl V) | U |
| P-255 | Zu jeder geprüften Meldung fällt ein Entscheid: nichts tun, beobachten, eskalieren. Die Woche lässt sich erst abschliessen, wenn alle geprüften Meldungen entschieden sind. Beobachten kostet 1 Punkt Zeit; dafür liegt der Befund der nächsten Meldung derselben Abweichung ohne Prüfung vor. Eine Beobachtung gilt für eine Meldung | M | V | U |
| P-256 | Eskalieren beendet eine Abweichung. Kosten: beim Frühzeichen 5 Punkte Zeit (verfrüht), bei überschrittener Schwelle 3 Budget und 2 Zeit (rechtzeitig), im akuten Zustand 40 % des Schadens des Risikos (spät). Einen Fehlalarm zu eskalieren kostet 3 Budget und 5 Zeit und bringt nichts | M | V | U |
| P-257 | Eine Abweichung, die in ihrer akuten Woche nicht eskaliert wird, tritt am Ende dieser Woche ein: Der volle Schaden des Risikos trifft die Anzeigen, oder 60 % davon, wenn im Register eine Massnahme ausser «Akzeptieren» dazu steht. Nach der sechsten Woche tritt alles ein, was noch offen ist | M | V | U |
| P-258 | Register: rechtzeitig oder verfrüht eskaliert setzt den Status «erledigt», spät eskaliert oder eingetreten «eingetreten». Steht das Risiko einer Abweichung nicht im Register, wird es beim ersten Prüfen oder beim Eintreten mit der Herkunft «Überwachung» eingetragen. Andere Einträge bleiben unverändert | M | E | U |
| P-259 | Punkte pro Abweichung: 2 rechtzeitig eskaliert, 1 verfrüht oder spät, 0 eingetreten. Das Maximum (8) steht mit der Ziehung fest. Fehlalarme geben keine Punkte; sie kosten nur, wenn man sie eskaliert | M | V | U |
| P-260 | Nach jedem Entscheid sagt eine Rückmeldung, was die Meldung war und ob die Reaktion passte (gut, vertretbar, riskant). Die Einstufung folgt aus Stufe und Entscheid | M | V | U |
| P-261 | Nach der sechsten Woche zeigt eine Bilanz jede Abweichung mit Ausgang und Punkten, markiert jene, die die AI nie gemeldet hat, und nennt die Zahl der eskalierten Fehlalarme | M | V | U |
| P-262 | Inhalte im Block `spiel` von `phase-4.json`: `abweichungen` (je ein echtes Risiko und drei Meldungen) und `fehlalarme`, beide mit Autor und Status. Geprüft wird: IDs nach Muster und eindeutig; jedes Risiko echt, vorhanden und höchstens einmal; genau drei Meldungen pro Abweichung; genug Abweichungen, genug ohne und genug mit Meldung der AI für jede mögliche Ziehung; mindestens 20 Fehlalarme, davon 5 der AI. Ohne Entwürfe wird der Leitstand nur angeboten, wenn ein Durchgang gefüllt werden kann (P-64) | M | E | U |
| P-263 | Der Leitstand ist als Text vollständig spielbar, auch mit der Tastatur: 1 bis 4 prüft die Meldung an dieser Stelle; steht ein Entscheid aus, wählen 1 bis 3 den Entscheid; Enter schliesst die Woche ab | M | E | U |
| P-264 | Log-Ereignisse `phase.leitstand.check`, `phase.leitstand.decide`, `phase.leitstand.week`, `phase.leitstand.close` mit Woche, Meldungs-ID, Stufe und Entscheid. Simulation: sorgfältig prüft die dringendste Meldung und entscheidet nach Befund; vertretbar prüft der Reihe nach und reagiert eine Stufe zu spät; riskant prüft und eskaliert nur Warnungen der AI; zufällig wählt blind | M | E | U |
| P-265 | Risswache: Die Spielart heisst im Bild so. Regeln, Kosten und Punkte bleiben P-251 bis P-261. Neu in beiden Fassungen: Eine Meldung sagt, seit wie vielen Wochen sich an ihrer Stelle etwas zeigt («seit 2 Wochen»), sobald es mehr als eine ist. So lässt sich eine Abweichung, die wächst, von einem Fehlalarm unterscheiden, der nach einer Woche verschwindet; geprüft werden muss sie trotzdem. Die Simulation nutzt den Hinweis nicht | M | E (Hinweis V) | U |
| P-266 | Bild (P-80): Jede Meldung der Woche ist ein Zeichen am Gebäude, nach Quelle: Haarriss (aus dem Team), flackernde Lampe (Kennzahl), Sirene (Warnung der AI). Eine Abweichung bleibt alle Wochen an derselben Stelle und wird mit jeder Woche grösser; die Stellen verteilt der Seed, sodass der Ort nichts verrät. Nach der Prüfung zeigt das Zeichen den Befund: Fehlalarm (grüner Haken), Abweichung (roter Riss in der Grösse ihrer Stufe), beobachtet (Kamera davor), eskaliert (geflickt). Was eingetreten ist, klafft in der Woche danach als Loch. Die Bilanz zeigt jede Abweichung geflickt oder als Loch | M | E | U |
| P-267 | Bedienung im Bild (P-76): Jedes Zeichen trägt die Nummer seiner Meldung in der Karte. Ein Tipp auf ein ungeprüftes Zeichen schickt eine Prüferin hin (`check`), solange eine frei ist; die Entscheide fallen in der Karte. Die Karte nennt die Meldungen mit Nummer und bleibt mit den Tasten aus P-263 bedienbar | M | E | U |
| P-268 | Tests zu P-265 bis P-267 und P-80: Zeichen aus dem Zustand (Quelle, Grösse, Befund, Entscheid), feste Stelle einer Abweichung über die Wochen, keine Stelle doppelt, Loch nach dem Eintreten, Bilanz; der Hinweis «seit n Wochen» als Text; End-to-End in 3D: Zeichen antippen, entscheiden, Woche abschliessen, Neuladen | M | E | U |

Offen für den Leitstand: Die Kosten und Punkte sind nicht an echten Spielerinnen und Spielern gemessen. Mit den Platzhaltern der Phasen 1 bis 3 beginnt Phase 4 immer mit dem Standardregister; wie hart der Leitstand nach einer schwachen Phase 3 ist, zeigt sich erst, wenn alle Spielarten zusammen laufen.

#### Phase 3: Planen und Zeitraffer (P-201 bis P-216)

Alle Einzelheiten sind Vorschläge von Claude (Herkunft **V**) und von Fynn noch nicht bestätigt. Die Zahlen stehen in `BALANCE.project.phases.massnahmen`.

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-201 | Die Spielart läuft in vier Schritten: Risiko für Risiko eine Strategie wählen, Übersicht des Plans mit Kosten und Reserve (jede Massnahme lässt sich ändern), Zeitraffer, Bilanz. Sie beginnt ohne Vorstufe beim ersten Risiko. Kein Zeitdruck; jeder Schritt wird von Hand ausgelöst | M | E (Fynn, 1.12.2026: direkt mit dem ersten Risiko) | U |
| P-202 | Geplant wird für die Einträge des Registers mit der Marke «unter den wichtigsten» (P-34), in der Rangfolge, höchstens fünf. Trägt kein Eintrag die Marke, gibt es nichts zu planen, und der Zeitraffer läuft ohne Massnahmen. Auch ein Scheinrisiko unter den wichtigsten wird geplant; die Spielart verrät nicht, dass es keines ist | M | V | U |
| P-203 | Pro Risiko zeigt jede der vier Strategien (M-21, feste Reihenfolge) eine konkrete Massnahme, ihre Kosten in Budget und Zeit und ihre Wirkung, bevor gewählt wird. Kosten: klein 2, mittel 4, gross 7 Punkte; Akzeptieren ist kostenlos. Bezahlt wird der ganze Plan beim Start des Zeitraffers, vorher nichts | M | V | U |
| P-204 | Ein Plan muss eine Reserve lassen: Würde er Budget oder Zeit auf null bringen, ist der Start gesperrt und nennt den Grund. Weil Akzeptieren nichts kostet, gibt es immer einen Plan, der startet | M | V | U |
| P-205 | Der Zeitraffer hat sechs Abschnitte. Beim Start der Spielart legt der Seed fest, welche vier der gezogenen echten Risiken eintreten und in welchem Abschnitt (je einer, zwei Abschnitte bleiben ruhig). Wahrscheinliche Risiken werden eher gezogen: Gewicht 1 für tief, 3 für mittel, 6 für hoch, nach der wahren Wahrscheinlichkeit. Scheinrisiken treten nie ein. Die Zahl ist fest, damit das Glück entscheidet, welche Risiken treffen, nicht wie viele | M | V | U |
| P-206 | Tritt ein Risiko ein, wirkt sein Schaden (P-13) nach der gewählten Strategie wie in M-21: Vermeiden nichts, Vermindern jede Wirkung eine Stufe kleiner, Übertragen ohne die Wirkung auf das Budget, Akzeptieren voll. Ein Risiko ohne Massnahme trifft voll: weil es nicht im Register steht oder weil es nicht unter den wichtigsten ist. Schaden im Zeitraffer: klein 4, mittel 9, gross 16 Punkte (gesenkt mit P-71). Fällt eine Anzeige auf null, stürzt der Abschnitt ein (P-22) | M | V | U |
| P-207 | Register: Beim Start des Zeitraffers wird die Massnahme jedes geplanten Eintrags eingetragen. Ein Eintrag, dessen Risiko eintritt, bekommt den Status «eingetreten», ausser es wurde vermieden. Ein Risiko, das nie im Register stand, bekommt auch jetzt keinen Eintrag | M | V | U |
| P-208 | AI-Bezug: Die AI legt für jedes Risiko eine Strategie, eine Kostenschätzung und eine Begründung vor. Ein Teil der Strategien ist nicht die empfohlene, ein Teil der Schätzungen stimmt nicht; es gelten immer die tatsächlichen Kosten. Der Vorschlag steht als Etikett an der Strategie, die die AI wählt, mit ihrer Kostenschätzung. Solange der Plan nicht vollständig ist, übernimmt die Eingabe `adoptAi` den Vorschlag der AI für alle Risiken, die noch keine Strategie haben, und führt zur Übersicht; beim ersten Risiko ist das der ganze Plan. Jede so übernommene Massnahme, die danach nicht selbst entschieden wurde, bekommt im Register den Vermerk «beruht auf ungeprüfter AI-Angabe» (P-10) | M | V | U |
| P-209 | Punkte pro geplantem Risiko, unabhängig vom Ausgang (M-25): 2 für die empfohlene Strategie, 1 für eine andere aktive Strategie, wenn auch die empfohlene aktiv ist, sonst 0. Ein Scheinrisiko gibt 1 Punkt, wenn es akzeptiert wurde, sonst 0. Höchstzahl: 2 pro geplantem Risiko, also 10 bei fünf | M | V | U |
| P-210 | Die Bilanz zeigt, was im Zeitraffer geschah, und pro Massnahme ein Urteil wie in M-27 («Gut entschieden», «Gut entschieden, trotzdem Pech», «Glück gehabt», «Hier hat die Vorsorge gefehlt», «Sicher, aber teuer»), bei Scheinrisiken «Zu Recht nichts ausgegeben» oder «Geld für ein Scheinrisiko». Dazu die empfohlene Strategie mit Begründung, den Hinweis auf ungeprüft Übernommenes und den Vergleich von Kostenschätzung der AI und tatsächlichen Kosten | M | V | U |
| P-211 | Inhalte: Der Block `spiel` von `phase-3.json` enthält pro Risiko des Projekts einen Plan (Massnahmen mit Kosten, Vorschlag der AI, Erklärung, Autor, Status). Format und Regeln stehen in `docs/IMPORT.md`. Die 19 Pläne der ersten Version sind Entwürfe von Claude Code (Autor «CC») und fachlich nicht geprüft | M | V | U (Entwurf) |
| P-212 | Simulation und Tests: Sorgfältig spielt die empfohlenen Strategien, vertretbar übernimmt den Plan der AI ungeprüft, riskant akzeptiert alles, zufällig wählt zufällig. Unit-Tests für jede Regel aus P-201 bis P-211 und die Wiedergabe; End-to-End in beiden Fenstergrössen: ganze Spielart ab dem ersten Risiko, Etikett der AI, AI-Plan übernehmen und ändern, Neuladen im Zeitraffer, Tastatur | M | V | U |
| P-213 | Bau vor dem Sturm: Die Spielart heisst im Bild so. Regeln, Kosten, Ziehung und Bilanz bleiben P-201 bis P-210; neu ist nur, wie sie gezeigt und bedient werden. Jede Strategie ist ein Bauteil: Umbau (vermeiden, grüne Bauwand), Stützgerüst (vermindern), Versicherungsschild (übertragen), «nichts bauen» (akzeptieren, ein leerer Platz mit Fähnchen). Die Namen der vier Strategien bleiben daneben stehen (M-21) | M | E | U |
| P-214 | Bild (P-79): Jedes Risiko, das eine Massnahme bekommt, hat einen Bauplatz am Gebäude; dort steht sein Bauteil, sobald es gewählt ist. Über der Baustelle hängt der Sturm, vom Beginn der Planung bis zur letzten Welle. Jede Welle des Zeitraffers zeigt, ob der Sturm einschlägt oder vorbeizieht, und am Bauplatz des getroffenen Risikos, ob das Bauteil gehalten hat (Schaden gemildert), gebrochen ist (voller Schaden) oder der Sturm dort nichts fand (vermieden). Ein Risiko ohne Bauplatz, also übersehen oder zu tief eingestuft, schlägt als Einschlag am Gebäude ein. Die Urteile der Bilanz (P-210) zeigt das Bild nicht vorweg | M | E | U |
| P-215 | Karte neben dem Bild (P-76): Bei der Wahl stehen die vier Bauteile mit Kosten und Wirkung (Tasten 1 bis 4), darüber die Reserve an Budget und Zeit als Balken, die mit jedem Bauteil schrumpfen; das Bauteil, das die AI vorschlägt, trägt ihr Etikett (P-208), und darunter steht der Knopf, der ihren Vorschlag für alle offenen Risiken übernimmt; Formulierung, eigene Bewertung und die Begründung der AI sind aufklappbar. In der Übersicht ändert ein Tipp auf einen Bauplatz im Bild dessen Bauteil (`revise`); dasselbe geht mit «Ändern» in der Karte. «Sturm kommen lassen» startet den Zeitraffer, «Nächste Welle» spielt ihn Welle um Welle (M-04: kein Zeitdruck). Ohne Bild bleibt die Spielart unverändert | M | E | U |
| P-216 | Tests zu P-213 bis P-215 und P-79: Bauplätze aus dem Zustand (offen, gewählt, in Arbeit), Ausgang je Welle (gehalten, gebrochen, verschont), Einschlag eines Risikos ohne Bauplatz, Sturm je Abschnitt des Spiels, leeres Register; End-to-End in 3D: Bauteil wählen, Bauplatz im Bild antippen und ändern, Sturm bis zur Bilanz, Neuladen | M | E | U |

Festgelegt, weil das Konzept es offen lässt, bitte bestätigen:

- **Schaden schwächer als bei einem Entscheid.** Im Zeitraffer treffen vier Risiken hintereinander. Mit den Punkten der Entscheide (6, 14, 26) stürzt auch ein guter Plan regelmässig ein. Gemessen über 3000 Durchgänge mit dem Standardregister: Wer mit 50, 50 und 30 Punkten in die Phase kommt (schwächster möglicher Start), stürzt mit den empfohlenen Strategien in 9 % der Fälle ein, ohne Massnahmen in 63 %.
- **Vermiedenes bleibt «offen».** Den Status «erledigt» vergibt Phase 4.
- **Die AI wird nicht «im Team geprüft».** Anders als in M-23 kostet das Prüfen keine Zeit: Die tatsächlichen Kosten stehen bei jeder Strategie, und wer selbst wählt, hat geprüft. Blind ist nur, wer den Plan als Ganzes übernimmt.
- **Der Schaden eines Risikos ist vor der Wahl nicht als Zahl sichtbar**, nur Ursache, Ereignis, Folge und die eigene Bewertung aus Phase 2. Sonst wäre ein Scheinrisiko sofort erkennbar, und eine falsche Bewertung aus Phase 2 hätte keine Folgen.

### 14.11 Turm, Standard und Balance über alle Phasen

Aus dem Abschluss vom 29.11.2026. Alles hier ist **V**, bis Fynn es bestätigt, ausser dem Entscheid, das Projekt zum Standard zu machen (P-01).

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-70 | Jede Phase setzt drei Stockwerke: eines, wenn ihre Spielart endet, und eines pro Entscheid in den Situationen (F-407). Das Stockwerk der Spielart ist sauber ab 85 % ihrer Punkte, angeschlagen ab 60 %, sonst beschädigt (F-408); eine Spielart ohne Punkte setzt ein sauberes. Jedes Stockwerk hält die Anzeigen des Moments fest; das oberste zeigt die Anzeigen von jetzt. Eine Spielart, die den Turm zum Einsturz bringt, setzt keines | M | V | U |
| P-71 | Balance über das ganze Projekt, geprüft von `simulate:balance` über 300 Projekte pro Spielweise: Sorgfältiges Spiel beendet keine Phase mit einer Anzeige unter 20 und das Projekt mit keiner unter 30 (kritischer Bereich). Eine fünfte Spielweise «gemischt» spielt 80 % ihrer Züge sorgfältig und 20 % vertretbar; sie muss in mindestens 90 % der Projekte den Schluss erreichen. Verletzt, bricht `npm run check` ab | M | V | U |
| P-72 | Das Bild des Projekts ist ein einziger Turm auf einem Bauplatz der Stadt, gezeichnet von derselben 3D-Ansicht wie die Level (G-01 bis G-10 gelten): Neigung, Wackeln, Risse und Warnschilder folgen den Anzeigen (F-205); ein Gesims trennt die Abschnitte der Phasen; die Tageszeit folgt der Phase (G-21: Morgen bis Nacht); nach einer nicht bestandenen Abnahme ist der Bauplatz abgesperrt (G-51), bei einer Anzeige auf null stürzt der Turm ein (G-45) und steht beim neuen Anlauf wieder bis zum letzten abgenommenen Abschnitt; nach Phase 5 kommt das Dach, und der Schluss zeigt die Schlussansicht mit den Sternen des ganzen Projekts (G-53). Die Startseite zeigt den Turm, soweit er steht. Was das Bild zeigt, berechnet `core` (`src/core/project/scene.ts`) | M | V | U |
| P-73 | Oberfläche über dem Bild wie in den Leveln: Anzeigen oben, Text als Blatt unten (Handy) oder Spalte rechts (Laptop), einklappbar (G-63, G-64); am Handy klappt das Blatt kurz von selbst ein, wenn ein Stockwerk gesetzt wird oder eine Phase endet. Ton-Schalter und Geräusche für Entscheid, Stockwerk, Warnung, Einsturz, Abnahme (F-801 bis F-805). Unter 480 px zeigen Menü, Ton und Register nur ihr Symbol; der Name bleibt für Bildschirmleser | M | V | U |
| P-74 | Tests: Regeln aus P-70 bis P-72 als Unit-Tests; End-to-End in beiden Fenstergrössen: Projekt an der Adresse ohne Zusatz in 3D, Stockwerke nach Spielart und Entscheid und nach Neuladen, Einsturz und neuer Anlauf, Dach und Schluss bei Nacht innerhalb der Dreieck-Grenze (T-01), Einklappen und Ton-Schalter, reduzierte Bewegung, früheres Spiel unter `?klassik=1`. Das ganze Projekt Klick für Klick läuft als Text (P-66) | M | V | U |

Gemessen am 29.11.2026 (300 Projekte pro Spielweise, alle fünf Spielarten):

| | vorher (Tranche 20/20, Schaden 5/11/20) | jetzt (Tranche 12/24, Schaden 4/9/16) |
|---|---|---|
| sorgfältig: tiefste Anzeige am Schluss | 18 | 38 |
| sorgfältig: tiefste Anzeige am Ende einer Phase | 6 | 25 |
| sorgfältig: Projekte ohne Wiederholung | 100 % | 100 % |
| gemischt: erreichen den Schluss | nicht gemessen | 100 %, 77 % ohne Wiederholung, 0.3 Wiederholungen pro Projekt |
| vertretbar, riskant, zufällig: erreichen den Schluss | 0 % | 0 % |

Die Zeit war der einzige Engpass: Gute Optionen kosten fast immer Zeit, dazu kommen Schritte, Prüfungen und der Zeitraffer von Phase 3. Das Budget lag dagegen am Schluss meist über 90. Darum gibt die Tranche jetzt mehr Zeit und weniger Budget, und der Schaden im Zeitraffer ist etwas kleiner.

### 14.12 Spielarten im Bild

Entscheid Fynn, 29.11.2026: Die fünf Phasen fühlten sich «wie ein Formular ausfüllen» an; der Fokus auf Bild und Spiel ging verloren. Die Abwechslung der fünf Spielarten bleibt, gebaut wird vom bestehenden Stand aus. Aus zehn Ideen gewählt: Phase 1 Drohnenflug mit Satzkran, Phase 2 Statik-Check, Phase 3 Bau vor dem Sturm, Phase 4 Risswache, Phase 5 Abnahme mit dem Hammer. Regeln, Punkte, Register und Inhalte der Spielarten bleiben, soweit hier nichts anderes steht; neu ist, dass auf der Baustelle gespielt wird. M-04 gilt weiter: kein Zeitdruck, keine Geschicklichkeit, alles mit Tastatur und als Text.

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| P-75 | Eine Spielart kann ihr Spielfeld auf die Baustelle legen: Ihr Modul liefert aus dem Zustand eine Beschreibung (`site`), der Ablauf reicht sie an das Bild weiter, ohne die Spielart zu kennen (Architektur-Regel 9). Erste Bausteine: Stellen rund um das Gebäude mit Requisit und Markierung (dieselben wie im Rundgang, M-15), auf zwei Ringen und nach Gruppen verteilt, und die Drohne, die auf Geheiss der Spielart eine Runde fliegt. Das Spielfeld steht nur, solange die Spielart läuft. Das Bild enthält keine Regeln | M | E | U |
| P-76 | Über jeder Stelle im Bild liegt ein HTML-Knopf (G-04); ein Klick löst die Eingabe der Spielart aus. Die Knöpfe sind nur für Zeiger gedacht: Jede dieser Eingaben ist auch in der Karte mit der Tastatur erreichbar. Solange im Bild gespielt wird, ist der Text eine kurze Karte; am Handy ist das Blatt dann nur so hoch wie nötig und höchstens das halbe Fenster. Ist das Register, das Menü oder eine andere Stufe offen, sind die Knöpfe weg. Am Handy (Hochformat) liegt jeder Knopf im Bild frei und über der Karte; die Kamera rückt dafür in Phase 1 und 2 näher heran (Entscheid Fynn, 29.11.2026: «Handy auch wichtig»). Ein End-to-End-Test pro Phase prüft das | M | E | U |
| P-78 | Weiterer Baustein des Spielfelds (P-75): eine Platte mit drei mal drei Feldern auf dem obersten Stockwerk, darauf Kisten mit Zustand (offen, gesetzt, geprüft, in der Hand, gesichert, Urteil), eine Neigung in zwei Richtungen und ein Zittern in drei Stufen. Solange die Platte steht, hängt kein Stockwerk am Kran, und die Kamera zeigt die Platte aus der Nähe. Kisten und Felder haben je einen Knopf (P-76) | M | E | U |
| P-79 | Weiterer Baustein des Spielfelds (P-75): Bauplätze an den Stockwerken des Gebäudes. Jeder trägt ein Bauteil (keines gewählt, bewusst leer, Bauwand, Gerüst, Schild), kann hervorgehoben sein und nach einem Ereignis einen Ausgang zeigen (gehalten, gebrochen, verschont), in Form und Farbe (N-303). Das Bild verteilt die Plätze auf die Stockwerke und die beiden Seiten zur Kamera; wählbare Plätze haben einen Knopf (P-76). Dazu kann die Spielart ein Ereignis über die Baustelle hängen (dieselbe Darstellung wie M-28) und es mit einer Rundenzahl erneut abspielen lassen | M | E | U |
| P-80 | Weiterer Baustein des Spielfelds (P-75): Zeichen an den Stockwerken des Gebäudes, jedes auf einer von der Spielart genannten festen Stelle. Ein Zeichen hat ein Aussehen (Riss, Lampe, Sirene), eine Grösse in drei Stufen und einen Zustand (offen, Befund, entwarnt, beobachtet, geflickt, Loch), in Form und Farbe (N-303), und kann eine kurze Beschriftung auf seinem Knopf tragen. Das Bild legt vier Stellen auf jedes Stockwerk, von oben nach unten; die Kamera zeigt dafür die oberen drei Stockwerke, damit am Handy alle Stellen über der Karte liegen | M | E | U |
| P-81 | Weiterer Baustein des Spielfelds (P-75): ein Nebenbau vor dem Gebäude aus bis zu zehn Bauteilen in zwei Reihen. Jedes Bauteil hat eines von fünf Aussehen (Tür, Rohr, Tafel, Fenster, Wand) und einen Zustand (offen, abgeklopft, steht, gebröckelt, übersehen, beschädigt), in Form und Farbe (N-303), und kann hervorgehoben sein. Die Kamera zeigt den Nebenbau aus der Nähe | M | E | U |
| P-77 | Reihenfolge: eine Phase pro Commit im selben Pull Request, zuerst Phase 1. Jede Phase trägt ihre Einzelheiten in ihrem Abschnitt von 14.9 nach | S | E | U |

### 14.10 Offen

- **Reihenfolge und Termin.** Abgabetermin und Zustimmung der Gruppe zum Umbau sind offen (O-10). Bis dahin bleibt das Spiel mit fünf Leveln die Rückfallposition (P-01).
- **Gleicher Seed beim Neustart einer Phase?** Umgesetzt ist die neue Ziehung (P-22): Man kann nicht auswendig spielen, sieht aber auch nicht dieselbe Situation ein zweites Mal. Umstellen ist eine Zeile in `src/core/balance.ts`.
- **Härte der Kette.** Tranche (12 Budget, 24 Zeit), Untergrenze 30 und Nachmeldung für 4 Punkte Zeit sind Vorschläge, gemessen in 14.11. Zu bestätigen von Fynn.
- **Einzelne Phase wiederholen (P-25)** ist noch nicht gebaut.
- **Bild.** Der Turm steht (P-72). Nicht gebaut: eine eigene Sequenz mit Banner und Sternen nach jeder Phase (G-50 bis G-52), «Stadt ansehen» und «Bild speichern» am Schluss (G-54), ein Einsturz nur des obersten Abschnitts.
- **Satzkran.** Gebaut ist die Wahl aus drei ganzen Sätzen als Tafeln am Kran (P-116). Die Idee mit einzelnen Blöcken für Ursache, Ereignis und Folge, bei der ein falscher Block die Mauer zum Wackeln bringt, bräuchte pro Hinweis neue Inhalte von der Gruppe und eine Rückmeldung pro Block; heute gibt P-103 sie pro Hinweis.
- **Stabilität und Budget.** Wer gut entscheidet, hat die Stabilität ab Phase 1 bei 100, weil jede gute Option der Situationen sie hebt; das Budget wird nur in Phase 3 und 4 knapp. Die Zeit ist die Anzeige, die entscheidet. Das zu ändern heisst, die Wirkungen der Situationen in den Phasen-Dateien anzupassen, und gehört der Gruppe.
- **Früheres Spiel.** Ob das Spiel mit fünf Leveln unter `?klassik=1` bleibt oder entfernt wird (P-01).
- **Die 60 Situationen der Level** bleiben in den Level-Dateien. Welche als Übergänge in die Phasen wandern, entscheidet die Gruppe; die Phasen haben vorerst je drei eigene Entwürfe.
- **Name.** Ob «Risk Tower» noch passt (O-5).

## 15. Design «Bautafel» (Update 5)

Aus dem Entscheid vom 29.11.2026 (Fynn): Richtung A «Bautafel» aus dem Designvorschlag. Die Oberfläche sieht aus, als gehöre sie auf die Baustelle: weisse Tafeln, Signalgelb, dunkle Kanten, schmale kräftige Titel. Das Handy ist gleich wichtig wie der Laptop. Das Update betrifft alles rund um die Spielarten; die Bilder der Spielarten selbst (14.12) bleiben bei ihren Modulen und übernehmen den Bausatz später.

Herkunft: **E** = entschieden (Fynn, 29.11.2026, Richtung A), **V** = Vorschlag von Claude, von Fynn noch nicht bestätigt. Stand: **U** = umgesetzt, **O** = offen.

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| D-01 | Ein Bausatz für die ganze Oberfläche: Alle Farben, Schriften, Radien und Kanten stehen als benannte Werte am Anfang von `src/ui/styles.css` (`:root`). Die Grundfarben sind Nachtblau (Schrift und Kanten), Tafelweiss (Karten), Signalgelb (Hauptknopf, Bautafel), Warnorange, Grün und Rot (Zustände). Neue Regeln verwenden die benannten Werte und keine eigenen Farbwerte | M | E | U |
| D-02 | Titel, Knöpfe und kurze Beschriftungen stehen in einer schmalen, kräftigen Schrift, Lauftext in der Schrift des Geräts. Die frühere Schreibmaschinenschrift entfällt. Bis über eine eingebaute Schriftdatei entschieden ist (siehe 15.1), kommen die schmalen Schriften des Geräts zum Zug; fehlt eine, die normale | M | E | U |
| D-03 | Knöpfe: weisse Fläche, dunkle Kante, harter Schatten nach unten, beim Drücken sinkt der Knopf ein. Der Hauptknopf einer Seite ist signalgelb, und es gibt pro Seite höchstens einen. Der Fokus der Tastatur ist an jedem Knopf mit einem Rahmen sichtbar, der sich von Weiss, Gelb und Himmel abhebt | M | E | U |
| D-04 | Die Texttafel und alle Karten sind deckend weiss mit dunkler Kante statt halb durchsichtig | M | E | U |
| D-05 | Der Kontrast des Bausatzes wird gemessen statt geschätzt (N-302): Ein Unit-Test liest die benannten Farben und verlangt für jedes Paar aus Schrift und Fläche, das die Oberfläche verwendet, mindestens 4.5 zu 1, für den Fokusrahmen mindestens 3 zu 1. Verletzt, bricht `npm run check` ab | M | V | U |
| D-06 | Anzeigen als kleine Tafeln mit Symbol, Name, Zahl und einem Balken aus zehn Segmenten: grün ab 50, orange darunter, rot im kritischen Bereich (unter 30); die Schwellen stehen in `balance.ts`, wie viele Segmente leuchten, rechnet `core` (solange etwas übrig ist, mindestens eines). Im kritischen Bereich kommen ein Ausrufezeichen neben der Zahl, ein roter Rahmen und ein getönter Grund dazu; das Wort «kritisch» bleibt für Bildschirmleser (N-303). Im Projekt stehen die Anzeigen in einer eigenen Zeile unter den Knöpfen, damit Name und Zahl auch am Handy Platz haben; im früheren Spiel teilen sie die Zeile mit den Knöpfen und zeigen unter 430 px nur Symbol und Zahl (N4). Eine Leiste neben den Knöpfen zeigt, in welcher der fünf Phasen das Projekt steht («Phase 2 von 5», fünf Schritte: erledigt, jetzt, offen; ab 900 px mit dem Titel der Phase) | M | E | U |
| D-07 | Handy (Hochformat), im Projekt: Die Texttafel ist nur so hoch, wie ihr Text braucht, und höchstens das halbe Fenster; das Bild behält also mindestens die Hälfte. Der Knopf zum Einklappen (G-63) sitzt auf ihrer oberen Kante. Auf den gemeinsamen Seiten mit einer Knopfzeile am Schluss (Einstieg in die Phase, Theorie, Rückmeldung, Abschluss der Phase) bleibt diese Zeile in beiden Fenstergrössen ohne Scrollen sichtbar. Die Zeile über einem Titel nennt die Phase und den Schritt («Risiken identifizieren · Theorie 1 von 2»); «Phase 2 von 5» steht nur noch in der Phasenleiste (D-06). Nicht gebaut: die Tafel mit dem Finger ziehen | M | E | U |
| D-08 | Startseite als Bautafel auf zwei Pfosten: Schriftzug «Risk Tower» auf Signalgelb, darunter der Titel des Projekts, «Projektleitung: Du» und die Zahl der Phasen. Darunter eine Karte mit einem Satz, dem Hauptknopf, den fünf Phasen als nummerierten Schritten und dem Hinweis zum Turm; die Beschreibung des Projekts steht hinter «Worum es geht». Der Hauptknopf ist in beiden Fenstergrössen ohne Scrollen sichtbar. Zwischen Tafel und Karte scheint die Stadt durch. Bauherrin und Bauzeit aus dem Vorschlag fehlen, weil die Inhaltsdatei dafür keine Felder hat (15.1) | M | E | U |
| D-09 | Phasenwechsel, Einsturz und Schluss als Schilder: Der Kopf reicht bis an den Rand der Texttafel und nennt Phase und Ergebnis, signalgelb bei «bestanden», dunkel bei «nicht bestanden», mit dem gelb-dunklen Warnband bei Einsturz. Das Warnband steht nur bei Einsturz und Gefahr und ist reine Zier (das Ergebnis steht im Titel). Eine bestandene Phase nennt Sterne, Punkte und unter «Als Nächstes» die folgende Phase. Der Schluss ist das Abnahmeprotokoll mit Stempel «Abgenommen» und den Phasen als Zeilen. Das Bild dahinter wird nicht abgedunkelt; es gehört den Spielarten | S | E | U |
| D-10 | Menü, Risikoregister, die Seite «Rechtliches» und das frühere Spiel (`?klassik=1`) im selben Bausatz. Menü und Risikoregister tragen einen dunklen Tafelkopf, die Spaltenköpfe des Registers einen dunklen Streifen. Das frühere Spiel schliesst ein Level mit denselben Schildern wie das Projekt (D-09). «Rechtliches» ist eine weisse Tafel mit gelbem Kopf und einem Knopf zurück zum Spiel; weil die Seite nichts vom Spiel lädt (S-11), trägt sie eine Kopie der Farben, und ein Unit-Test vergleicht sie mit dem Bausatz | S | E | U |

### 15.1 Offen

- **Schriftdatei.** Vorgeschlagen ist Barlow Condensed für Titel und Barlow für Lauftext, eingebaut ins Spiel (etwa 60 bis 90 KB, nichts von fremden Servern, S-03). Die Lizenz ist die SIL Open Font License, nicht CC0; S-10 müsste dafür um «oder OFL» erweitert werden. Zu entscheiden von Fynn. Bis dahin gilt D-02 mit den Schriften des Geräts.
- **Bautafel.** Der Vorschlag zeigte auf der Tafel auch «Bauherrin» und «Bauzeit». Beides steht heute nur im Fliesstext der Beschreibung. Als eigene Zeilen bräuchte es zwei neue Felder im Projekt (`docs/IMPORT.md`, Schema-Version). Zu entscheiden von Fynn und der Gruppe.
- **Tafel ziehen.** Die Texttafel lässt sich am Handy einklappen, aber nicht mit dem Finger ziehen (D-07).

## 16. Verständlichkeit der Spielarten (Update 6)

Aus dem Auftrag vom 30.11.2026 (Fynn): Testspielerinnen und Testspieler verstehen oft nicht, was sie tun sollen. Jede Spielart hat ein eigenes Bild mit eigenen Wörtern (Kisten, Bauteile, Haarriss, Hammer), und die Regeln stehen als Textblock vor dem Spiel. Das Update macht die fünf Spielarten leichter verständlich. **Es ändert weder Inhalte noch Punkte, Schwellen, Ziehung oder Speicherformat**: Ein Durchlauf mit denselben Eingaben ergibt dieselben Punkte wie vorher (`tests/unit/project/golden-points.test.ts`).

Wo eine Anforderung aus Kapitel 14 das Bild einer Spielart noch mit dessen eigenen Wörtern beschreibt (P-116, P-165, P-213 bis P-215, P-265 bis P-267, P-310 bis P-312), gilt für Knöpfe, Überschriften und Beschriftungen K-04.

Herkunft: **E** = entschieden (Fynn, 30.11.2026), **V** = Vorschlag von Claude. Stand: **U** = umgesetzt.

| ID | Anforderung | Prio | Herk. | Stand |
|---|---|---|---|---|
| K-01 | Geführter erster Zug: Jede Spielart beginnt statt mit einem Erklärtext mit einem Hinweis von höchstens einem Satz, was zu tun ist, und einer Zeile zum Ziel. Was zuerst anzutippen ist, ist hervorgehoben, im Bild und in der Karte. Nach dem ersten gültigen Zug verschwindet die Führung. Ob sie steht, liest die Darstellung aus dem Zustand der Spielart; es gibt dafür keine Eingabe und nichts im Speicherstand | M | E | U |
| K-02 | «Hilfe»: Der bisherige Erklärtext jeder Spielart bleibt in der Karte aufklappbar, mit Tastatur bedienbar, solange gespielt wird | M | E | U |
| K-03 | Die Seite vor einer Phase (Einleitung, Lernziele) und die Theorie bleiben, wie sie sind | S | V | U |
| K-04 | Fachbegriff zuerst: Auf Knöpfen, Überschriften und Beschriftungen steht der Fachbegriff. Das Bild einer Spielart zeigt sich im Bild selbst und in Symbolen, im Text höchstens als Zusatz. Also «Vermindern» (nicht «Stützgerüst»), «Warnung der AI», «Kennzahl», «Hinweis aus dem Team» (nicht Sirene, Lampe, Haarriss), «Nachprüfen» (nicht «Abklopfen»), «Risikomatrix», «Erkundung», «Zeitraffer», «Risiken überwachen», «Untersuchung» als Titel. Kein Knopf und keine Überschrift besteht nur aus einem Wort des Bildes | M | E | U |
| K-05 | Phase 2, Matrix im Bild: Die beiden Kanten der Platte sind mit «Wahrscheinlichkeit» und «Auswirkung» sowie tief, mittel, hoch beschriftet. Jede Kiste trägt gut lesbar die Nummer ihrer Karte; die gewählte ist hervorgehoben. Die Beschriftung liegt als HTML über dem Bild (M-04, Architekturregel 7) | M | E | U |
| K-06 | Phase 2: Der Satz zur Schieflage (P-164) steht während der Rückmeldung im Bild bei der Platte und in der Karte | M | E | U |
| K-07 | Phase 2, Rückmeldung und Auflösung: siehe P-154 und P-158. Dazu Tests: wahres Feld pro Karte, Lage der Kisten während und nach der Rückmeldung, die Zeile «deine Einstufung → richtig wäre» | M | E | U |
| K-08 | Phase 4, Etikett: Nach dem Prüfen trägt jede Meldung ein Etikett nach ihrem Befund: «Fehlalarm», «Schwelle noch nicht erreicht», «Schwelle überschritten» oder, in der letzten Stufe, «Schwelle überschritten, akut». Welches gilt, sagt `core`. Das Etikett nimmt das Deuten des Befundtexts ab; an Regeln und Punkten ändert es nichts | M | E | U |
| K-09 | Phase 4, Knöpfe: Unter «Nichts tun», «Beobachten» und «Eskalieren» steht je eine Zeile, was der Knopf bewirkt und kostet. Bei «Eskalieren» stehen die Kosten, die für diesen Befund gelten (P-256) | M | E | U |
| K-10 | Phase 4: Eine Meldung, deren Befund ohne Prüfung vorliegt, weil die Abweichung beobachtet wird (P-255), ist mit «beobachtet seit Woche X» markiert. X ist die Woche, in der die Beobachtung begann, und bleibt, solange sie Woche für Woche erneuert wird. Der Zustand hält die Woche; er entsteht wie bisher aus den Eingaben (P-51) | M | E | U |
| K-11 | Vorschau: Liegt der Fokus oder der Zeiger auf einem Knopf, dessen Kosten auf dem Knopf stehen (Zusatzschritt, Prüfung im Team, Strategie, Beobachten, Eskalieren, Nachprüfen, Nachtragen), zeigen die Anzeigen Budget, Zeit und Stabilität die Veränderung als Vorschau. Die Antworten der Situationen haben keine Vorschau: Sie wäre die Lösung | M | E | U |
| K-12 | Die Seite vor einer Phase nennt die Startwerte: «Du startest diese Phase mit Budget X und Zeit Y» statt der Tranche «bis zu …» (P-20, P-21 bleiben) | M | E | U |
| K-13 | Phase 3: Die tatsächlichen Kosten stehen wie bisher bei jeder Strategie vor der Wahl (P-203). Das Etikett der AI nennt nur deren Schätzung (P-208) und steht an derselben Strategie wie die tatsächlichen Kosten; die Hilfe sagt, dass die tatsächlichen gelten | M | E | U |
| K-14 | Ein Bedienmuster für alle Spielarten: Bild links, Karte rechts (am Handy Bild oben, Karte unten). Der Knopf zum Weitergehen ist der Hauptknopf, steht immer am unteren Rand der Karte und bleibt dort beim Scrollen. Was sich mit den Tasten 1 bis 4 wählen lässt, zeigt seine Ziffer. Enter löst den Hauptknopf aus. Die Zeile über dem Titel nennt immer die Spielart mit ihrem Fachbegriff | M | E | U |
| K-15 | Tests: Führung steht vor dem ersten Zug und ist danach weg (je Spielart); «Hilfe» ist da; Etiketten, Erklärzeilen und «beobachtet seit» in Phase 4; Auflösung in Phase 2; Vorschau an den Anzeigen; Startwerte. Die Tests zur Tastatur und zur Matrix als Tabelle bleiben | M | E | U |

### 16.1 Bewusst nicht geändert

- Risiken, Lösungen, Punkte, Schwellen der Abnahme, Seed und Speicherformat.
- Die Bilder selbst (Kisten, Bauteile, Zeichen, Nebenbau): Sie bleiben, nur ihre Wörter treten zurück.
- Phase 1: «Erkundung abschliessen» ist erst der Hauptknopf, wenn nichts mehr zu untersuchen ist, damit Enter die Erkundung nicht aus Versehen beendet.
- Phase 3: Die tatsächlichen Kosten stehen nicht im Plan der AI (K-13), sonst wäre das Lernziel «Kostenschätzung der AI prüfen» ausgehebelt.
- Die Antworten der Situationen bekommen keine Vorschau (K-11).
