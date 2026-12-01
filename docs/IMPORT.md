# IMPORT.md – Fälle für Risk Tower ins richtige Format bringen

Diese Datei ist für zwei Leser geschrieben: für dich als Autorin oder Autor und für das LLM, dem du sie gibst.

## So gehst du vor

1. Schreibe deine Fälle in normalem Text. Was ein Fall braucht, steht unter «Was ein guter Fall enthält».
2. Kopiere **diese ganze Datei** und darunter deine Fälle in ein LLM deiner Wahl.
3. Das LLM gibt dir JSON zurück. Lies es durch: Stimmt der Inhalt noch mit dem überein, was du gemeint hast?
4. Füge die Situationen in die passende Datei `content/levels/level-N.json` ein, in die Liste `situationen`.
5. Führe `npm run validate:content` aus. Fehler stehen mit Datei, Feld und Grund da.
6. Erstelle einen Pull Request. Eine zweite Person aus der Gruppe prüft den Fall fachlich und setzt `status` auf `freigegeben`.

**Vor dem Kopieren in ein LLM und vor dem Einchecken:** Das Repository ist öffentlich. Schreibe keine echten Namen von Firmen, Kunden oder Personen und nichts Vertrauliches aus deinem Betrieb in einen Fall. Ändere Branche, Zahlen und Namen so, dass niemand den echten Fall erkennt.

## Was ein guter Fall enthält

- **Eine konkrete Situation** aus einem Projekt, in der AI im Risikomanagement eine Rolle spielt, passend zum Thema des Levels.
- **Drei Optionen**, die alle vernünftig klingen. Keine Option ist offensichtlich dumm.
- **Jede Option kostet etwas.** Riskante Optionen wirken im Moment oft billig und schnell, kosten aber Stabilität. Gute Optionen kosten meist etwas Zeit oder Budget und bringen Stabilität.
- **Eine Erklärung pro Option:** Warum ist das gut, vertretbar oder riskant? Das ist der Teil, aus dem man lernt.
- **Optional eine AI-Ausgabe:** der Prompt und die Antwort, über die entschieden wird.

Die fünf Level:

| Level | Thema | `prozessschritt` |
|---|---|---|
| 1 | Risiken mit AI identifizieren | `identifizieren` |
| 2 | Risiken bewerten und priorisieren | `bewerten` |
| 3 | Massnahmen planen | `massnahmen` |
| 4 | Risiken überwachen | `ueberwachen` |
| 5 | Grenzen der AI: Halluzinationen, Datenschutz, Verantwortung | `grenzen` |

Die drei Anzeigen:

| Anzeige | Bedeutung |
|---|---|
| `budget` | Geld, das dem Projekt bleibt |
| `zeit` | Zeitpuffer bis zum Termin |
| `stabilitaet` | Wie gut das Projekt gegen Risiken abgesichert ist. Unbehandelte, übersehene oder falsch eingeschätzte Risiken senken sie |

---

## Anweisungen an das LLM

Du wandelst Fallbeschreibungen für das Lernspiel «Risk Tower» in JSON um. Halte dich genau an die folgenden Regeln.

### Ausgabe

- Gib **nur JSON** in einem einzigen Codeblock aus, ohne Text davor oder danach.
- Bekommst du einzelne Fälle, gib ein JSON-Array von Situationen aus (Format «Situation»). Bekommst du ausdrücklich den Auftrag für ein ganzes Level, gib ein Level-Objekt aus (Format «Level-Datei»).
- Verwende exakt die Feldnamen unten. Erfinde keine zusätzlichen Felder und lasse keine Pflichtfelder weg.
- Setze `status` immer auf `"entwurf"`.

### Inhalt

- **Erfinde keine Fachinhalte.** Formuliere um, kürze, strukturiere, aber ändere die Aussage nicht.
- Fehlt etwas, das du nicht aus dem Text ableiten kannst (z. B. die dritte Option, eine Erklärung oder das Level), gib statt JSON eine kurze Liste mit Rückfragen aus.
- Deutsch in Schweizer Schreibweise: **kein ß**, immer «ss». Du-Form. Währung CHF.
- Keine echten Namen von Firmen, Produkten des Arbeitgebers oder Personen. Findest du welche im Text, ersetze sie durch neutrale Bezeichnungen («ein Spital», «der Lieferant»).
- Nur reiner Text. Kein HTML, kein Markdown, keine Emojis, keine Zeilenumbrüche innerhalb eines Feldes.

### Wirkungen

Jede Option hat für jede der drei Anzeigen eine Wirkung. Erlaubte Werte:

`"-gross"`, `"-mittel"`, `"-klein"`, `"0"`, `"+klein"`, `"+mittel"`, `"+gross"`

Gib nie Zahlen an. Die App rechnet die Stufen selbst um.

Leite die Wirkungen aus dem Text ab:

- Kostet Geld: `budget` negativ. Spart Geld: `budget` positiv.
- Braucht Zeit oder verzögert: `zeit` negativ. Spart Zeit: `zeit` positiv.
- Senkt oder kontrolliert Risiken: `stabilitaet` positiv. Lässt Risiken unbehandelt, übernimmt AI-Ergebnisse ungeprüft oder schafft neue Risiken: `stabilitaet` negativ.
- Im Zweifel die kleinere Stufe wählen. `gross` nur für klar einschneidende Folgen.
- `budget` steht für Geld und für Arbeitsstunden anderer (Workshop, Beratung, Team). `zeit` steht für den Terminplan: Du machst etwas allein oder nacheinander, oder es wird gewartet.
- Eine gute Option kostet **entweder** `-klein` Budget **oder** `-klein` Zeit, nicht beides und nicht mehr. Sonst steht am Schluss auch bei lauter guten Entscheiden ein schiefes Gebäude.
- Eine riskante Option wirkt fast immer `-gross` auf `stabilitaet`, höchstens in einem Drittel der Fälle `-mittel`.
- Eine vertretbare Option kostet spürbar Zeit oder Budget (oft `-mittel`), aber nie so viel, dass acht davon ein Gebäude zum Einsturz bringen.

### Regeln, die geprüft werden

1. Genau **drei** Optionen mit den IDs `"A"`, `"B"`, `"C"`.
2. **Jede** Option hat mindestens eine negative Wirkung.
3. Pro Situation mindestens eine Option mit `einstufung: "gut"` und mindestens eine mit `"riskant"`.
4. Die Wirkungen einer guten Option sind in der Summe besser als die jeder riskanten Option derselben Situation.
5. Die Position sagt nichts über die Qualität: Verteile die gute Option zufällig auf A, B oder C. Die App mischt zusätzlich.
6. `lernziel` muss eine ID aus den `lernziele` des Levels sein. Kennst du sie nicht, frag nach.
7. IDs sind eindeutig und folgen dem Muster unten.
8. Pro Level haben mindestens 40 % aller Optionen eine Budgetwirkung ungleich `"0"`.
9. Pro Level entfallen höchstens 60 % der Kosten der guten Optionen auf dieselbe Anzeige. Verteile sie also etwa hälftig auf Budget und Zeit.
10. `npm run simulate:balance` muss bestehen: lauter gute Entscheide enden in jeder Anzeige bei mindestens 40, lauter vertretbare führen nie zum Einsturz, lauter riskante spätestens beim fünften Entscheid.
11. Maximale Längen (Zeichen inklusive Leerzeichen):

| Feld | Maximum |
|---|---|
| `titel` (Situation, Karte) | 60 |
| `situation` | 450 |
| `aiAusgabe.prompt` | 200 |
| `aiAusgabe.antwort` | 600 |
| Option `text` | 100 |
| Option `erklaerung` | 400 |
| Karte `text` | 600 |
| Lernziel `text` | 160 |

Ist ein Text zu lang, kürze ihn, ohne die Aussage zu ändern.

Zusätzlich gibt die Prüfung Hinweise aus, ohne abzulehnen: wenn die gute Option der längste der drei Texte ist und wenn der längste Optionstext mehr als 30 % länger ist als der kürzeste. Schreibe die drei Optionen deshalb etwa gleich lang, sonst erkennt man die richtige Antwort an der Länge.

### Format «Situation»

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `L<Level>-S<zweistellige Nummer>`, z. B. `L1-S03` |
| `lernziel` | ja | ID eines Lernziels des Levels, z. B. `L1-Z1` |
| `titel` | ja | Kurzer Titel |
| `situation` | ja | Die Ausgangslage, endet mit der Frage, was du tust |
| `aiAusgabe` | nein | Objekt mit `prompt` und `antwort`; nur wenn über eine konkrete AI-Antwort entschieden wird |
| `optionen` | ja | Genau drei Optionen |
| `quelle` | nein | Woher der Fachinhalt stammt (Buch, Kapitel, Skript) |
| `autor` | ja | Kürzel der Autorin oder des Autors, kein voller Name |
| `status` | ja | `"entwurf"` oder `"freigegeben"` |

Option:

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `"A"`, `"B"` oder `"C"` |
| `text` | ja | Was du tust, als Handlung formuliert |
| `wirkung` | ja | Objekt mit `budget`, `zeit`, `stabilitaet` |
| `einstufung` | ja | `"gut"`, `"vertretbar"` oder `"riskant"` |
| `erklaerung` | ja | Warum diese Wahl so eingestuft ist und was daraus folgt |

### Format «Level-Datei»

| Feld | Pflicht | Inhalt |
|---|---|---|
| `schemaVersion` | ja | `3` |
| `id` | ja | `level-1` bis `level-5` |
| `nummer` | ja | 1 bis 5 |
| `titel` | ja | Titel des Levels |
| `prozessschritt` | ja | Wert aus der Tabelle der fünf Level |
| `projekt` | ja | Rahmenfall: `titel`, `beschreibung` (max. 400 Zeichen), `gebaeude` |
| `lernziele` | ja | 2 bis 4 Einträge mit `id` (`L<Level>-Z<Nummer>`) und `text` |
| `theorie` | ja | 3 bis 7 Schritte vom Typ `karte` oder `video` |
| `situationenProDurchgang` | ja | Standard `8` |
| `situationen` | ja | Mindestens `situationenProDurchgang + 2` Einträge |

Erlaubte Werte für `projekt.gebaeude`: `"wohnhaus"`, `"buero"`, `"schule"`, `"spital"`, `"turm"`.

Theorie-Schritt `karte`: `typ`, `id` (`L<Level>-T<Nummer>`), `titel`, `text`, optional `grafik`. Erlaubte Werte für `grafik`: `"risikomatrix"`, `"prozess"`, `"strategien"`, `"register"`.

Theorie-Schritt `video`: `typ`, `id`, `titel`, `url` (nur https), `dauerSekunden`, `transkript` (Kurzfassung des Inhalts als Text, max. 600 Zeichen).

### Beispiel

Gekürzt auf eine Karte und eine Situation. Eine echte Level-Datei braucht mindestens zehn Situationen.

```json
{
  "schemaVersion": 3,
  "id": "level-1",
  "nummer": 1,
  "titel": "Risiken mit AI identifizieren",
  "prozessschritt": "identifizieren",
  "projekt": {
    "titel": "Einführung eines neuen ERP-Systems",
    "beschreibung": "Ein Handelsbetrieb mit 120 Mitarbeitenden löst sein altes ERP ab. Du leitest das Projekt und stehst am Anfang der Planung.",
    "gebaeude": "buero"
  },
  "lernziele": [
    {
      "id": "L1-Z1",
      "text": "Du kannst AI-Vorschläge für Risiken als Ausgangspunkt nutzen und weisst, warum sie geprüft und ergänzt werden müssen."
    },
    {
      "id": "L1-Z2",
      "text": "Du kannst einen Prompt so formulieren, dass die AI projektspezifische statt allgemeine Risiken liefert."
    }
  ],
  "theorie": [
    {
      "typ": "karte",
      "id": "L1-T1",
      "titel": "Was ist ein Risiko?",
      "text": "Ein Risiko ist ein unsicheres Ereignis, das die Ziele deines Projekts beeinflusst, wenn es eintritt. Bevor du Risiken bewerten oder behandeln kannst, musst du sie kennen. Darum beginnt Risikomanagement mit dem Identifizieren und dem Festhalten im Risikoregister.",
      "grafik": "prozess"
    }
  ],
  "situationenProDurchgang": 8,
  "situationen": [
    {
      "id": "L1-S01",
      "lernziel": "L1-Z1",
      "titel": "Die schnelle Risikoliste",
      "situation": "Morgen ist der Kick-off. Du hast noch kein Risikoregister und bittest ein AI-Tool um Hilfe. In wenigen Sekunden liefert es eine Liste mit 15 Risiken. Sie klingt professionell, könnte aber zu fast jedem IT-Projekt passen. Was tust du?",
      "aiAusgabe": {
        "prompt": "Nenne mir die wichtigsten Risiken für ein ERP-Einführungsprojekt.",
        "antwort": "1. Unklare Anforderungen 2. Widerstand der Mitarbeitenden 3. Budgetüberschreitung 4. Probleme bei der Datenmigration 5. Abhängigkeit vom Lieferanten ... (15 Punkte)"
      },
      "optionen": [
        {
          "id": "A",
          "text": "Du übernimmst die Liste unverändert ins Risikoregister.",
          "wirkung": { "budget": "0", "zeit": "+klein", "stabilitaet": "-gross" },
          "einstufung": "riskant",
          "erklaerung": "Du sparst Zeit, aber die Liste kennt dein Projekt nicht. Spezifische Risiken wie eure Altdaten oder die Hochsaison im Lager fehlen, und niemand im Team steht hinter dem Register."
        },
        {
          "id": "B",
          "text": "Du nutzt die Liste als Start und prüfst sie in einem kurzen Workshop mit dem Team.",
          "wirkung": { "budget": "-klein", "zeit": "-klein", "stabilitaet": "+mittel" },
          "einstufung": "gut",
          "erklaerung": "Die AI liefert die Breite, das Team das Wissen über euer Projekt. Ihr streicht Unpassendes, ergänzt Spezifisches, und das Register wird von den Beteiligten getragen."
        },
        {
          "id": "C",
          "text": "Du verwirfst die Liste und sammelst die Risiken wie immer allein von Hand.",
          "wirkung": { "budget": "-klein", "zeit": "-mittel", "stabilitaet": "+klein" },
          "einstufung": "vertretbar",
          "erklaerung": "Dein Register passt zum Projekt, kostet aber viel Zeit, und allein übersiehst du leichter etwas. Die AI hätte dir als Checkliste gegen blinde Flecken geholfen."
        }
      ],
      "quelle": "Eigenes Beispiel der Gruppe",
      "autor": "FM",
      "status": "entwurf"
    }
  ]
}
```

## Rundgang und Ereignisse (ab Schema 2)

Zwei weitere Arten von Inhalt. Ein Level hat sie genau dann, wenn seine Datei den Block `rundgang` oder `ereignisse` enthält. Für beide gelten dieselben Grundregeln wie für Situationen: nur JSON ausgeben, keine Fachinhalte erfinden, Schweizer Schreibweise ohne ß, Du-Form, CHF, keine echten Namen, nur reiner Text, `status` immer `"entwurf"`. Schreibe keine Zahlen, Gesetze oder Studien hinein, die im Rohtext nicht stehen.

### Format «Rundgang»

Vor der ersten Situation geht die Spielerin oder der Spieler über die Baustelle. Eine AI-Drohne hat Stellen markiert. Manche Markierungen sind Fehlalarme, und manche echten Risiken hat die Drohne übersehen, weil nur der Betrieb sie kennt. Zu jeder Stelle wird entschieden: «Ins Risikoregister» oder «Kein Risiko».

| Feld | Pflicht | Inhalt |
|---|---|---|
| `einleitung` | ja | Kurzer Text vor dem Rundgang, max. 300 Zeichen |
| `stellenProDurchgang` | ja | Immer `8` |
| `stellen` | ja | Der Pool, mindestens 12 Stellen (siehe Regeln) |

Stelle:

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `L<Level>-R<zweistellige Nummer>`, z. B. `L1-R03` |
| `ort` | ja | Einer von: `lager`, `kran`, `container`, `geruest`, `zufahrt`, `baubuero`, `team`, `material`, `nachbarn`, `technik` |
| `beobachtung` | ja | Was man an dieser Stelle sieht oder erfährt, max. 200 Zeichen. Sie verrät nicht, ob es ein Risiko ist |
| `istRisiko` | ja | `true` oder `false` |
| `drohne` | ja | `"markiert"` oder `"nicht_markiert"` |
| `erklaerung` | ja | Warum es ein Risiko ist oder nicht, und warum die Drohne richtig oder falsch lag, max. 300 Zeichen |
| `lernziel` | ja | ID eines Lernziels des Levels |
| `autor` | ja | Kürzel |
| `status` | ja | `"entwurf"` oder `"freigegeben"` |

Aus `istRisiko` und `drohne` ergeben sich vier Typen. Pro Durchgang werden gezogen:

| Typ | `istRisiko` | `drohne` | Gezogen | Mindestens im Pool |
|---|---|---|---|---|
| Echtes Risiko, von der AI gefunden | `true` | `markiert` | 3 | 4 |
| Fehlalarm der AI | `false` | `markiert` | 2 | 3 |
| Echtes Risiko, von der AI übersehen | `true` | `nicht_markiert` | 2 | 3 |
| Kein Risiko, nicht markiert | `false` | `nicht_markiert` | 1 | 2 |

Regeln, die geprüft werden:

1. `stellenProDurchgang` ist 8.
2. Von jedem Typ gibt es mindestens eine Stelle mehr, als gezogen wird.
3. Pro Durchgang kommt jeder `ort` höchstens einmal vor. Verteile die Stellen deshalb auf möglichst viele verschiedene Orte; liegen zu viele am selben Ort, lässt sich kein Durchgang ziehen.
4. IDs sind eindeutig und folgen dem Muster; `lernziel` ist ein Lernziel des Levels; die Maximallängen sind eingehalten.

Ein guter Fehlalarm ist ein Risiko, das allgemein plausibel klingt, hier aber nicht zutrifft. Ein gutes übersehenes Risiko ist etwas, das nur der Betrieb wissen kann (Kalender, Personen, Altlasten).

```json
{
  "rundgang": {
    "einleitung": "Bevor du planst, gehst du durch den Betrieb. Die AI-Drohne hat schon Stellen markiert. Prüfe sie und halte die Augen offen für das, was sie nicht wissen kann.",
    "stellenProDurchgang": 8,
    "stellen": [
      {
        "id": "L1-R01",
        "ort": "lager",
        "beobachtung": "Im Lager läuft im November die Hochsaison. Genau dann ist der Start des neuen Systems geplant.",
        "istRisiko": true,
        "drohne": "nicht_markiert",
        "erklaerung": "Das weiss nur der Betrieb. Die AI kennt euren Kalender nicht, darum fehlt dieses Risiko in ihrer Liste.",
        "lernziel": "L1-Z1",
        "autor": "FM",
        "status": "entwurf"
      }
    ]
  }
}
```

### Format «Ereignisse»

Zwischen den Stockwerken kündigt sich ein Risiko an, mit Wahrscheinlichkeit und Auswirkung. Gewählt wird eine der vier Strategien. Anders als bei den Situationen sind Kosten und Wirkung **vor** der Wahl sichtbar: Die Aufgabe ist das Abwägen, nicht das Erraten.

| Feld | Pflicht | Inhalt |
|---|---|---|
| `ereignisseProDurchgang` | ja | Standard `3`, höchstens 3 |
| `pool` | ja | Mindestens `ereignisseProDurchgang + 2` Ereignisse |

Ereignis:

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `L<Level>-E<zweistellige Nummer>`, z. B. `L3-E02` |
| `titel` | ja | max. 60 Zeichen |
| `meldung` | ja | Was droht, max. 300 Zeichen |
| `darstellung` | ja | Einer von: `sturm`, `lieferverzug`, `ausfall`, `defekt`, `behoerde`, `generisch` |
| `wahrscheinlichkeit` | ja | Die **tatsächliche** Wahrscheinlichkeit: `tief` (20 %), `mittel` (40 %) oder `hoch` (60 %) |
| `aiPrognose` | nein | Wenn die Wahrscheinlichkeit von einer AI stammt, siehe unten |
| `auswirkung` | ja | Was passiert, wenn das Ereignis eintritt: `budget`, `zeit`, `stabilitaet`, nur negative Stufen oder `"0"` |
| `strategien` | ja | Objekt mit genau `vermeiden`, `vermindern`, `uebertragen`, `akzeptieren` |
| `lernziel`, `autor`, `status` | ja | wie bei Situationen |

Strategie, wenn verfügbar: `verfuegbar: true`, `text` (max. 100), `kosten` (Stufen wie bei `wirkung`, nie positiv), `empfohlen` (`true` oder `false`), `erklaerung` (max. 300).

Strategie, wenn nicht verfügbar: `verfuegbar: false`, `text` (max. 100), `grund` (max. 120). `kosten`, `empfohlen` und `erklaerung` entfallen.

`aiPrognose`: `angezeigt` (was die AI behauptet), `verlaesslich` (`true` oder `false`), `begruendung` (auf welcher Datenbasis die AI steht, max. 200), `aufloesung` (was die Prüfung im Team ergibt, max. 250). Bei einer unzuverlässigen Prognose enthält die `begruendung` einen erkennbaren Hinweis, etwa eine dünne oder unpassende Datenbasis.

Was jede Strategie bewirkt, wenn das Ereignis eintritt, ist fest und steht nicht im Inhalt:

| Strategie | Wirkung |
|---|---|
| `vermeiden` | Keine Auswirkung |
| `vermindern` | Jede Auswirkung eine Stufe kleiner (gross wird mittel, mittel wird klein, klein entfällt) |
| `uebertragen` | Auswirkung auf das Budget entfällt; auf Zeit und Stabilität bleibt sie voll |
| `akzeptieren` | Volle Auswirkung |

Regeln, die geprüft werden:

1. Der Pool enthält mindestens `ereignisseProDurchgang + 2` Ereignisse.
2. `auswirkung` enthält nur negative Stufen oder `"0"`, mindestens eine ist negativ.
3. `akzeptieren` ist immer verfügbar und kostenlos. Mindestens zwei weitere Strategien sind verfügbar.
4. Kosten sind nie positiv. `vermeiden`, `vermindern` und `uebertragen` kosten mindestens etwas.
5. `uebertragen` ist nur verfügbar, wenn die Auswirkung auf das Budget negativ ist.
6. Mindestens eine und höchstens zwei Strategien sind empfohlen. Die Empfehlung bezieht sich auf die tatsächliche Wahrscheinlichkeit.
7. `aiPrognose.verlaesslich: true` verlangt `angezeigt` gleich `wahrscheinlichkeit`; `false` verlangt ungleich.
8. Pro Pool hat mindestens ein Drittel der Ereignisse eine `aiPrognose`, davon mindestens eine verlässliche und eine unzuverlässige.
9. Über den Pool verteilt ist jede der vier Strategien mindestens einmal empfohlen.
10. IDs sind eindeutig und folgen dem Muster; `lernziel` ist ein Lernziel des Levels; die Maximallängen sind eingehalten.

```json
{
  "ereignisse": {
    "ereignisseProDurchgang": 3,
    "pool": [
      {
        "id": "L3-E01",
        "titel": "Gewitter bei offenem Dach",
        "meldung": "In zwei Wochen ist das Dach von Haus B für fünf Tage offen. Zieht in dieser Zeit ein Gewitter durch, dringt Wasser in die oberen Wohnungen.",
        "darstellung": "sturm",
        "wahrscheinlichkeit": "hoch",
        "aiPrognose": {
          "angezeigt": "tief",
          "verlaesslich": false,
          "begruendung": "Die AI stützt sich auf Wetterdaten des ganzen Kantons über das ganze Jahr.",
          "aufloesung": "Der Polier weiss: Am Hang gewittert es im Juli fast jede Woche. Die Jahreswerte des Kantons sagen dazu wenig."
        },
        "auswirkung": { "budget": "-mittel", "zeit": "-klein", "stabilitaet": "-mittel" },
        "strategien": {
          "vermeiden": {
            "verfuegbar": true,
            "text": "Die Dacharbeiten in den September verschieben.",
            "kosten": { "budget": "0", "zeit": "-gross", "stabilitaet": "0" },
            "empfohlen": false,
            "erklaerung": "Das Risiko ist weg, aber der Preis ist hoch: Der ganze Terminplan verschiebt sich, und die Mieter warten länger."
          },
          "vermindern": {
            "verfuegbar": true,
            "text": "Ein Notdach bereitstellen und die Wetterlage täglich prüfen.",
            "kosten": { "budget": "-klein", "zeit": "0", "stabilitaet": "0" },
            "empfohlen": true,
            "erklaerung": "Für wenig Geld sinkt der Schaden deutlich. Bei hoher Wahrscheinlichkeit und spürbarer Auswirkung lohnt sich das."
          },
          "uebertragen": {
            "verfuegbar": true,
            "text": "Eine Bauwesenversicherung für Wasserschäden abschliessen.",
            "kosten": { "budget": "-klein", "zeit": "0", "stabilitaet": "0" },
            "empfohlen": false,
            "erklaerung": "Die Versicherung zahlt den Schaden, aber die Wohnungen sind trotzdem nass und die Arbeiten stehen. Übertragen deckt Geld, nicht Zeit."
          },
          "akzeptieren": {
            "verfuegbar": true,
            "text": "Nichts tun und das Risiko tragen.",
            "kosten": { "budget": "0", "zeit": "0", "stabilitaet": "0" },
            "empfohlen": false,
            "erklaerung": "Akzeptieren passt bei kleinen oder unwahrscheinlichen Risiken. Dieses ist beides nicht."
          }
        },
        "lernziel": "L3-Z1",
        "autor": "FM",
        "status": "entwurf"
      }
    ]
  }
}
```

Prüfe vor der Ausgabe eines Rundgangs oder von Ereignissen zusätzlich: Stimmen die vier Typen und ihre Anzahl? Ist jede Strategie vorhanden, `akzeptieren` kostenlos, sind ein bis zwei Strategien empfohlen? Passt `verlaesslich` zu `angezeigt` und `wahrscheinlichkeit`?

### Prüfe vor der Ausgabe

- Drei Optionen, jede mit mindestens einer negativen Wirkung?
- Mindestens eine gute und eine riskante Option?
- Gute Option kostet nur `-klein`, entweder Budget oder Zeit?
- Die drei Optionstexte etwa gleich lang?
- Alle Wirkungen als Stufe, keine Zahlen?
- Kein ß, keine echten Namen, kein HTML oder Markdown in den Feldern?
- Alle Texte innerhalb der Maximallängen?
- Gültiges JSON ohne Kommentare und ohne Komma nach dem letzten Element?

## Ein Projekt, fünf Phasen (ab Schema 3)

Das Projekt in fünf Phasen (Requirements, Kapitel 14) hat eigene Dateien in `content/projekt/`:

| Datei | Inhalt |
|---|---|
| `projekt.json` | Der Fall, seine Orte und der Vorrat an Risiken |
| `phase-1.json` bis `phase-5.json` | Pro Phase: Lernziele, Theorie, Situationen und der Block `spiel` für die Spielart |

Alle sechs Dateien gehören zusammen. `npm run validate:content` prüft sie als Ganzes; fehlt eine oder ist eine ungültig, gilt das Projekt als ungültig. Es gelten dieselben Grundregeln wie für Situationen: nur JSON, keine Fachinhalte erfinden, Schweizer Schreibweise ohne ß, Du-Form, CHF, keine echten Namen, nur reiner Text, `status` zuerst immer `"entwurf"`.

Weil alle Phasen vom selben Fall und denselben Risiken handeln, ist eine Person der Gruppe für den Fall als Ganzes verantwortlich. Ändert sich ein Risiko, prüfe, ob Hinweise, Meldungen oder Situationen in den Phasen-Dateien noch dazu passen.

### Format «Projekt-Datei»

| Feld | Pflicht | Inhalt |
|---|---|---|
| `schemaVersion` | ja | `3` |
| `id` | ja | `projekt-<Nummer>`, z. B. `projekt-1` |
| `titel` | ja | Name des Falls, max. 80 Zeichen |
| `beschreibung` | ja | Der Fall in wenigen Sätzen, max. 400 Zeichen |
| `gebaeude` | ja | Das Gebäude, das im Bild für das Projekt steht: `"wohnhaus"`, `"buero"`, `"schule"`, `"spital"` oder `"turm"` |
| `orte` | ja | 3 bis 6 Orte mit `id`, `name` (max. 40) und `beschreibung` (max. 200) |
| `risiken` | ja | Echte Risiken und Scheinrisiken, siehe unten |

**Echtes Risiko** (`"art": "echt"`):

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `R-<zweistellige Nummer>`, z. B. `R-07` |
| `titel` | ja | Kurzer Name, max. 60 Zeichen |
| `ort` | ja | `id` eines Orts dieses Projekts: wo man in Phase 1 davon erfährt |
| `ursache`, `ereignis`, `folge` | ja | Die saubere Formulierung in drei Teilen, je ein Satz, je max. 160 Zeichen. Ursache: was heute schon so ist. Ereignis: was unsicher ist und eintreten kann. Folge: was das für das Projekt bedeutet |
| `wahrscheinlichkeit`, `auswirkung` | ja | Die wahre Einstufung: `"tief"`, `"mittel"` oder `"hoch"` |
| `aiSchaetzung` | ja | Was die AI dazu sagt: `wahrscheinlichkeit`, `auswirkung` und `begruendung` (max. 200 Zeichen). Darf von der wahren Einstufung abweichen |
| `schaden` | ja | Was das Risiko mit den Anzeigen macht, wenn es eintritt und nichts vorgekehrt wurde: `budget`, `zeit`, `stabilitaet` mit den Werten aus «Wirkungen» |
| `empfohleneStrategie` | ja | `"vermeiden"`, `"vermindern"`, `"uebertragen"` oder `"akzeptieren"` |
| `quelle` | nein | Woher das Risiko stammt, max. 200 Zeichen |
| `autor`, `status` | ja | Wie bei Situationen |

**Scheinrisiko** (`"art": "schein"`): etwas, das wie ein Risiko klingt und keines ist. Zum Beispiel ein Problem, das schon besteht, etwas, das sicher eintritt, oder eine Erfindung der AI.

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `SR-<zweistellige Nummer>`, z. B. `SR-02` |
| `titel`, `ort` | ja | Wie beim echten Risiko |
| `beschreibung` | ja | Wie es der Spielerin oder dem Spieler begegnet, max. 240 Zeichen |
| `erklaerung` | ja | Warum es kein Risiko ist, max. 300 Zeichen. Daraus lernt man |
| `aiSchaetzung` | ja | Wie beim echten Risiko. Die AI stuft auch Scheinrisiken ein |
| `quelle`, `autor`, `status` | | Wie beim echten Risiko |

Regeln, die geprüft werden:

- IDs von Orten und Risiken sind eindeutig; jedes Risiko nennt einen Ort des Projekts.
- Mindestens 14 echte Risiken und 5 Scheinrisiken (pro Durchgang werden 10 und 4 gezogen, der Vorrat hat je 4 und 1 mehr).
- Der `schaden` eines echten Risikos hat mindestens eine negative Wirkung und keine positive.
- Jede der vier Strategien ist bei mindestens einem Risiko die empfohlene.
- Mindestens 3 AI-Schätzungen der echten Risiken weichen von der wahren Einstufung ab, und mindestens 3 treffen sie. Weder blindes Vertrauen noch blindes Misstrauen soll sich lohnen.

Beispiel, gekürzt auf einen Ort und je ein Risiko:

```json
{
  "schemaVersion": 3,
  "id": "projekt-1",
  "titel": "Kundenportal Talberg",
  "beschreibung": "Die Energie Talberg AG ersetzt ihr altes Kundenportal. Du leitest das Projekt: neun Monate, festes Budget.",
  "gebaeude": "turm",
  "orte": [
    {
      "id": "lieferant",
      "name": "Softwarelieferant",
      "beschreibung": "Ein kleines Softwarehaus entwickelt das Portal und den AI-Assistenten im Auftrag."
    }
  ],
  "risiken": [
    {
      "art": "echt",
      "id": "R-01",
      "titel": "Ausfall der leitenden Entwicklerin",
      "ort": "lieferant",
      "ursache": "Das Wissen über die Architektur liegt bei einer einzigen Entwicklerin des Lieferanten.",
      "ereignis": "Sie fällt für mehrere Wochen aus oder kündigt.",
      "folge": "Die Entwicklung steht still, bis jemand eingearbeitet ist.",
      "wahrscheinlichkeit": "mittel",
      "auswirkung": "hoch",
      "aiSchaetzung": {
        "wahrscheinlichkeit": "mittel",
        "auswirkung": "hoch",
        "begruendung": "Kleine Teams hängen oft an einzelnen Personen; ein Ausfall trifft den Zeitplan direkt."
      },
      "schaden": { "budget": "-klein", "zeit": "-gross", "stabilitaet": "0" },
      "empfohleneStrategie": "vermindern",
      "autor": "FM",
      "status": "entwurf"
    },
    {
      "art": "schein",
      "id": "SR-01",
      "titel": "Das alte Portal ist langsam",
      "ort": "lieferant",
      "beschreibung": "Im Kundendienst klagen alle, dass das heutige Portal quälend langsam lädt.",
      "erklaerung": "Das ist kein Risiko, sondern ein Problem, das schon besteht. Ein Risiko liegt in der Zukunft und ist unsicher.",
      "aiSchaetzung": {
        "wahrscheinlichkeit": "hoch",
        "auswirkung": "mittel",
        "begruendung": "Langsame Systeme führen häufig zu Unzufriedenheit bei Anwendern."
      },
      "autor": "FM",
      "status": "entwurf"
    }
  ]
}
```

### Format «Phasen-Datei»

| Feld | Pflicht | Inhalt |
|---|---|---|
| `schemaVersion` | ja | `3` |
| `id` | ja | `phase-1` bis `phase-5`, passend zu `nummer` und zum Dateinamen |
| `nummer` | ja | 1 bis 5 |
| `titel` | ja | Titel der Phase, max. 80 Zeichen |
| `prozessschritt` | ja | Phase 1 `"identifizieren"`, 2 `"bewerten"`, 3 `"massnahmen"`, 4 `"ueberwachen"`, 5 `"grenzen"` (wie bei den Leveln) |
| `einleitung` | ja | Worum es in der Phase geht, max. 400 Zeichen |
| `lernziele` | ja | 1 bis 4 Einträge mit `id` (`P<Phase>-Z<Nummer>`) und `text` (max. 160 Zeichen) |
| `theorie` | ja | 2 bis 4 Schritte vom Typ `karte` oder `video` wie in der Level-Datei, mit `id` `P<Phase>-T<Nummer>` |
| `situationenProDurchgang` | ja | Wie viele Situationen pro Durchgang gezogen werden (Vorschlag 2 bis 3) |
| `situationen` | ja | Mindestens so viele wie `situationenProDurchgang`. Format «Situation» wie oben, mit `id` `P<Phase>-S<zweistellige Nummer>` und einem `lernziel` dieser Phase |
| `spiel` | ja | Die Inhalte der Spielart dieser Phase. Solange die Spielart nicht gebaut ist: `{}` |

Für die Situationen gelten alle Regeln aus «Regeln, die geprüft werden» oben. Das Format des Blocks `spiel` legt jede Spielart selbst fest und beschreibt es hier, sobald sie gebaut ist:

| Phase | Spielart | Block `spiel` |
|---|---|---|
| 1 | Erkundung | `hinweise`: ein Hinweis pro Risiko des Projekts, siehe «Block `spiel` der Phase 1» |
| 2 | Risikomatrix | `tatsachen`, `teamAussagen`, siehe «Block `spiel` der Phase 2» unten |
| 3 | Planen und Zeitraffer | `plaene`: pro Risiko ein Massnahmenplan, siehe «Block `spiel` der Phase 3» |
| 4 | Leitstand | `abweichungen` und `fehlalarme`, siehe «Block `spiel` der Phase 4» unten |
| 5 | Untersuchung | `fall`, `beweisstuecke`, `hauptursachen`; siehe «Block `spiel` der Phase 5» unten |

Beispiel, gekürzt (die Situation hat das Format aus dem Beispiel oben):

```json
{
  "schemaVersion": 3,
  "id": "phase-1",
  "nummer": 1,
  "titel": "Risiken finden",
  "prozessschritt": "identifizieren",
  "einleitung": "Das Projekt startet. Bevor du planst, musst du wissen, was schiefgehen kann.",
  "lernziele": [
    { "id": "P1-Z1", "text": "Du kannst Risiken aus mehreren Quellen erheben und AI-Vorschläge prüfen." }
  ],
  "theorie": [
    { "typ": "karte", "id": "P1-T1", "titel": "Was ist ein Risiko?", "text": "Ein Risiko ist ein unsicheres Ereignis, das die Ziele deines Projekts beeinflusst." },
    { "typ": "karte", "id": "P1-T2", "titel": "Ursache, Ereignis, Folge", "text": "Ein sauber formuliertes Risiko nennt alle drei." }
  ],
  "situationenProDurchgang": 2,
  "situationen": [],
  "spiel": {}
}
```

### Block `spiel` der Phase 1: Erkundung

In Phase 1 besucht man die Orte des Projekts und findet dort Hinweise (Requirements, P-100 bis P-113). Der Block hat ein Feld, `hinweise`. **Zu jedem Risiko der Projekt-Datei gehört genau ein Hinweis**, zu echten Risiken wie zu Scheinrisiken. Der Ort des Hinweises ist der Ort seines Risikos.

| Feld | Pflicht | Inhalt |
|---|---|---|
| `id` | ja | `H-<zweistellige Nummer>`, eindeutig |
| `risiko` | ja | `id` eines Risikos der Projekt-Datei (`R-…` oder `SR-…`) |
| `art` | ja | Woher der Hinweis stammt: `"gespraech"`, `"dokument"`, `"beobachtung"` oder `"ai"` (eine Auswertung der AI) |
| `titel` | ja | Was man am Ort sieht, bevor man den Hinweis untersucht, max. 60 Zeichen. Verrät nicht, ob es ein Risiko ist |
| `text` | ja | Was man beim Untersuchen erfährt, max. 320 Zeichen. Beschreibt, was man hört, liest oder sieht, und überlässt das Urteil der Spielerin oder dem Spieler |
| `varianten` | ja | Genau 2 mangelhafte Formulierungen, je mit `text` (max. 300 Zeichen) und `mangel` (max. 160 Zeichen): warum das keine saubere Formulierung ist, zum Beispiel nur die Ursache, nur die Folge, eine Massnahme oder ein Schlagwort |
| `formulierung` | nur bei Scheinrisiken | Eine Formulierung, die sauber aussieht (Ursache, Ereignis, Folge), max. 300 Zeichen. Sie ist die dritte Wahl, damit die Auswahl nicht verrät, dass es kein Risiko ist. Bei echten Risiken **nicht** setzen: Dort entsteht die saubere Formulierung aus `ursache`, `ereignis` und `folge` des Risikos |
| `autor`, `status` | ja | Wie bei den Situationen. `status` zuerst immer `"entwurf"` |

Geprüft wird:

- Jede `id` passt zum Muster und kommt nur einmal vor.
- `risiko` nennt ein Risiko des Projekts; jedes Risiko hat genau einen Hinweis.
- `varianten` hat genau 2 Einträge; die drei Formulierungen eines Hinweises sind verschieden.
- `formulierung` steht bei Scheinrisiken und nur dort.
- Ist ein Risiko freigegeben, muss auch sein Hinweis freigegeben sein. Der veröffentlichte Build zeigt nur freigegebene Hinweise (F-906).

Die Vorschläge des AI-Brainstormings brauchen keine eigenen Inhalte: Sie zeigen `titel` und die `begruendung` der `aiSchaetzung` des Risikos.

Beispiel mit einem echten Risiko und einem Scheinrisiko:

```json
"spiel": {
  "hinweise": [
    {
      "id": "H-02",
      "risiko": "R-02",
      "art": "dokument",
      "titel": "Auszug aus dem Altsystem",
      "text": "Der IT-Betrieb zeigt dir tausend Kundendatensätze aus dem Altsystem. Adressen stehen teils im Namensfeld, manche Kundinnen sind doppelt erfasst.",
      "varianten": [
        { "text": "Die Daten im Altsystem sind uneinheitlich erfasst.", "mangel": "Nur die Ursache: ein Zustand von heute. Ereignis und Folge fehlen." },
        { "text": "Die Migration ist ein Risiko.", "mangel": "Ein Stichwort ohne Ursache, Ereignis und Folge." }
      ],
      "autor": "CC",
      "status": "entwurf"
    },
    {
      "id": "H-15",
      "risiko": "SR-01",
      "art": "gespraech",
      "titel": "Klagen im Kundendienst",
      "text": "«Das heutige Portal ist eine Zumutung», sagt ein Mitarbeiter. «Jede Seite lädt eine halbe Minute.»",
      "formulierung": "Weil das heutige Portal langsam lädt, kann die Kundschaft unzufrieden werden, und die Anrufe im Kundendienst nehmen zu.",
      "varianten": [
        { "text": "Das alte Portal ist langsam.", "mangel": "Eine Tatsache von heute, ohne Ereignis und Folge." },
        { "text": "Das alte Portal sollte schneller gemacht werden.", "mangel": "Das ist eine Massnahme, kein Risiko." }
      ],

### Block `spiel` der Phase 2 (Risikomatrix)

Die Karten der Risikomatrix sind die Risiken aus `projekt.json`: Das wahre Feld kommt aus `wahrscheinlichkeit` und `auswirkung`, der Vorschlag der AI aus `aiSchaetzung`. Der Block `spiel` ergänzt zwei Dinge (P-160): die Tatsachen, die auf der Karte stehen, bevor man einstuft, und was das Team sagt, wenn die Karte aufgelöst oder «im Team geprüft» wird.

| Feld | Pflicht | Inhalt |
|---|---|---|
| `tatsachen` | nein | Liste von Einträgen, je einer pro Risiko. Fehlt ein Eintrag, zeigt die Karte nur die Formulierung des Risikos |
| `tatsachen[].risiko` | ja | `id` eines Risikos aus `projekt.json`, echt oder Schein. Pro Risiko höchstens ein Eintrag |
| `tatsachen[].wahrscheinlichkeit` | ja | Eine Beobachtung aus dem Projekt, aus der sich die Wahrscheinlichkeit ablesen lässt, max. 200 Zeichen. Die Stufe selbst (tief, mittel, hoch) nicht nennen |
| `tatsachen[].auswirkung` | ja | Eine Beobachtung, aus der sich die Auswirkung ablesen lässt, max. 200 Zeichen. Die Stufe selbst nicht nennen |
| `tatsachen[].autor` | ja | Kürzel, max. 10 Zeichen |
| `tatsachen[].status` | ja | `"entwurf"` oder `"freigegeben"`. Entwürfe erscheinen im veröffentlichten Build nicht (F-906) |
| `teamAussagen` | nein | Liste von Aussagen. Fehlt sie, zeigt die Rückmeldung nur die wahre Einstufung |
| `teamAussagen[].risiko` | ja | `id` eines **echten** Risikos aus `projekt.json`. Pro Risiko höchstens eine Aussage |
| `teamAussagen[].text` | ja | Was das Team beobachtet hat und warum die Einstufung so ist, max. 240 Zeichen. Die Stufen selbst (tief, mittel, hoch) nicht nennen; das Spiel zeigt sie |
| `teamAussagen[].autor` | ja | Kürzel, max. 10 Zeichen |
| `teamAussagen[].status` | ja | `"entwurf"` oder `"freigegeben"`. Entwürfe erscheinen im veröffentlichten Build nicht (F-906) |

Regeln, die geprüft werden:

- Unbekannte Felder im Block sind ein Fehler.
- `risiko` nennt ein Risiko des Projekts.
- `risiko` nennt kein Scheinrisiko. Für Scheinrisiken zeigt die Prüfung die `erklaerung` aus `projekt.json`.
- Kein Risiko hat zwei Aussagen.
- `tatsachen[].risiko` nennt ein Risiko des Projekts, und kein Risiko hat zwei Einträge.

```json
"spiel": {
  "tatsachen": [
    {
      "risiko": "R-02",
      "wahrscheinlichkeit": "In der Stichprobe des Betriebs fehlten in jedem fünften Datensatz Felder.",
      "auswirkung": "Ohne vollständige Kundendaten kann das Portal nicht starten.",
      "autor": "CC",
      "status": "entwurf"
    }
  ],
  "teamAussagen": [
    {
      "risiko": "R-02",
      "text": "Der Betrieb hat Stichproben gezogen: In jedem fünften Datensatz fehlen Felder oder sie widersprechen sich.",
      "autor": "CC",
      "status": "entwurf"
    }
### Block `spiel` der Phase 4 (Leitstand)

Der Leitstand zeigt sechs Wochen lang Meldungen. Hinter einem Teil steht eine echte Abweichung, der Rest sind Fehlalarme (Requirements P-251 bis P-262).

| Feld | Pflicht | Inhalt |
|---|---|---|
| `abweichungen` | ja | Mindestens 8 (4 pro Durchgang plus so viele, wie ein Durchgang an echten Risiken nicht zieht) |
| `abweichungen[].id` | ja | `P4-A<zweistellige Nummer>`, eindeutig |
| `abweichungen[].risiko` | ja | `id` eines echten Risikos aus `projekt.json`; jedes Risiko höchstens einmal |
| `abweichungen[].signale` | ja | Genau drei Meldungen in dieser Reihenfolge: Frühzeichen (Wert noch unter der Schwelle), Schwelle überschritten, akut |
| `signale[].quelle` | ja | `"kennzahl"`, `"ai"` oder `"team"` |
| `signale[].meldung` | ja | Was im Leitstand steht, bevor jemand nachschaut. Max. 200 Zeichen. Beginnt nach Quelle mit «Kennzahl …:», «AI-Warnung:» oder «Aus dem Team:» |
| `signale[].befund` | ja | Was die Prüfung zeigt. Max. 240 Zeichen. Nennt Wert und Schwelle, damit die Stufe erkennbar ist |
| `fehlalarme` | ja | Mindestens 20, davon mindestens 5 mit der Quelle `"ai"` |
| `fehlalarme[].id` | ja | `P4-F<zweistellige Nummer>`, eindeutig |
| `fehlalarme[].quelle`, `.meldung`, `.befund` | ja | Wie bei den Meldungen einer Abweichung. Der Befund erklärt, warum nichts dahintersteckt |
| `autor`, `status` | ja | Bei jeder Abweichung und jedem Fehlalarm, wie bei den Situationen |

Zusätzlich geprüft:

- Mindestens 6 Abweichungen haben keine Meldung mit der Quelle `"ai"` (2 pro Durchgang plus die nicht gezogenen Risiken): Das sind die Abweichungen, die die AI nicht sieht.
- Mindestens 5 Abweichungen haben eine Meldung mit der Quelle `"ai"`, damit die AI in jedem Durchgang auch einmal recht hat.

```json
"spiel": {
  "abweichungen": [
    {
      "id": "P4-A06",
      "risiko": "R-02",
      "signale": [
        { "quelle": "ai", "meldung": "AI-Warnung: Im Probelauf der Datenmigration häufen sich Datensätze mit Fehlern.", "befund": "3 Prozent der Datensätze waren fehlerhaft, letzte Woche 1 Prozent. Die Schwelle liegt bei 5 Prozent." },
        { "quelle": "kennzahl", "meldung": "Kennzahl Migration: Die Fehlerquote im Probelauf ist erneut gestiegen.", "befund": "7 Prozent sind fehlerhaft. Die Schwelle von 5 Prozent ist überschritten." },
        { "quelle": "ai", "meldung": "AI-Warnung: Der letzte Probelauf der Migration wurde vorzeitig beendet.", "befund": "Der Lauf brach ab. Ohne Bereinigung der Altdaten ist der Starttermin nicht zu halten." }
      ],
      "autor": "CC",
      "status": "entwurf"
    }
  ],
  "fehlalarme": [
    { "id": "P4-F03", "quelle": "ai", "meldung": "AI-Warnung: Der Meilenstein «Anmeldung» ist laut Plan seit drei Tagen überfällig.", "befund": "Der Meilenstein wurde abgenommen, nur das Datum im Plan wurde nicht nachgetragen.", "autor": "CC", "status": "entwurf" }
  ]
}
```

### Block `spiel` der Phase 3: Massnahmenpläne

Phase 3 braucht für **jedes** Risiko aus `projekt.json` genau einen Plan, auch für die Scheinrisiken: Wer eines davon unter die wichtigsten nimmt, plant dafür und darf am Format nicht merken, dass es keines ist.

| Feld | Pflicht | Inhalt |
|---|---|---|
| `risiko` | ja | ID eines Risikos aus `projekt.json` (`R-…` oder `SR-…`) |
| `massnahmen.vermeiden`, `.vermindern`, `.uebertragen` | ja | Je `text` (höchstens 160 Zeichen): was die Strategie bei diesem Risiko konkret heisst. Und `kosten` mit `budget` und `zeit`, je `"0"`, `"-klein"`, `"-mittel"` oder `"-gross"` |
| `massnahmen.akzeptieren` | ja | Nur `text`. Akzeptieren kostet nichts |
| `aiVorschlag.strategie` | ja | Die Strategie, die die AI vorschlägt: `vermeiden`, `vermindern`, `uebertragen` oder `akzeptieren` |
| `aiVorschlag.kostenschaetzung` | ja | Was die AI behauptet, dass ihr Vorschlag kostet: `budget` und `zeit` wie oben. Darf von den tatsächlichen Kosten abweichen |
| `aiVorschlag.begruendung` | ja | Höchstens 200 Zeichen. Klingt plausibel, auch wo der Vorschlag falsch ist |
| `erklaerung` | ja | Höchstens 300 Zeichen. Erscheint in der Bilanz: warum die empfohlene Strategie zu diesem Risiko passt. Bei einem Scheinrisiko: warum jede Massnahme verschwendet ist |
| `autor`, `status` | ja | Wie bei den Situationen |

Regeln, die geprüft werden:

- Jedes Risiko des Projekts hat genau einen Plan; kein Plan nennt ein Risiko, das es nicht gibt.
- Kosten sind nie positiv und betreffen nur Budget und Zeit, nicht die Stabilität.
- Schlägt die AI «akzeptieren» vor, ist ihre Kostenschätzung für Budget und Zeit `"0"`.
- Bei mindestens 4 echten Risiken schlägt die AI eine andere als die empfohlene Strategie (`empfohleneStrategie` in `projekt.json`) vor, bei mindestens 4 die empfohlene. So kann man dem Plan weder blind folgen noch ihn blind verwerfen.
- Bei mindestens 3 Plänen weicht die Kostenschätzung der AI von den tatsächlichen Kosten der vorgeschlagenen Strategie ab.
- Ist ein Risiko freigegeben, muss auch sein Plan freigegeben sein.

Achte beim Schreiben darauf: Die empfohlene Strategie soll nicht die teuerste sein, und «Vermeiden» soll spürbar kosten, wo es nicht empfohlen ist. Sonst ist eine Strategie immer richtig.

Beispiel für einen Plan:

```json
{
  "risiko": "R-05",
  "massnahmen": {
    "vermeiden": {
      "text": "Du wechselst zu einem grossen Lieferanten und schreibst den Auftrag neu aus.",
      "kosten": { "budget": "-gross", "zeit": "-gross" }
    },
    "vermindern": {
      "text": "Du lässt dir monatlich Zahlen des Lieferanten zeigen und zahlst nur nach erreichten Etappen.",
      "kosten": { "budget": "-klein", "zeit": "-klein" }
    },
    "uebertragen": {
      "text": "Du hinterlegst den Quellcode bei einem Treuhänder und verlangst eine Bankgarantie.",
      "kosten": { "budget": "-klein", "zeit": "0" }
    },
    "akzeptieren": { "text": "Du vertraust dem Lieferanten und regelst nichts Zusätzliches." }
  },
  "aiVorschlag": {
    "strategie": "vermeiden",
    "kostenschaetzung": { "budget": "-mittel", "zeit": "-klein" },
    "begruendung": "Kleine Lieferanten fallen häufig aus. Ein Wechsel zu einem grossen Anbieter schliesst das Risiko aus."
  },
  "erklaerung": "Der Fall ist unwahrscheinlich, wäre aber teuer. Dafür ist Übertragen gemacht: Garantie und hinterlegter Code decken den Schaden für wenig Geld.",
  "autor": "CC",
  "status": "entwurf"
}
```

### Block `spiel` der Phase 5 (Untersuchung)

Ein Nachbarprojekt ist gescheitert. Die Spielerin oder der Spieler ordnet zehn Beweisstücke einem Befund zu und benennt die Hauptursache (Requirements P-300 bis P-309).

| Feld | Pflicht | Regel |
|---|---|---|
| `fall.titel` | ja | Name des Nachbarprojekts, max. 80 Zeichen |
| `fall.beschreibung` | ja | Was geschehen ist und wozu das Gutachten dient, max. 400 Zeichen |
| `beweisstuecke` | ja | Der Vorrat. Pro Durchgang werden 10 gezogen: 3 `halluzination`, 2 `datenschutz`, 2 `verantwortung`, 3 `in_ordnung` |
| `hauptursachen` | ja | 3 bis 4 Antworten auf die Frage nach der Hauptursache |

**Beweisstück:**

| Feld | Pflicht | Regel |
|---|---|---|
| `id` | ja | `B-<zweistellige Nummer>`, eindeutig |
| `art` | ja | `"prompt"`, `"antwort"` (Antwort der AI), `"protokoll"`, `"nachricht"` oder `"dokument"` |
| `titel` | ja | max. 60 Zeichen. Verrät den Befund nicht |
| `kopf` | ja | Wer an wen, mit welchem Werkzeug, wann; max. 120 Zeichen |
| `inhalt` | ja | Der Wortlaut des Beweisstücks, max. 500 Zeichen, eine Zeile |
| `befund` | ja | `"halluzination"`, `"datenschutz"`, `"verantwortung"` oder `"in_ordnung"` |
| `pruefung` | ja | Was herauskommt, wenn man das Stück nachprüfen lässt, max. 200 Zeichen. Nennt Tatsachen, nicht den Befund |
| `erklaerung` | ja | Warum der Befund zutrifft, max. 300 Zeichen |
| `quelle` | nein | max. 200 Zeichen |
| `autor`, `status` | ja | wie bei den Situationen |

**Hauptursache:**

| Feld | Pflicht | Regel |
|---|---|---|
| `id` | ja | `U-<Ziffer>`, eindeutig |
| `text` | ja | Die Antwort, max. 160 Zeichen |
| `einstufung` | ja | `"gut"`, `"vertretbar"` oder `"riskant"` |
| `erklaerung` | ja | max. 300 Zeichen |

Regeln, die geprüft werden:

- Jede `id` passt zu ihrem Muster und kommt nur einmal vor.
- Der Vorrat hat pro Befund mindestens ein Beweisstück mehr, als gezogen wird: 4 `halluzination`, 3 `datenschutz`, 3 `verantwortung`, 4 `in_ordnung`.
- Genau eine Hauptursache ist `gut`, mindestens eine `vertretbar` und mindestens eine `riskant`.
- Im veröffentlichten Build zählen nur Beweisstücke mit `"status": "freigegeben"`. Füllen sie den Vorrat nicht, wird das Projekt nicht angeboten.

Hinweise für gute Beweisstücke: Mindestens ein Stück «in Ordnung» soll verdächtig aussehen (eine Quellenangabe der AI, die stimmt) und mindestens eine Halluzination harmlos (eine Zahl, die man nachrechnen muss). Keine echten Namen, Firmen oder Gesetzesartikel verwenden.

Beispiel, gekürzt auf ein Beweisstück und eine Hauptursache:

```json
"spiel": {
  "fall": {
    "titel": "Tarifwechsel 2026",
    "beschreibung": "Im Nachbarprojekt hat der Vertrieb neue Tarife eingeführt und dafür stark auf AI gesetzt. 40 000 Haushalte erhielten Briefe mit falschen Preisen."
  },
  "beweisstuecke": [
    {
      "id": "B-03",
      "art": "antwort",
      "titel": "Die neue Tarifliste",
      "kopf": "Antwort des AI-Assistenten auf «Erhöhe alle Tarife um 8 Prozent»",
      "inhalt": "Hochtarif: bisher 27.9 Rp./kWh, neu 31.4 Rp./kWh. Die Liste ist geprüft.",
      "befund": "halluzination",
      "pruefung": "Nachgerechnet: 27.9 Rappen plus 8 Prozent ergeben 30.1 Rappen, nicht 31.4.",
      "erklaerung": "Sprachmodelle rechnen nicht zuverlässig, und «ist geprüft» ist nur behauptet.",
      "autor": "CC",
      "status": "entwurf"
    }
  ],
  "hauptursachen": [
    {
      "id": "U-1",
      "text": "Niemand hat die Ergebnisse der AI geprüft, und niemand war für die Freigabe verantwortlich.",
      "einstufung": "gut",
      "erklaerung": "Das zieht sich durch das ganze Dossier."
    }
  ]
}
```

### Prüfe vor der Ausgabe (Projekt)

- Jede `id` passt zu ihrem Muster und kommt nur einmal vor.
- Jedes Risiko nennt einen vorhandenen Ort.
- Ursache, Ereignis und Folge sind drei verschiedene Sätze; das Ereignis ist unsicher und liegt in der Zukunft.
- Die AI-Schätzung hat eine Begründung, die plausibel klingt, auch wo sie falsch ist.
- `status` ist `"entwurf"`.
