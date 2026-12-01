# Manuelle Checkliste (Q-09)

Automatische Tests sehen nicht, ob das Spiel gut aussieht und sich gut anfühlt. Diese Liste vor jeder Veröffentlichung auf mindestens einem Handy und einem Laptop durchgehen.

## Geräte

- [ ] iPhone, Safari
- [ ] Android-Handy, Chrome
- [ ] Laptop: Chrome, Firefox, Safari oder Edge

## Darstellung

- [ ] Stadtansicht: fünf Bauplätze sind erkennbar, nichts verdeckt sie
- [ ] Die Szene füllt das ganze Fenster; die Tafel steht am Laptop rechts, am Handy unten
- [ ] Der Turm steht in der Mitte des freien Teils, auch nach dem Drehen des Handys
- [ ] Gebäude wächst pro Entscheid um ein Stockwerk, die Kamera fährt mit
- [ ] Neigung und Wackeln sind sichtbar, wenn eine Anzeige tief ist
- [ ] Einsturz ist als Einsturz erkennbar und dauert nicht zu lang
- [ ] Fertiges Gebäude steht in der Stadt so, wie es abgeschlossen wurde, mit Dach
- [ ] Anzeigen sind über der 3D-Fläche gut lesbar, auch bei hellem Hintergrund
- [ ] Text ist ohne Zoomen lesbar, Knöpfe sind mit dem Daumen gut zu treffen
- [ ] Querformat am Handy ist benutzbar

## Ablauf

- [ ] Ein ganzes Level ohne Hänger durchspielen
- [ ] Mitten im Level die Seite neu laden: Es geht an derselben Stelle weiter
- [ ] Tab wechseln und zurückkommen: Das Spiel läuft normal weiter
- [ ] Menü → Fehlerbericht kopieren und in eine Notiz einfügen
- [ ] Menü → «Rechtliches und Datenschutz» öffnet die Seite in einem neuen Fenster; sie ist auf dem Handy gut lesbar und nennt keine Namen oder Adressen der Gruppe (S-11 bis S-13)
- [ ] Einfach-Modus `?renderer=none` einmal durchspielen

## Bedienung

- [ ] Nur mit Tastatur: Tab, Enter, Tasten 1 bis 3
- [ ] Systemeinstellung «Bewegung reduzieren» ein: kein Wackeln, kein Fallen
- [ ] Schrift im Browser auf 200 % vergrössern: nichts wird abgeschnitten

## Rundgang (Level 1)

- [ ] Die Liste «Orte» ist auf dem Handy mit dem Daumen gut zu treffen; die offene Karte ist ohne Suchen sichtbar
- [ ] Nach einer Beurteilung öffnet sich der nächste offene Ort; das fühlt sich wie ein Rundgang an, nicht wie ein Formular
- [ ] Die Beobachtungen verraten die Lösung nicht; die Auflösung ist verständlich
- [ ] Mit Tastatur: Tab zum ersten Ort, Enter öffnet, 1 und 2 beurteilen, Enter beendet erst, wenn alles beurteilt ist
- [ ] Aktive Spielzeit für Level 1 von Hand messen und in `docs/later/BRAINSTORMING.md` unter O-1 eintragen

## Ereignisse (Level 3 bis 5)

- [ ] Die Karte eines Ereignisses ist auf dem Handy ohne Suchen lesbar: Meldung, Prognose, Auswirkung, dann die vier Strategien
- [ ] «AI-Prognose» und «Einschätzung des Teams» sind auf einen Blick zu unterscheiden
- [ ] Kosten und Wirkung jeder Strategie sind vor der Wahl verständlich, auch für jemanden, der die Regeln nicht kennt
- [ ] Eine gesperrte Strategie wirkt gesperrt, und der Grund ist lesbar
- [ ] Die Auflösung kommt nach dem nächsten Stockwerk und ist als Folge der eigenen Wahl erkennbar
- [ ] Die fünf Aussagen («Gut entschieden» bis «Sicher, aber teuer») passen zu dem, was passiert ist
- [ ] Mit Tastatur: 1 bis 4 wählen die Strategie, die Taste einer gesperrten Strategie tut nichts
- [ ] Aktive Spielzeit für Level 3 bis 5 von Hand messen und in `docs/later/BRAINSTORMING.md` unter O-1 eintragen

## Leistung

- [ ] Auf einem Mittelklasse-Handy läuft die 3D-Ansicht flüssig
- [ ] Das Handy wird nach zehn Minuten nicht auffällig warm

## Ton, Licht und Bewegung

Siehe `docs/CHECKLIST-VISUAL.md`: Dort steht, was am Grafik-Update und am Ton auf echten Geräten zu prüfen ist.

## Projekt in fünf Phasen (Adresse ohne Zusatz)

Auf Handy und Laptop, mit Bild:

- [ ] Startseite: Fall und fünf Phasen sind verständlich, der Hinweis zum Turm ist sichtbar
- [ ] Der Turm wächst: ein Stockwerk nach der Spielart, eines pro Entscheid; zwischen den Phasen ist ein Gesims zu sehen (P-70, P-72)
- [ ] Am Handy sind Menü, Ton, Register und alle drei Anzeigen in der oberen Leiste sichtbar; das Textfeld lässt sich einklappen (P-73)
- [ ] Jede Spielart ist im Textfeld am Handy bedienbar, ohne dass etwas abgeschnitten ist
- [ ] Phase 5 spielt bei Nacht: Turm, Neigung und Warnschilder sind lesbar
- [ ] Eine Anzeige auf null bringen: Der Turm stürzt ein, beim neuen Anlauf steht er wieder bis zum letzten abgenommenen Abschnitt
- [ ] Schluss: Dach, Schlussansicht, Ton; die Bildrate bleibt am Handy brauchbar mit 15 Stockwerken
- [ ] Eine Phase ganz durchspielen: Briefing, Theorie, Spielart, Situationen, Abnahme
- [ ] Risikoregister aufklappen: Die Tabelle ist am Handy lesbar, nichts ist abgeschnitten
- [ ] Eine Abnahme absichtlich nicht bestehen: Die Phase beginnt neu, das Projekt bleibt
- [ ] Mitten in einer Phase neu laden: «Weiterspielen» führt an dieselbe Stelle
- [ ] Schluss: Der Lebenslauf der Risiken ist lesbar und taugt als Screenshot für die Dokumentation
- [ ] Menü → Fehlerbericht kopieren: Der Bericht enthält die Zeile `PROJEKT-REPLAY`
- [ ] `?klassik=1` öffnet das frühere Spiel mit fünf Leveln; die Links im Menü führen hin und zurück (P-01)
- [ ] Jede Phase: Der erste Zug gelingt ohne «Hilfe»; die Führung verschwindet danach (K-01)
- [ ] Phase 2: Achsen, Stufen und Kartennummern sind im Bild lesbar, auch am Handy; nach einer falsch gesetzten Karte neigt sich die Platte sichtbar, und mit der nächsten Karte rutscht die Kiste auf ihr richtiges Feld (P-164, K-05, K-07)
- [ ] Phase 2: Nach einer falsch gesetzten Karte sieht man, dass die Stabilität sinkt (Anzeige und Satz in der Karte); beim Einsturz ist klar, warum (P-164)
- [ ] Phase 2: Die zwei Tatsachen auf jeder Karte reichen, um die Einstufung abzulesen, ohne sie zu verraten (P-160; fachlich von der Gruppe zu prüfen)
- [ ] Phase 1: Am Anfang stehen nur die Tafeln des ersten Ortes im Bild; nach einem Entscheid wird die Tafel sichtbar grün oder rot, und mit «Weiter zu» kommen die Tafeln des nächsten Ortes dazu, ohne dass die alten springen (P-103, P-115, P-118)
- [ ] Phase 3: Das Etikett «Vorschlag der AI» ist an der Strategie gut lesbar und drängt die Kosten nicht aus dem Bild, auch am Handy (P-208, P-215)
- [ ] Phase 4: Etikett, Erklärzeilen unter den drei Knöpfen und «beobachtet seit Woche X» sind lesbar (K-08 bis K-10)
- [ ] Fokus oder Zeiger auf einem Knopf mit Kosten: Die Anzeigen zeigen die Änderung schraffiert und als Zahl (K-11)
- [ ] Der Hauptknopf bleibt am unteren Rand der Karte, auch wenn die Karte scrollt (K-14)
- [ ] `?renderer=none` zeigt das ganze Projekt als Text

