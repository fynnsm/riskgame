# PHASES.md – Eine Spielart für eine Phase bauen

Für alle, die eine der fünf Spielarten bauen (Requirements, Kapitel 14.9). Das Fundament steht: Register, Phasenablauf, Speichern, Textmodus und Platzhalter für alle fünf Phasen. Das Projekt ist das Spiel an der Adresse ohne Zusatz und von Anfang bis Schluss spielbar; die Tests der Spielarten laufen im Textmodus (`?renderer=none`). Deine Aufgabe ist, **einen** Platzhalter durch eine echte Spielart zu ersetzen, ohne den anderen vier in die Quere zu kommen.

| Phase | Modul-ID | Spielart | Nummernkreis |
|---|---|---|---|
| 1 | `erkundung` | Erkundung | P-100 bis P-149 |
| 2 | `matrix` | Risikomatrix | P-150 bis P-199 |
| 3 | `massnahmen` | Planen und Zeitraffer | P-200 bis P-249 |
| 4 | `leitstand` | Leitstand | P-250 bis P-299 |
| 5 | `untersuchung` | Untersuchung | P-300 bis P-349 |

## Was dir gehört

Nur diese Stellen. Alles andere gehört dem Fundament oder einer anderen Phase.

| Stelle | Inhalt |
|---|---|
| `src/core/phases/<id>.ts` | Die Regeln der Spielart (ersetzt `placeholderGame`) |
| `src/content/phases/<id>.ts` | Schema und Regeln für den Block `spiel` (ersetzt `placeholderContent`) |
| `src/ui/phases/<id>.ts` | Die Darstellung (ersetzt `placeholderView`) |
| `src/core/balance.ts`, nur `BALANCE.project.phases.<id>` | Alle Zahlen der Spielart |
| `src/ui/texts.ts`, nur `T.project.phases.<id>` | Alle Texte der Spielart |
| `content/projekt/phase-N.json` | Block `spiel`, bei Bedarf Theorie und Situationen der Phase |
| `tests/unit/phases/<id>.test.ts`, `tests/e2e/phase-<id>.spec.ts` | Deine Tests |
| `docs/REQUIREMENTS.md`, nur dein Abschnitt in 14.9 | Deine Anforderungen mit IDs aus deinem Nummernkreis |
| `docs/IMPORT.md`, nur deine Zeile und dein Abschnitt zum Block `spiel` | Das Inhaltsformat |
| `src/ui/phases/<id>.css` | Eigene Klassen mit dem Präfix `.phase-<id>-`, importiert aus deiner Darstellung (`import './<id>.css';`). `src/ui/styles.css` nicht ändern |

Die Register-Dateien `src/core/phases/index.ts`, `src/content/phases/index.ts` und `src/ui/phases/index.ts` importieren schon `<id>Game`, `<id>Content` und `<id>View` aus deinen Dateien. Behalte diese Namen, dann musst du die Register nicht anfassen.

**Nicht anfassen:** `src/core/project/`, `src/ui/project/`, `src/content/project-*.ts`, `src/storage/`, `content/projekt/projekt.json` (ausser nach Absprache: die Risiken gehören allen fünf Phasen), die Dateien der anderen Phasen. Fehlt dir etwas an der Schnittstelle, melde es, statt es zu umgehen (P-33). Das Fundament wird dann für alle erweitert.

## Reihenfolge

1. Anforderungen in `docs/REQUIREMENTS.md` 14.9 eintragen (IDs aus deinem Nummernkreis), Format in `docs/IMPORT.md`.
2. Schema und Regeln für `spiel`, mit Tests: gültige Datei, je eine ungültige pro Regel.
3. Regeln in `core`, mit Tests, bevor es eine Oberfläche gibt (M-02).
4. Darstellung als Text, mit End-to-End-Tests in beiden Fenstergrössen.
5. `npm run check` und `npm run test:e2e`.

## Die Regeln: `PhaseGame`

Definiert in `src/core/project/phase.ts`. Schreibe das Modul mit `definePhaseGame<DeinZustand, DeinSpielBlock>({...})`.

```ts
interface PhaseGame<S, G> {
  id: PhaseId;
  start(ctx: PhaseContext<G>, register: Register, gauges: Gauges): S;
  apply(state: S, input: PhaseInput, ctx: PhaseContext<G>, register: Register, gauges: Gauges): GameStep<S>;
  isDone(state: S): boolean;
  score(state: S, ctx: PhaseContext<G>): { points: number; max: number };
  autoplay(state: S, ctx: PhaseContext<G>, register: Register, style: PlayStyle, rng: Rng): PhaseInput;
}
```

- `ctx` enthält `project` (Fall, Orte, Risiken), `phase` (deine Phasen-Datei mit `spiel`), `draw` (die gezogenen Risiken: `echt` und `schein`) und `seed`.
- `apply` gibt `{ state, register, delta?, events? }` zurück: den neuen Zustand, das neue Register, eine Wirkung auf die Anzeigen in Punkten und Log-Ereignisse.
- **Reine Funktionen.** Kein `Math.random()`, kein `Date.now()`, kein DOM. Zufall nur aus `createRng(ctx.seed)` oder einem daraus abgeleiteten Seed, und zwar beim Start festgelegt und im Zustand gehalten (M-03).
- **Der Zustand muss aus den Eingaben wiederherstellbar sein.** Gespeichert werden nur die Eingaben; beim Laden wird die Phase neu gespielt (P-51). Dein Zustand braucht darum kein Speicherformat, darf aber von nichts abhängen ausser `ctx`, Register, Anzeigen und den Eingaben.
- **Eingaben** sind schlichte Objekte: `type` (Text, max. 40 Zeichen) und höchstens sieben weitere Felder mit Text (max. 80 Zeichen), Zahl oder Wahrheitswert. Zum Beispiel `{ type: 'place', riskId: 'R-03', w: 'hoch', a: 'mittel' }`. Die Typen `continue`, `skipTheory`, `lateAdd` und `choose` gehören dem Ablauf; nimm andere Namen.
- **Ungültige Eingaben** werfen `GameError` mit einer klaren Meldung. Prüfe jede Eingabe: Sie kann aus einem alten Speicherstand stammen.
- **Register nur über die Funktionen aus `src/core/project/register.ts` ändern:** `addEntry`, `removeEntry`, `rateEntry`, `setTopRisks`, `setMeasure`, `setStatus`, `flagAiUnchecked`. Lesen mit `findEntry`, `findRisk`, `rankedEntries`, `missedRisks`.
- Sinkt eine Anzeige durch `delta` auf null, stürzt der Abschnitt ein; das erledigt der Ablauf (P-22).
- `score`: Die Punkte zählen zusammen mit den Situationen für die Abnahme bei 69 % (P-24). `max` muss feststehen, sobald die Spielart begonnen hat.
- `autoplay` liefert für die Simulation einen Zug pro Spielweise: `sorgfaeltig` spielt so gut, wie es die Regeln erlauben, `vertretbar` mittel, `riskant` schlecht, `zufall` zufällig mit dem mitgegebenen `rng`.
- Log-Ereignisse heissen `phase.<id>.<was>` und tragen nur IDs und Zahlen (P-53, L-06).

Was deine Phase am Register tun soll, steht in den Requirements 14.9. Der Platzhalter setzt das Register auf `standardRegister(project, draw, phaseNr)`. Solange die Phasen vor dir noch Platzhalter sind, bekommst du genau diesen Stand; deine Spielart muss aber mit jedem gültigen Register umgehen, auch mit einem leeren, einem mit Scheinrisiken und einem, dem Risiken fehlen. Teste diese Fälle.

## Die Inhalte: `PhaseContentModule`

Definiert in `src/content/phases/module.ts`.

```ts
interface PhaseContentModule<G> {
  id: PhaseId;
  spielSchema: z.ZodType<G>;
  checkRules(phase: PhaseContent<G>, project: Project, rules: ContentRules): RuleIssue[];
}
```

- `spielSchema` ist ein `z.strictObject`. Texte mit `text(maxLänge)` aus `src/content/schema.ts`. Was einen Autor und einen Status hat (Hinweise, Meldungen, Beweisstücke), bekommt `autor` und `status` wie die Situationen.
- `selectReleased(spiel, phase)` (optional, aber Pflicht, sobald Inhalte in `spiel` einen `status` haben): gibt den Block ohne Entwürfe zurück und `available: false`, wenn zu wenig für einen Durchgang bleibt. Der veröffentlichte Build ruft es auf und bietet das Projekt sonst nicht an (P-64, F-906). Mit eingeschalteten Entwürfen wird es nicht aufgerufen.
- `checkRules` prüft, was über Felder hinweg gilt: eindeutige IDs, Verweise auf vorhandene Risiken und Orte, Mindestmengen. Pfade relativ zur Phasen-Datei (`spiel.hinweise[2].risiko`), Meldungen auf Deutsch.
- Inhalte, die du selbst schreibst, sind Entwürfe: `"autor": "CC"`, `"status": "entwurf"`. Fachliche Texte der Gruppe nicht umschreiben.
- Für jede Regel ein Test mit einer ungültigen Datei und verständlicher Meldung.

## Die Darstellung: `PhaseView`

Definiert in `src/ui/phases/view.ts`. Schreibe das Modul mit `definePhaseView<DeinZustand, DeinSpielBlock>({...})`.

- `render(state, ctx, send)` gibt **ein** Element zurück: Klasse `screen`, `data-screen="game"`.
- Genau eine Überschrift mit `heading()` aus `src/ui/screens.ts`; dorthin springt der Fokus.
- Nur HTML, mit Tastatur bedienbar. Knöpfe mit `data-key="1"` bis `"4"` reagieren auf diese Tasten, der Knopf mit `primary: true` auf Enter.
- Text nur über `el(..., { text })` und `button(...)` aus `src/ui/dom.ts`, nie `innerHTML`.
- Keine Regeln in der Darstellung. Sie liest den Zustand und sendet Eingaben mit `send({ type: ... })`.
- Elemente, die Tests brauchen, bekommen `data-testid`.
- Das Bild (der Turm, P-72) gehört dem Ablauf, nicht der Spielart: Endet deine Spielart, setzt der Ablauf ihr Stockwerk nach deinen Punkten (P-70).
- Gespielt wird im Bild (P-75, P-76), siehe den nächsten Abschnitt. Ohne Bild (`ctx.picture` ist falsch) ist die Darstellung das ganze Spiel als Text.

## Verständlichkeit: was jede Spielart gleich macht (K-01 bis K-14)

Die Bausteine stehen in `src/ui/phases/guide.ts`:

- `gameName(id, extra?)` ist die Zeile über dem Titel, auf jedem Bildschirm der Spielart (K-14).
- `guide(hint, goal)` zeigt vor dem ersten Zug einen Satz und das Ziel; `guideTarget(node, true)` markiert, was zuerst anzutippen ist. Ob geführt wird, liest die Darstellung aus dem Zustand (noch kein Zug), gespeichert wird es nicht (K-01).
- `help(paragraphs)` hält die ausführliche Erklärung hinter «Hilfe» (K-02).
- `withPreview(button, cost)` meldet, was ein Knopf kostet; die Anzeigen zeigen es bei Fokus oder Zeiger. Nur für Kosten, die ohnehin auf dem Knopf stehen, nie für Antworten einer Situation (K-11).
- Fachbegriff zuerst: Titel und Knöpfe nennen die Sache («Nachprüfen», «Vermindern»), das Bild darf die Metapher zeigen (K-04).
- Bedienung: Der Knopf, der weiterführt, ist `primary: true` und steht in einer Zeile `.actions`; sie bleibt am unteren Rand der Karte. Ein Knopf mit `data-key` zeigt seine Ziffer von selbst. Enter löst den Hauptknopf aus (K-14).

## Das Spielfeld im Bild: `site`

Eine Spielart kann ihr Spielfeld auf die Baustelle legen (Requirements 14.12). Das Vorbild ist Phase 1.

- **Regeln:** `site(state, ctx, register)` im `PhaseGame` gibt ein `PhaseSite` zurück (`src/core/project/phase.ts`): Stellen mit Markierung (`tour`, Typ `TourMarker` aus `src/core/scene.ts`) und die Zahl der Runden der Drohne. Phase 2 liefert stattdessen eine Platte mit Kisten (`slab`, Typ `SlabModel`); ihre Knöpfe heissen `crate:<id>` und `field:<Spalte>:<Zeile>`. Auf der Platte stehen nur die Kisten, die schon gesetzt sind, dazu schwebend die offene, sobald beide Antworten stehen. Phase 3 liefert Bauplätze am Gebäude (`plots`, Typ `PlotSpot`, Knöpfe `plot:<id>`) und ein Ereignis über der Baustelle (`threat`, mit `round` für jede neue Welle). Phase 4 liefert Zeichen auf festen Stellen des Gebäudes (`signs`, Typ `SiteSign`, Knöpfe `sign:<id>`); `spotBadge` der Darstellung schreibt die Nummer der Meldung auf den Knopf. Phase 5 liefert einen Nebenbau aus Bauteilen (`annex`, Typ `AnnexModel`, Knopf `part:<id>` nur für das Bauteil auf dem Tisch). `ringSlots()` aus `src/core/project/site.ts` verteilt Gruppen von Stellen rund um das Gebäude. Die Funktion ist rein und verrät nichts, was die Auswertung erst zeigen soll.
- **Bild:** `src/render/three-view.ts` zeichnet, was `LotModel` beschreibt. Braucht eine Spielart ein neues Bauteil (Kisten, Risse, Gerüste), kommt es als neues, allgemeines Feld in `PhaseSite` und `LotModel` dazu und wird dort gezeichnet. Das Bild enthält keine Regeln.
- **Darstellung:** `pick(spotId, state, ctx, send)` sendet die Eingabe für eine Stelle, die im Bild angeklickt wurde; `spotName` benennt sie. Solange `ctx.picture` wahr ist, zeigt `render` nur eine kurze Karte: was gerade offen ist und die wenigen Knöpfe dazu. Jede Eingabe, die `pick` sendet, muss auch in der Karte mit der Tastatur erreichbar sein (M-04). `spotBadge` schreibt ein paar Zeichen auf den Knopf einer Stelle, `spotState` gibt ihm einen Zustand für das Stylesheet (`data-state`), `spotGuide` markiert die Stelle des geführten ersten Zugs. Wörter im Bild sind HTML über dem Canvas: Der Renderer liefert dafür Stellen mit `label` (in Phase 2 `axis:*`, `tick:*`, `note:strain`), die Oberfläche setzt den Text.
- **Tests:** `site` als Unit-Test; ein End-to-End-Test in 3D in `tests/e2e/project-3d.spec.ts` (Stelle anklicken, Tastaturweg, Neuladen). Ein Test pro Phase prüft dort in beiden Fenstergrössen, dass jeder Knopf im Bild frei liegt und am Handy über der Karte (P-76). Die Tests als Text bleiben, wie sie sind.

## Tests

- Unit-Tests für jede Regel, Normalfall und Grenzfall. Hilfen in `tests/unit/project/fixtures.ts`: `makeProject()`, `makePhase(n)`, `makeContent()`, `makeFiles()`.
- Wiedergabe: dieselben Eingaben mit demselben Seed ergeben denselben Zustand.
- Simulation: `simulateProject(content, games, style, seed)` aus `src/core/project/simulate.ts` muss mit deiner Spielart weiter durchlaufen. Sorgfältiges Spielen besteht jede Phase im ersten Anlauf, riskantes kommt nicht ohne Wiederholung durch (P-65).
- End-to-End unter `/?renderer=none&seed=<Zahl>` in beiden Fenstergrössen. Hilfen in `tests/e2e/support/project.ts`: `projectAfter(n)` liefert einen Spielstand nach `n` bestandenen Phasen, `openWith(page, url, progressWith(save))` legt ihn in den Browser. So musst du nicht durch die Phasen vor dir klicken.
- `tests/e2e/project.spec.ts` spielt das ganze Projekt und klickt in jeder Phase den Platzhalter. Ersetzt du deinen Platzhalter, passe dort **nur** den Schritt deiner Phase an (Funktion `toFirstSituation`), am besten mit einer kleinen Hilfsfunktion aus deiner eigenen Spec-Datei.
- Abdeckung für `core` und `content` mindestens 90 % Zeilen und Verzweigungen.

## Fehler nachstellen

Der Fehlerbericht enthält eine Zeile `PROJEKT-REPLAY: {...}` mit Seed, Phase, Anlauf, Prüfpunkt und Eingaben. `extractProjectReplay(report)` aus `src/logging/report.ts` liest sie; mit `replayPhase(phaseEnv(content, games, save), save)` aus `src/core/project/project.ts` entsteht daraus der Zustand als Test.
