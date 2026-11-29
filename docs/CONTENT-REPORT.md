# Inhaltsbericht

Erzeugt mit `npm run content:report`. Nicht von Hand ändern.

Stand: 60 Situationen in 5 Leveln, davon 60 im Entwurf und 0 freigegeben.

| Level | Situationen | Entwurf | Freigegeben | Rundgang-Stellen | Ereignisse | Mit AI-Ausgabe | Gute Option ist die längste | Längenunterschied über 30 % | Optionen mit Budgetwirkung | Kosten der guten Optionen: Budget / Zeit / Stabilität |
|---|---|---|---|---|---|---|---|---|---|---|
| Level 1 | 12 | 12 | 0 | 12 (12 Entwurf) | – | 5 (42 %) | 11 (92 %) | 6 | 42 % | 50 % / 50 % / 0 % |
| Level 2 | 12 | 12 | 0 | – | – | 4 (33 %) | 10 (83 %) | 8 | 42 % | 50 % / 50 % / 0 % |
| Level 3 | 12 | 12 | 0 | – | 5 (5 Entwurf) | 4 (33 %) | 10 (83 %) | 10 | 47 % | 50 % / 50 % / 0 % |
| Level 4 | 12 | 12 | 0 | – | 5 (5 Entwurf) | 4 (33 %) | 9 (75 %) | 8 | 42 % | 50 % / 50 % / 0 % |
| Level 5 | 12 | 12 | 0 | – | 5 (5 Entwurf) | 3 (25 %) | 9 (75 %) | 8 | 42 % | 50 % / 50 % / 0 % |

## Was die Spalten bedeuten

- **Gute Option ist die längste:** Ist das in mehr als der Hälfte der Situationen so, besteht man das Level, indem man immer den längsten Text wählt.
- **Längenunterschied über 30 %:** Situationen, in denen der längste Optionstext mehr als 30 % länger ist als der kürzeste.
- **Optionen mit Budgetwirkung:** Liegt der Anteil unter 40 %, spielt das Budget im Level kaum eine Rolle.
- **Kosten der guten Optionen:** Entfallen mehr als 60 % auf eine Anzeige, bestraft das Level genau jene, die gut entscheiden.

## Von Claude erstellt, fachlich zu prüfen

Diese Inhalte hat nicht die Gruppe geschrieben. «CC» steht für die Beispielinhalte von Claude Code zu Rundgang und Ereignissen (Update 3), «CL» für die erste Fassung der Situationen. Alle brauchen eine fachliche Prüfung, bevor ihr Status auf `freigegeben` gesetzt wird.

**Level 1**

- Von Claude Code (CC), Rundgang: L1-R01, L1-R02, L1-R03, L1-R04, L1-R05, L1-R06, L1-R07, L1-R08, L1-R09, L1-R10, L1-R11, L1-R12
- Erste Fassung von Claude (CL), Situationen: L1-S01, L1-S02, L1-S03, L1-S04, L1-S05, L1-S06, L1-S07, L1-S08, L1-S09, L1-S10, L1-S11, L1-S12

**Level 2**

- Erste Fassung von Claude (CL), Situationen: L2-S01, L2-S02, L2-S03, L2-S04, L2-S05, L2-S06, L2-S07, L2-S08, L2-S09, L2-S10, L2-S11, L2-S12

**Level 3**

- Von Claude Code (CC), Ereignisse: L3-E01, L3-E02, L3-E03, L3-E04, L3-E05
- Erste Fassung von Claude (CL), Situationen: L3-S01, L3-S02, L3-S03, L3-S04, L3-S05, L3-S06, L3-S07, L3-S08, L3-S09, L3-S10, L3-S11, L3-S12

**Level 4**

- Von Claude Code (CC), Ereignisse: L4-E01, L4-E02, L4-E03, L4-E04, L4-E05
- Erste Fassung von Claude (CL), Situationen: L4-S01, L4-S02, L4-S03, L4-S04, L4-S05, L4-S06, L4-S07, L4-S08, L4-S09, L4-S10, L4-S11, L4-S12

**Level 5**

- Von Claude Code (CC), Ereignisse: L5-E01, L5-E02, L5-E03, L5-E04, L5-E05
- Erste Fassung von Claude (CL), Situationen: L5-S01, L5-S02, L5-S03, L5-S04, L5-S05, L5-S06, L5-S07, L5-S08, L5-S09, L5-S10, L5-S11, L5-S12

## Betroffene Situationen

Zeichenzahl der drei Optionstexte nebeneinander, für jede Situation, in der die gute Option die längste ist oder der längste Text mehr als 30 % länger ist als der kürzeste. Ziel für die Überarbeitung: die drei Zahlen einer Zeile etwa gleich gross, und die gute Option nicht regelmässig die grösste. Meist heisst das: riskante und vertretbare Optionen ausführlicher, gute knapper.

### Level 1

11 von 12 Situationen betroffen; in 11 ist die gute Option die längste.

| Situation | Titel | Gut | Vertretbar | Riskant | Gute ist die längste | Über 30 % Unterschied |
|---|---|---|---|---|---|---|
| L1-S01 | Die schnelle Risikoliste | 82 | 74 | 55 | ja | ja |
| L1-S03 | Vertrauliche Unterlagen | 79 | 78 | 71 | ja | nein |
| L1-S04 | Das fehlende Risiko | 77 | 48 | 75 | ja | ja |
| L1-S05 | Ein Wort ist kein Risiko | 79 | 75 | 70 | ja | nein |
| L1-S06 | Hundert Risiken | 77 | 76 | 72 | ja | nein |
| L1-S07 | Workshop oder nicht? | 80 | 64 | 60 | ja | ja |
| L1-S08 | Die AI in fremden Rollen | 83 | 75 | 81 | ja | nein |
| L1-S09 | Risiko oder Problem? | 84 | 51 | 81 | ja | ja |
| L1-S10 | Das Register vom letzten Projekt | 97 | 43 | 71 | ja | ja |
| L1-S11 | Immer dieselbe Art Risiko | 82 | 78 | 76 | ja | nein |
| L1-S12 | Das Register auf deinem Laptop | 88 | 55 | 64 | ja | ja |

### Level 2

11 von 12 Situationen betroffen; in 10 ist die gute Option die längste.

| Situation | Titel | Gut | Vertretbar | Riskant | Gute ist die längste | Über 30 % Unterschied |
|---|---|---|---|---|---|---|
| L2-S01 | Die Zahl mit Komma | 78 | 75 | 68 | ja | nein |
| L2-S02 | Alles ist hoch | 87 | 73 | 66 | ja | ja |
| L2-S03 | Wahrscheinlich oder schlimm? | 97 | 70 | 71 | ja | ja |
| L2-S04 | Der laute Experte | 76 | 69 | 67 | ja | nein |
| L2-S05 | Selten, aber verheerend | 80 | 66 | 87 | nein | ja |
| L2-S06 | Prognose auf Knopfdruck | 87 | 47 | 46 | ja | ja |
| L2-S08 | Was heisst «mittel»? | 75 | 58 | 63 | ja | nein |
| L2-S09 | Zu viele rote Felder | 91 | 63 | 68 | ja | ja |
| L2-S10 | Zweimal gefragt, zwei Antworten | 89 | 47 | 75 | ja | ja |
| L2-S11 | Auswirkung worauf? | 90 | 37 | 71 | ja | ja |
| L2-S12 | Bauchgefühl gegen Matrix | 89 | 65 | 76 | ja | ja |

### Level 3

11 von 12 Situationen betroffen; in 10 ist die gute Option die längste.

| Situation | Titel | Gut | Vertretbar | Riskant | Gute ist die längste | Über 30 % Unterschied |
|---|---|---|---|---|---|---|
| L3-S01 | Zwanzig Massnahmen | 92 | 63 | 77 | ja | ja |
| L3-S02 | Die teure Absicherung | 69 | 48 | 57 | ja | ja |
| L3-S03 | Wem gehört das Risiko? | 78 | 41 | 56 | ja | ja |
| L3-S04 | Versichern oder selber tragen? | 87 | 50 | 63 | ja | ja |
| L3-S05 | Akzeptieren ist auch ein Entscheid | 91 | 72 | 65 | ja | ja |
| L3-S06 | Die Nebenwirkung | 87 | 58 | 72 | ja | ja |
| L3-S08 | Der Plan der AI | 83 | 69 | 69 | ja | nein |
| L3-S09 | Vermeiden statt vermindern | 37 | 74 | 85 | nein | ja |
| L3-S10 | Die Massnahme wirkt nicht | 95 | 51 | 60 | ja | ja |
| L3-S11 | Die Kostenschätzung der AI | 86 | 52 | 59 | ja | ja |
| L3-S12 | Die Reserve soll weg | 83 | 42 | 72 | ja | ja |

### Level 4

10 von 12 Situationen betroffen; in 9 ist die gute Option die längste.

| Situation | Titel | Gut | Vertretbar | Riskant | Gute ist die längste | Über 30 % Unterschied |
|---|---|---|---|---|---|---|
| L4-S01 | Alles im grünen Bereich | 71 | 79 | 49 | nein | ja |
| L4-S03 | Das Register von damals | 83 | 82 | 63 | ja | ja |
| L4-S05 | Ein neues Risiko taucht auf | 89 | 75 | 82 | ja | nein |
| L4-S06 | Die Schwelle ist überschritten | 77 | 69 | 62 | ja | nein |
| L4-S07 | Erledigte Risiken | 81 | 52 | 64 | ja | ja |
| L4-S08 | Der automatische Bericht | 80 | 45 | 65 | ja | ja |
| L4-S09 | Die Ampel bleibt gelb | 90 | 60 | 55 | ja | ja |
| L4-S10 | Massnahme erledigt, Risiko weg? | 78 | 58 | 53 | ja | ja |
| L4-S11 | Ein Trend aus drei Punkten | 100 | 69 | 72 | ja | ja |
| L4-S12 | Niemand meldet etwas | 96 | 70 | 67 | ja | ja |

### Level 5

10 von 12 Situationen betroffen; in 9 ist die gute Option die längste.

| Situation | Titel | Gut | Vertretbar | Riskant | Gute ist die längste | Über 30 % Unterschied |
|---|---|---|---|---|---|---|
| L5-S01 | Die Studie, die niemand findet | 73 | 51 | 71 | ja | ja |
| L5-S02 | Kundendaten im Prompt | 76 | 67 | 65 | ja | nein |
| L5-S03 | Wer hat das entschieden? | 99 | 59 | 58 | ja | ja |
| L5-S06 | Einseitige Daten | 81 | 50 | 61 | ja | ja |
| L5-S07 | Wie ist der Bericht entstanden? | 81 | 49 | 57 | ja | ja |
| L5-S08 | Das praktische Gratis-Tool | 91 | 57 | 64 | ja | ja |
| L5-S09 | Die Rechnung der AI | 54 | 74 | 48 | nein | ja |
| L5-S10 | Der Assistent soll entscheiden | 86 | 74 | 67 | ja | nein |
| L5-S11 | Das Protokoll mit heiklen Angaben | 80 | 42 | 74 | ja | ja |
| L5-S12 | Alle nicken | 80 | 55 | 78 | ja | ja |

## Projekt «Kundenportal Talberg» (ein Projekt, fünf Phasen)

| Teil | Anzahl | Entwurf | Freigegeben | Von Claude (Autor CC) |
|---|---|---|---|---|
| Echte Risiken | 14 | 14 | 0 | 14 |
| Scheinrisiken | 5 | 5 | 0 | 5 |
| Phase 1: Situationen | 3 | 3 | 0 | 3 |
| Phase 2: Situationen | 3 | 3 | 0 | 3 |
| Phase 3: Situationen | 3 | 3 | 0 | 3 |
| Phase 4: Situationen | 3 | 3 | 0 | 3 |
| Phase 5: Situationen | 3 | 3 | 0 | 3 |

Orte: Projektbüro, Kundendienst, IT-Betrieb, Softwarelieferant, Geschäftsleitung.

AI-Schätzungen der echten Risiken: 7 treffen die wahre Einstufung, 7 weichen ab.

Empfohlene Strategien: vermeiden 2, vermindern 8, uebertragen 2, akzeptieren 2.

Theorie-Karten pro Phase: 2, 2, 2, 2, 2. Situationen pro Durchgang: 2, 2, 2, 2, 2.
