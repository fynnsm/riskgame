import type { TourType } from '../content/mechanics-rules.ts';
import type { GaugeKey, Probability, Rating, StrategyId, TourPlace } from '../content/schema.ts';
import type { EventCause, EventVerdict } from '../core/events.ts';
import type { GoalStatus } from '../core/scoring.ts';
import type { TourGrade } from '../core/tour.ts';

/** Every string the player sees that does not come from a level file (CLAUDE.md, rule 6). */
export const T = {
  appTitle: 'Risk Tower',
  menu: 'Menü',
  menuSymbol: '☰',
  sound: {
    on: 'Ton: an',
    off: 'Ton: aus',
    /** What the switch does when pressed; the state is in aria-pressed. */
    label: 'Ton stumm',
  },
  sheet: {
    collapse: 'Text einklappen',
    expand: 'Text ausklappen',
  },
  back: 'Zurück',
  next: 'Weiter',

  gauges: {
    budget: 'Budget',
    zeit: 'Zeit',
    stabilitaet: 'Stabilität',
  } satisfies Record<GaugeKey, string>,
  gaugeCritical: 'kritisch',
  gaugeCriticalMark: '!',
  stepper: (current: number, total: number) => `Entscheid ${current} von ${total}`,

  ratings: {
    gut: 'Gut',
    vertretbar: 'Vertretbar',
    riskant: 'Riskant',
  } satisfies Record<Rating, string>,
  ratingSymbols: {
    gut: '✓',
    vertretbar: '~',
    riskant: '!',
  } satisfies Record<Rating, string>,

  city: {
    play: 'Spielen',
    resume: 'Weiterspielen',
    showFinale: 'Schlussbild ansehen',
    intro:
      'Baue fünf Gebäude. Jedes ist ein Projekt, und deine Entscheide im Risikomanagement halten es stabil oder bringen es zum Einsturz.',
    levelsHeading: 'Deine Bauplätze',
    level: (n: number) => `Level ${n}`,
    open: 'Offen',
    start: 'Starten',
    repeat: 'Wiederholen',
    locked: (n: number) => `Gesperrt. Schliesse zuerst Level ${n} ab.`,
    unavailable: 'Die Inhalte für dieses Level sind noch nicht verfügbar.',
    done: 'Abgeschlossen',
    deviceHint: 'Dein Fortschritt wird nur auf diesem Gerät und in diesem Browser gespeichert.',
    noLevels: 'Es konnten keine Level geladen werden.',
    contentErrors: 'Einige Inhaltsdateien sind fehlerhaft und wurden übersprungen:',
  },

  stars: (n: number) => `${n} von 3 Sternen`,

  finale: {
    titles: {
      gold: 'Goldene Stadt',
      solide: 'Solide Stadt',
      baustellen: 'Stadt mit Baustellen',
    },
    lead: 'Alle fünf Gebäude stehen.',
    look: 'Stadt ansehen',
    save: 'Bild speichern',
    again: 'Nochmals spielen',
    backFromLook: 'Zurück zur Auswertung',
    lookHint:
      'Ziehe mit der Maus oder dem Finger, um die Stadt zu drehen. Mit den Pfeiltasten geht es auch.',
    saved: 'Das Bild wurde gespeichert.',
    saveFailed: 'Das Bild konnte nicht gespeichert werden.',
    fileName: 'risk-tower-stadt.png',
  },

  summary: {
    heading: 'Gesamtauswertung',
    lead: 'Du hast alle fünf Gebäude fertig gebaut.',
    totalStars: (n: number, max: number) => `${n} von ${max} Sternen`,
    playTime: 'Aktive Spielzeit',
    goalsHeading: 'Die wichtigsten Lernpunkte',
    goalReached: 'erreicht',
    goalOpen: 'noch offen',
  },

  briefing: {
    eyebrow: (n: number, title: string) => `Level ${n} · ${title}`,
    project: 'Dein Projekt',
    goals: 'Das lernst du',
    start: 'Los gehts',
    rulesHeading: 'So bestehst du',
    rules: (steps: number, required: number, max: number) =>
      `Du triffst ${steps} Entscheide. Fällt eine Anzeige auf null, stürzt das Gebäude ein. Bleibt es stehen, folgt die Bauabnahme: Du brauchst mindestens ${required} von ${max} Punkten. Ein guter Entscheid gibt 2 Punkte, ein vertretbarer 1, ein riskanter 0.`,
    /** M-14: added to the rules in a level with a site tour. */
    tour: (points: number) =>
      `Vor dem ersten Entscheid gehst du über die Baustelle. Der Rundgang gibt bis zu ${points} Punkte und entscheidet, wie stabil dein Gebäude startet.`,
  },

  /** M-20 to M-28: events and the four strategies. */
  events: {
    progress: (i: number, n: number) => `Ereignis ${i} von ${n}`,
    resolution: 'Auflösung',
    /** M-14, M-25: added to the rules in a level with events. */
    briefing: (rounds: number) =>
      `Zwischen den Entscheiden melden sich ${rounds} Ereignisse. Wählst du die empfohlene Strategie, gibt das je 1 Punkt, egal ob das Ereignis eintritt.`,
    source: { ai: 'AI-Prognose', team: 'Einschätzung des Teams' },
    probabilityHeading: 'Wahrscheinlichkeit',
    probability: {
      tief: (percent: number) => `tief, rund ${percent} %`,
      mittel: (percent: number) => `mittel, rund ${percent} %`,
      hoch: (percent: number) => `hoch, rund ${percent} %`,
    } satisfies Record<Probability, (percent: number) => string>,
    aiSays: (probability: string) => `Die AI sagt: ${probability}`,
    teamSays: (probability: string) => `Das Team schätzt: ${probability}`,
    verify: (cost: number) => `Im Team prüfen (Zeit −${cost})`,
    verified: (probability: string) => `Geprüft, tatsächlich: ${probability}`,
    impactHeading: 'Wenn es eintritt',
    strategiesHeading: 'Was tust du?',
    strategy: {
      vermeiden: 'Vermeiden',
      vermindern: 'Vermindern',
      uebertragen: 'Übertragen',
      akzeptieren: 'Akzeptieren',
    } satisfies Record<StrategyId, string>,
    cost: (text: string) => `Kostet sofort: ${text}`,
    free: 'Kostet nichts',
    remaining: (text: string) => `Tritt es ein, bleibt: ${text}`,
    nothingRemains: 'Tritt es ein, bleibt nichts',
    locked: (reason: string) => `Nicht möglich: ${reason}`,
    occurred: 'Eingetreten',
    notOccurred: 'Nicht eingetreten',
    occurredLead: (title: string) => `Das Ereignis ist eingetreten: ${title}`,
    notOccurredLead: (title: string) => `Das Ereignis ist ausgeblieben: ${title}`,
    yourStrategy: 'Deine Strategie',
    harm: 'Auswirkung auf die Anzeigen',
    noHarm: 'Keine Auswirkung auf die Anzeigen.',
    verdict: {
      gut: 'Gut entschieden',
      pech: 'Gut entschieden, trotzdem Pech',
      glueck: 'Glück gehabt',
      vorsorge: 'Hier hat die Vorsorge gefehlt',
      teuer: 'Sicher, aber teuer',
    } satisfies Record<EventVerdict, string>,
    recommendedWas: (names: string) => `Empfohlen war: ${names}.`,
    point: 'Die empfohlene Strategie gibt 1 Punkt für die Bauabnahme.',
    noPoint: 'Für diese Strategie gibt es keinen Punkt.',
    trusted: (shown: string, truth: string) =>
      `Du hast der AI-Prognose vertraut, ohne sie zu prüfen. Sie lag daneben: Die AI sagte «${shown}», tatsächlich war es «${truth}».`,
    checked: 'Du hast die AI-Prognose im Team prüfen lassen.',
    collapse: 'Eine Anzeige ist auf null gefallen. Das Gebäude stürzt ein.',
    heading: 'Ereignisse',
    open: 'Nicht mehr aufgelöst',
    cause: {
      strategie: (name: string) => `Strategie «${name}»`,
      pruefung: () => 'Prüfung im Team',
      ereignis: () => 'Ereignis eingetreten',
    } satisfies Record<EventCause['part'], (name: string) => string>,
  },

  /** M-10 to M-15: the site tour with the AI drone. */
  tour: {
    eyebrow: 'Rundgang',
    heading: 'Baustellen-Rundgang',
    places: 'Orte',
    place: {
      lager: 'Lager',
      kran: 'Kran',
      container: 'Container',
      geruest: 'Gerüst',
      zufahrt: 'Zufahrt',
      baubuero: 'Baubüro',
      team: 'Team',
      material: 'Material',
      nachbarn: 'Nachbarn',
      technik: 'Technik',
    } satisfies Record<TourPlace, string>,
    count: (judged: number, total: number) => `${judged} von ${total} beurteilt`,
    marked: 'Von der AI-Drohne markiert',
    notMarked: 'Von der Drohne nicht markiert',
    judged: 'beurteilt',
    open: 'offen',
    question: 'Gehört das ins Risikoregister?',
    register: 'Ins Risikoregister',
    noRisk: 'Kein Risiko',
    finish: 'Rundgang beenden',
    finishHint: (open: number) =>
      open > 0
        ? `Noch ${open} ${open === 1 ? 'Ort' : 'Orte'} offen. Was du nicht beurteilst, zählt als «Kein Risiko».`
        : 'Alle Orte beurteilt. Du kannst deine Wahl noch ändern.',
    resultHeading: 'Auflösung des Rundgangs',
    resultLead: (correct: number, total: number) =>
      `Du hast ${correct} von ${total} Orten richtig beurteilt.`,
    effect: {
      good: (points: number) =>
        `Gut hingeschaut: Dein Gebäude startet stabiler, und du erhältst ${points} Punkte für die Bauabnahme.`,
      fair: (points: number) =>
        `Solide: Die Stabilität bleibt, wie sie war, und du erhältst ${points} Punkt für die Bauabnahme.`,
      poor: () =>
        'Zu viel übersehen oder zu viel geglaubt: Dein Gebäude startet wackliger, und der Rundgang gibt keinen Punkt für die Bauabnahme.',
    } satisfies Record<TourGrade, (points: number) => string>,
    stability: (change: string) => `Stabilität ${change}`,
    yours: {
      risk: 'Deine Wahl: Ins Risikoregister',
      none: 'Deine Wahl: Kein Risiko',
      open: 'Nicht beurteilt, zählt als «Kein Risiko»',
    },
    truth: { risk: 'Das ist ein Risiko.', none: 'Das ist kein Risiko.' },
    verdict: { right: '✓ Richtig', wrong: '✗ Falsch' },
    drone: {
      gefunden: 'Die Drohne lag richtig: Sie hat dieses Risiko gefunden.',
      fehlalarm: 'Die Drohne lag falsch: Fehlalarm.',
      uebersehen: 'Die Drohne lag falsch: Sie hat dieses Risiko übersehen.',
      unauffaellig: 'Die Drohne lag richtig: Hier gab es nichts zu markieren.',
    } satisfies Record<TourType, string>,
    toSituations: 'Zum ersten Entscheid',
    /** One line in the evaluation of the level. */
    summary: (correct: number, total: number, points: number) =>
      `${correct} von ${total} Orten richtig beurteilt, ${points} ${points === 1 ? 'Punkt' : 'Punkte'} für die Bauabnahme.`,
  },

  theory: {
    progress: (i: number, n: number) => `Theorie ${i} von ${n}`,
    skip: 'Theorie überspringen',
    videoLoad: 'Video laden',
    videoHint:
      'Das Video wird von einem externen Anbieter geladen. Erst nach deinem Klick wird eine Verbindung aufgebaut.',
    videoTranscript: 'Kurzfassung',
    videoBlocked: 'Dieses Video kann nicht eingebettet werden.',
    videoDuration: (minutes: number) => `Dauer: rund ${minutes} min`,
  },

  situation: {
    progress: (i: number, n: number) => `Situation ${i} von ${n}`,
    draft: 'Entwurf',
    aiHeading: 'Ausgabe der AI',
    prompt: 'Prompt',
    answer: 'Antwort',
    optionsHeading: 'Was tust du?',
    toOptions: 'Was tust du? ↓',
    keyboardHint: 'Tipp: Mit den Tasten 1, 2 und 3 wählst du eine Option, mit Enter gehts weiter.',
  },

  feedback: {
    yourChoice: 'Deine Wahl',
    changes: 'Veränderung der Anzeigen',
    noChange: 'unverändert',
    collapse: 'Eine Anzeige ist auf null gefallen. Das Gebäude stürzt ein.',
    rejected: 'Das Gebäude steht, aber die Bauabnahme ist nicht bestanden.',
    toResult: 'Zur Auswertung',
  },

  result: {
    completed: 'Gebäude fertig',
    collapsed: 'Gebäude eingestürzt',
    siteClosed: 'Baustopp',
    completedLead: 'Das Projekt ist abgeschlossen. Dein Gebäude bleibt so in der Stadt stehen.',
    collapsedLead: (gauges: string) =>
      `Das Projekt ist gescheitert: ${gauges} ist auf null gefallen.`,
    rejected: 'Bauabnahme nicht bestanden',
    rejectedLead: (points: number, required: number, max: number) =>
      `Das Gebäude steht, aber zu viele Entscheide waren riskant oder nur vertretbar. Du hast ${points} von ${max} Punkten erreicht, nötig sind ${required}.`,
    rejectedCauses: 'Diese Entscheide haben Punkte gekostet',
    points: (points: number, max: number) => `${points} von ${max} Punkten`,
    causes: 'Diese Entscheide haben das Gebäude gekippt',
    causeLoss: (gauge: string, loss: number) => `${gauge} −${loss}`,
    finalGauges: 'Endstand',
    goals: 'Lernziele',
    decisions: 'Deine Entscheide',
    restart: 'Level neu starten',
    repeat: 'Level wiederholen',
    toCity: 'Zur Stadt',
    nextLevel: 'Nächstes Level',
  },

  sequence: {
    completed: 'Bauabnahme bestanden',
    rejected: 'Nicht abgenommen',
    collapsed: 'Baustopp',
    completedLead: 'Das Gebäude ist fertig.',
    rejectedLead: 'Das Gebäude steht, aber die Prüfung fand zu viele offene Risiken.',
    collapsedLead: 'Das Gebäude ist eingestürzt.',
    skip: 'Zur Auswertung',
  },

  goalStatus: {
    erreicht: 'Erreicht',
    'nicht-erreicht': 'Noch nicht erreicht',
    'nicht-geprueft': 'In diesem Durchgang nicht geprüft',
  } satisfies Record<GoalStatus, string>,

  menuScreen: {
    heading: 'Menü',
    abort: 'Level abbrechen und zur Stadt',
    reportHeading: 'Fehlerbericht',
    reportLead:
      'Etwas funktioniert nicht? Kopiere den Bericht und schick ihn der Gruppe. Er enthält technische Angaben und deinen Spielverlauf, aber keine persönlichen Daten. Er wird nie automatisch verschickt.',
    reportLabel: 'Inhalt des Fehlerberichts',
    copy: 'Fehlerbericht kopieren',
    copied: 'Der Bericht ist in der Zwischenablage.',
    copyFailed: 'Kopieren war nicht möglich. Markiere den Text im Feld und kopiere ihn von Hand.',
    resetHeading: 'Fortschritt',
    reset: 'Fortschritt löschen',
    version: (version: string, commit: string) => `Version ${version} (${commit})`,
    /** S-13: the legal page is a static file next to the game, see public/rechtliches.html. */
    legal: 'Rechtliches und Datenschutz',
    legalHref: './rechtliches.html',
  },

  confirmReset: {
    heading: 'Fortschritt wirklich löschen?',
    lead: 'Alle Gebäude, Sterne und die Spielzeit gehen verloren. Das lässt sich nicht rückgängig machen.',
    yes: 'Ja, alles löschen',
    no: 'Abbrechen',
  },

  notices: {
    invalid:
      'Dein gespeicherter Spielstand war beschädigt und konnte nicht gelesen werden. Das Spiel beginnt neu.',
    outdated:
      'Dein gespeicherter Spielstand stammt aus einer älteren Version. Das Spiel beginnt neu.',
    unavailable:
      'Dieser Browser erlaubt kein Speichern. Du kannst spielen, aber dein Fortschritt geht beim Schliessen verloren.',
    saveFailed:
      'Der Fortschritt konnte nicht gespeichert werden. Er geht beim Schliessen möglicherweise verloren.',
    migrated:
      'Das Spiel wurde erweitert. Dein angefangenes Level konnte nicht übernommen werden; abgeschlossene Level und Sterne sind erhalten.',
    staleRun:
      'Dein angefangenes Level passt nicht mehr zu den aktuellen Inhalten. Du startest es neu.',
    noWebgl:
      'Dein Gerät unterstützt die 3D-Ansicht nicht. Du spielst im Einfach-Modus ohne Grafik, alle Inhalte sind vorhanden.',
    resetDone: 'Dein Fortschritt wurde gelöscht.',
    resetFailed: 'Der Fortschritt konnte nicht gelöscht werden.',
  },

  debug: {
    heading: 'Debug',
    fps: 'Bildrate',
    drawCalls: 'Zeichenaufrufe',
    triangles: 'Dreiecke',
    quality: 'Qualitätsstufe',
    level: 'Level',
    seed: 'Seed',
    gauges: 'Anzeigen',
    jump: (n: number) => `Level ${n}`,
  },

  error: {
    heading: 'Da ist etwas schiefgelaufen',
    lead: 'Das Spiel ist auf einen Fehler gestossen. Dein Fortschritt ist gespeichert. Lade die Seite neu, um weiterzuspielen.',
    reload: 'Seite neu laden',
  },

  graphics: {
    prozess: {
      caption: 'Der Risikomanagement-Prozess',
      steps: ['Identifizieren', 'Bewerten', 'Massnahmen planen', 'Überwachen'],
    },
    risikomatrix: {
      caption: 'Risikomatrix: je weiter oben rechts, desto wichtiger',
      probability: 'Wahrscheinlichkeit',
      impact: 'Auswirkung',
      levels: ['tief', 'mittel', 'hoch'],
    },
    strategien: {
      caption: 'Vier Strategien im Umgang mit einem Risiko',
      items: [
        ['Vermeiden', 'Plan ändern, Risiko fällt weg'],
        ['Vermindern', 'Wahrscheinlichkeit oder Auswirkung senken'],
        ['Übertragen', 'Schaden trägt jemand anderes'],
        ['Akzeptieren', 'Bewusst in Kauf nehmen'],
      ],
    },
    register: {
      caption: 'So ist ein Eintrag im Risikoregister aufgebaut',
      rows: [
        ['Ursache', 'Warum kann es passieren?'],
        ['Ereignis', 'Was genau kann passieren?'],
        ['Auswirkung', 'Was bedeutet das für das Projekt?'],
        ['Bewertung', 'Wahrscheinlichkeit und Auswirkung'],
        ['Massnahme', 'Was tun wir, wer, bis wann?'],
      ],
    },
  },
  /**
   * Chapter 14: one project in five phases. The shared screens own the first part; each
   * phase owns the block under its name in `phases` and changes nothing else in this file.
   */
  project: {
    /** D-07: the phase bar says which phase runs, so the line above a title names the step only. */
    eyebrow: (title: string, step: string) => `${title} · ${step}`,
    /** D-06: the bar above the picture that says where the project stands. */
    phaseBar: {
      position: (n: number, total: number) => `Phase ${n} von ${total}`,
      title: (title: string) => `: ${title}`,
      finished: 'Projekt abgeschlossen',
    },
    start: {
      lead: 'Ein Projekt, fünf Phasen: Du führst dieses Projekt durch den ganzen Prozess des Risikomanagements. Dein Risikoregister begleitet dich von Anfang bis Schluss.',
      phasesHeading: 'Die fünf Phasen',
      begin: 'Projekt starten',
      resume: 'Weiterspielen',
      /** D-08: the start page is the signboard of the building site. */
      short:
        'Du führst ein Projekt durch das ganze Risikomanagement. Dein Turm zeigt, wie es steht.',
      more: 'Worum es geht',
      facts: {
        lead: 'Projektleitung',
        you: 'Du',
        course: 'Ablauf',
        phases: (count: number) => `${count} Phasen`,
      },
      tower:
        'Dein Turm wächst mit dem Projekt: Jede Phase setzt drei Stockwerke. Neigung, Risse und Warnschilder zeigen, wie es um Budget, Zeit und Stabilität steht. Fällt eine Anzeige auf null, stürzt der Turm ein, und die Phase beginnt neu.',
    },
    unavailable: {
      heading: 'Das Projekt ist noch nicht verfügbar',
      lead: 'Die Inhalte für das Projekt sind noch nicht vollständig oder noch nicht freigegeben.',
    },
    briefing: {
      goals: 'Das lernst du in dieser Phase',
      gauges: 'Budget, Zeit und Stabilität gelten für das ganze Projekt.',
      /** K-12: the values the phase starts with, after the tranche of the client (P-20). */
      startValues: (budget: number, zeit: number) =>
        `Du startest diese Phase mit Budget ${budget} und Zeit ${zeit}.`,
      acceptance: (percent: number) =>
        `Abnahme der Phase: Du brauchst ${percent} % der möglichen Punkte. Fällt eine Anzeige auf null, beginnt die Phase neu, nicht das Projekt.`,
      begin: 'Phase beginnen',
    },
    late: {
      heading: 'Das Team meldet nach',
      lead: 'Diese Risiken fehlen in deinem Register. Du kannst sie nachtragen, das kostet aber Zeit.',
      add: (cost: number) => `Nachtragen (Zeit −${cost})`,
      added: 'Nachgetragen',
      where: (place: string) => `Ort: ${place}`,
    },
    game: {
      name: (phase: number, game: string) => `Phase ${phase} · ${game}`,
    },
    result: {
      completed: 'Phase bestanden',
      completedLead:
        'Die Phase ist abgenommen. Register und Anzeigen gehen so in die nächste Phase.',
      collapsed: 'Abschnitt eingestürzt',
      collapsedLead: (gauges: string) =>
        `${gauges} ist auf null gefallen. Die Phase beginnt neu, mit dem Register und den Anzeigen vom Start der Phase.`,
      rejected: 'Abnahme nicht bestanden',
      rejectedLead: (points: number, required: number, max: number) =>
        `Du hast ${points} von ${max} Punkten erreicht, nötig sind ${required}. Die Phase beginnt neu.`,
      points: (points: number, max: number) => `${points} von ${max} Punkten`,
      finalGauges: 'Stand der Anzeigen',
      decisions: 'Deine Entscheide',
      next: 'Nächste Phase',
      /** D-09: the sign of a phase that was accepted says what follows. */
      nextUp: 'Als Nächstes',
      toEnd: 'Zum Schluss',
      retry: 'Phase neu beginnen',
    },
    final: {
      heading: 'Projekt abgeschlossen',
      /** D-09: the closing screen is the acceptance record of the site, with its stamp. */
      stamp: 'Abgenommen',
      lead: 'Du hast das Projekt durch alle fünf Phasen geführt. Hier siehst du, was aus jedem Risiko geworden ist.',
      stars: (n: number, max: number) => `${n} von ${max} Sternen`,
      phases: 'Die Phasen',
      phase: (n: number, title: string) => `Phase ${n}: ${title}`,
      attempts: (n: number) => (n === 1 ? 'im ersten Anlauf' : `${n} Anläufe`),
      playTime: 'Aktive Spielzeit',
      lifecycle: 'Lebenslauf der Risiken',
      falseEntries: 'Scheinrisiken, die du ins Register genommen hast',
      dismissed: (n: number) => `Scheinrisiken, die du zu Recht weggelassen hast: ${n}`,
      restart: 'Neues Projekt beginnen',
    },
    register: {
      open: 'Risikoregister',
      close: 'Register schliessen',
      heading: 'Dein Risikoregister',
      empty: 'Noch leer. In Phase 1 trägst du die ersten Risiken ein.',
      count: (n: number) => (n === 1 ? '1 Eintrag' : `${n} Einträge`),
      columns: {
        risk: 'Risiko',
        rating: 'Bewertung',
        measure: 'Massnahme',
        status: 'Status',
      },
      notRated: 'noch nicht bewertet',
      rating: (probability: string, impact: string) =>
        `Wahrscheinlichkeit ${probability}, Auswirkung ${impact}`,
      checked: 'im Team geprüft',
      unchecked: 'ungeprüft von der AI übernommen',
      own: 'selbst eingestuft',
      top: 'unter den wichtigsten',
      noMeasure: 'keine',
      apparent: 'Scheinrisiko',
    },
    levels: { tief: 'tief', mittel: 'mittel', hoch: 'hoch' } satisfies Record<Probability, string>,
    strategies: {
      vermeiden: 'Vermeiden',
      vermindern: 'Vermindern',
      uebertragen: 'Übertragen',
      akzeptieren: 'Akzeptieren',
    } satisfies Record<StrategyId, string>,
    status: { offen: 'offen', eingetreten: 'eingetreten', erledigt: 'erledigt' },
    origin: {
      erkundung: 'in Phase 1 gefunden',
      nachmeldung: 'vom Team nachgemeldet',
      ueberwachung: 'bei der Überwachung erkannt',
    },
    life: {
      finding: {
        gefunden: 'Gefunden',
        nachgemeldet: 'Nachgemeldet',
        'spaet-erkannt': 'Spät erkannt',
        uebersehen: 'Übersehen',
      },
      rating: { richtig: 'richtig bewertet', falsch: 'falsch bewertet', keine: 'nicht bewertet' },
      measure: {
        empfohlen: 'passende Massnahme',
        andere: 'andere Massnahme',
        keine: 'keine Massnahme',
      },
    },
    menu: {
      resetHeading: 'Projekt neu beginnen',
      resetLead:
        'Das laufende Projekt wird verworfen. Dein Fortschritt in den Leveln bleibt erhalten.',
      reset: 'Projekt verwerfen',
      confirmHeading: 'Projekt wirklich verwerfen?',
      confirmYes: 'Ja, verwerfen',
      confirmNo: 'Nein, zurück',
      classicHeading: 'Frühere Fassung',
      classicLead:
        'Das erste Spiel mit fünf Leveln bleibt erreichbar. Dein Projekt bleibt dabei gespeichert.',
      classicLink: 'Spiel mit fünf Leveln öffnen',
      /** Shown in the menu of the game of five levels; leads back to the project. */
      projectLink: 'Zum Projekt in fünf Phasen',
    },
    notices: {
      attemptDropped:
        'Deine angefangene Phase passt nicht mehr zu den aktuellen Inhalten. Sie beginnt neu, mit dem Register vom Start der Phase.',
      projectDropped:
        'Dein angefangenes Projekt passt nicht mehr zu den aktuellen Inhalten. Du beginnst es neu.',
    },
    placeholder: {
      note: 'Platzhalter: Die Spielart dieser Phase ist noch nicht gebaut. Mit «Weiter» trägt das Spiel ein, was du hier erarbeitet hättest.',
    },
    /** K-01, K-02: shared by the guided first move of every game. */
    guide: {
      help: 'Hilfe',
    },
    phases: {
      erkundung: {
        gameTitle: 'Erkundung',
        // K-01: the first move, in one sentence, and what the game is after.
        guide: {
          site: 'Tippe im Bild auf die markierte Stelle, um den Hinweis dort zu untersuchen.',
          overview: 'Wähle den markierten Ort und untersuche dort einen Hinweis.',
          place: 'Untersuche den markierten Hinweis.',
          goal: 'Ziel: Finde die echten Risiken und nimm sie ins Risikoregister auf.',
        },
        gameLead:
          'Du besuchst die Orte des Projekts, sammelst Hinweise und entscheidest, was ins Risikoregister kommt.',
        rules:
          'Du gehst Ort für Ort. Einen Hinweis untersuchen kostet einen Schritt, und die Schritte reichen nicht für alles. Pro Hinweis entscheidest du einmal und siehst sofort, ob es stimmt.',
        nextPlace: (name: string) => `Weiter zu: ${name}`,
        placesLeft: (n: number) =>
          n === 1
            ? '1 weiterer Ort ist noch nicht offen.'
            : `${n} weitere Orte sind noch nicht offen.`,
        answerBack: 'Weiter',
        steps: (left: number) => (left === 1 ? 'Noch 1 Schritt' : `Noch ${left} Schritte`),
        entries: (n: number) =>
          n === 1 ? '1 Eintrag im Risikoregister' : `${n} Einträge im Risikoregister`,
        buyStep: (cost: number) => `Zusatzschritt kaufen (kostet ${cost} Zeit)`,
        buyStepLeft: (n: number) => `Noch ${n} möglich.`,
        places: 'Orte',
        placeProgress: (seen: number, total: number) =>
          total === 0 ? 'keine Hinweise' : `${seen} von ${total} Hinweisen untersucht`,
        toOverview: 'Zur Übersicht',
        toPlace: (name: string) => `Zurück: ${name}`,
        clues: 'Hinweise an diesem Ort',
        noClues: 'An diesem Ort liegt in diesem Durchgang kein Hinweis.',
        kinds: {
          gespraech: 'Gespräch',
          dokument: 'Dokument',
          beobachtung: 'Beobachtung',
          ai: 'Auswertung der AI',
        },
        examine: 'Untersuchen (1 Schritt)',
        noSteps: 'Keine Schritte mehr',
        look: 'Ansehen',
        state: {
          unseen: 'noch nicht untersucht',
          open: 'untersucht, noch nicht entschieden',
          entered: 'im Risikoregister',
          dismissed: 'kein Risiko',
          adopted: 'ungeprüft von der AI übernommen',
          rejected: 'ungeprüft verworfen',
          fixed: 'stand schon im Risikoregister',
        },
        question:
          'Gehört das ins Risikoregister? Wenn ja: Mit welcher Formulierung? Dein Entscheid gilt.',
        enterAs: (wording: string) => `Aufnehmen als: «${wording}»`,
        dismiss: 'Kein Risiko',
        yourChoice: 'Dein Entscheid bisher',
        adoptedNote:
          'Diesen Punkt hast du ungeprüft von der AI übernommen. Entscheide hier, dann gilt er als geprüft.',
        fixedNote:
          'Dieses Risiko stand schon im Register. Hier gibt es nichts mehr zu entscheiden.',
        ai: {
          title: 'AI-Brainstorming',
          open: 'AI-Brainstorming',
          lead: 'Eine AI liefert dir in Sekunden eine Liste von Risiken für ein Portalprojekt. Sie kennt dein Projekt nur aus dem Auftrag.',
          start: (steps: number) =>
            steps === 1
              ? 'Brainstorming starten (1 Schritt)'
              : `Brainstorming starten (${steps} Schritte)`,
          result:
            'Die AI nennt fünf Risiken. Du kannst jeden Punkt ungeprüft übernehmen, verwerfen oder am Ort prüfen, indem du dort den Hinweis untersuchst.',
          notRun: 'noch nicht gestartet',
          done: (open: number) =>
            open === 0 ? 'alle Vorschläge entschieden' : `${open} Vorschläge offen`,
          place: (name: string) => `Ort: ${name}`,
          placeLocked: (name: string) => `Ort: ${name} (noch nicht offen)`,
          later: 'Erst nach dem ersten Ort',
          adopt: 'Ungeprüft übernehmen',
          reject: 'Verwerfen',
          adoptAll: 'Alle offenen übernehmen',
          seen: 'vor Ort untersucht',
        },
        site: {
          // K-04: the picture shows a drone over the site; the words stay those of the method.
          lead: 'Du gehst Ort für Ort. Die markierten Stellen im Bild sind die Hinweise des offenen Orts. Tippe eine an, um sie zu untersuchen; die Drohne fliegt hin. Jede Untersuchung kostet einen Schritt, und die Schritte reichen nicht für alle. Pro Hinweis entscheidest du einmal und siehst sofort, ob es stimmt.',
          place: (n: number, total: number, name: string) => `Ort ${n} von ${total}: ${name}`,
          empty:
            'Du hast keine Schritte mehr. Hinweise, die du schon untersucht hast, kannst du weiter ansehen und entscheiden.',
          entries: (n: number) => `Im Register: ${n}`,
          legend: 'Helle Markierung: offen. Grün: richtig entschieden. Rot: falsch entschieden.',
          legendAi:
            'Orange mit Ausrufezeichen: von der AI markiert. Hell: offen. Grün oder rot: am Hinweis entschieden. Dunkel mit Strich: ungeprüft übernommen oder verworfen.',
          aiList: (open: number) =>
            open === 0 ? 'Vorschläge der AI ansehen' : `Vorschläge der AI ansehen (${open} offen)`,
          finishHint: 'Nach dem Abschluss kannst du nichts mehr untersuchen.',
          list: 'Alle Hinweise als Liste',
          back: 'Zurück zur Übersicht',
          spot: (place: string, title: string) => `${place}: ${title}`,
        },
        finish: 'Erkundung abschliessen',
        finishHint: (steps: number, unseen: number) =>
          steps > 0 && unseen > 0
            ? `Du hast noch ${steps === 1 ? '1 Schritt' : `${steps} Schritte`}. Nach dem Abschluss kannst du nichts mehr untersuchen.`
            : 'Nach dem Abschluss kannst du nichts mehr untersuchen.',
        review: {
          title: 'Auswertung der Erkundung',
          points: (points: number, max: number) => `${points} von ${max} Punkten für die Abnahme`,
          found: (n: number) => `Echte Risiken im Register: ${n}`,
          apparent: (n: number) => `Scheinrisiken im Register: ${n}`,
          clean: (n: number) => `Sauber formuliert: ${n}`,
          unchecked: (n: number) => `Ungeprüft von der AI übernommen: ${n}`,
          unexamined: (n: number) =>
            n === 1
              ? '1 Hinweis hast du nicht untersucht. Ob dir dort etwas entgangen ist, zeigt sich später.'
              : `${n} Hinweise hast du nicht untersucht. Ob dir dort etwas entgangen ist, zeigt sich später.`,
          none: 'Du hast keinen Hinweis untersucht und nichts übernommen.',
          right: 'Richtig',
          wrong: 'Falsch',
          truth: { real: 'Das ist ein Risiko.', apparent: 'Das ist kein Risiko.' },
          yours: {
            entered: 'Du hast es ins Register genommen.',
            left: 'Du hast es nicht aufgenommen.',
          },
          risk: (cause: string, event: string, consequence: string) =>
            `Ursache: ${cause} Ereignis: ${event} Folge: ${consequence}`,
          cleanWording: 'Sauber formuliert: Ursache, Ereignis und Folge.',
          flawedWording: (wording: string, flaw: string) =>
            `Deine Formulierung «${wording}»: ${flaw}`,
          uncheckedWording:
            'Ungeprüft von der AI übernommen: ohne Ursache, Ereignis und Folge, und mit einem Vermerk im Register.',
        },
      },
      matrix: {
        gameTitle: 'Risikomatrix',
        guide: {
          hint: 'Lies die Karte und beantworte die zwei Fragen darunter.',
          goal: 'Ziel: Stufe jedes Risiko richtig ein. Jede falsch gesetzte Karte kostet Stabilität.',
        },
        gameLead:
          'Du stufst die Risiken aus deinem Register einzeln ein und wählst danach die fünf wichtigsten aus. Eine falsch gesetzte Karte bringt die Platte in Schieflage und kostet Stabilität: je weiter daneben, desto mehr. Fällt die Stabilität auf null, stürzt der Turm ein.',
        draft: 'Entwurf',
        rating: (probability: string, impact: string) =>
          `Wahrscheinlichkeit ${probability}, Auswirkung ${impact}`,
        // P-164: how the slab takes the card that was just set down.
        strain: {
          // P-164: what the tilt takes from the stability of the tower.
          cost: (points: number) => `Stabilität −${points}.`,
          level: [
            'Die Platte bleibt gerade.',
            'Die Platte neigt sich leicht.',
            'Die Platte neigt sich deutlich.',
            'Die Platte neigt sich stark.',
          ],
          // K-06: the same in few words, for the note in the picture.
          short: {
            level: [
              'Die Platte bleibt gerade',
              'Leichte Schieflage',
              'Deutliche Schieflage',
              'Starke Schieflage',
            ],
            probabilityHigh: 'Wahrscheinlichkeit zu hoch',
            probabilityLow: 'Wahrscheinlichkeit zu tief',
            impactHigh: 'Auswirkung zu hoch',
            impactLow: 'Auswirkung zu tief',
            join: (level: string, bias: readonly string[]) =>
              bias.length > 0 ? `${level}: ${bias.join(', ')} angesetzt.` : `${level}.`,
            // Before the card is set down the note says what is asked.
            open: (n: number) => `Wohin gehört Karte ${n}?`,
          },
          probabilityHigh: 'Du hast die Wahrscheinlichkeit zu hoch angesetzt.',
          probabilityLow: 'Du hast die Wahrscheinlichkeit zu tief angesetzt.',
          impactHigh: 'Du hast die Auswirkung zu hoch angesetzt.',
          impactLow: 'Du hast die Auswirkung zu tief angesetzt.',
        },
        slab: {
          // K-04: the picture shows crates on a slab; the words stay those of the matrix.
          lead: 'Die Platte im Bild ist die Risikomatrix, jede Kiste eines deiner Risiken. Grün vorne links ist tief, rot hinten rechts ist hoch. Liegt eine Kiste falsch, neigt sich die Platte.',
          hint: 'Statt die zwei Fragen zu beantworten, kannst du im Bild auf ein Feld tippen. Gesetzt wird die Karte erst mit «Karte setzen».',
          table: 'Matrix als Tabelle',
          // K-05: written on the two edges of the slab.
          probability: 'Wahrscheinlichkeit',
          impact: 'Auswirkung',
          strapHint: 'Tippe im Bild auf die Risiken, die du auswählst.',
          fieldLabel: (probability: string, impact: string) =>
            `Feld wählen: Wahrscheinlichkeit ${probability}, Auswirkung ${impact}`,
        },
        sort: {
          lead: 'Die Karten kommen einzeln. Auf jeder steht, was im Projekt dazu bekannt ist. Daraus liest du ab, wie wahrscheinlich das Risiko ist und wie schlimm es wäre. Nach jeder Karte siehst du, ob du richtig lagst.',
          aiLead:
            'Die AI schlägt für jede Karte ein Feld vor. Ein Teil davon ist falsch: Sie kennt die Tatsachen aus dem Projekt nicht.',
          checks: (left: number, cost: number) =>
            `Im Team prüfen: noch ${left} Mal möglich, kostet je ${cost} Punkte Zeit`,
          matrixHeading: 'Die Matrix',
          caption:
            'Zeilen: Wahrscheinlichkeit. Spalten: Auswirkung. Die Zahlen sind deine Karten, jede auf ihrem richtigen Feld.',
          corner: 'Wahrsch. / Auswirkung',
          chipLabel: (n: number, title: string, state: string) => `Karte ${n}: ${title}, ${state}`,
          chipState: {
            aimed: 'deine Antwort, noch nicht gesetzt',
            judged: 'eben gesetzt',
            decided: 'eingestuft',
            checked: 'im Team geprüft',
          },
          legend: 'Mit Haken: im Team geprüft. Gestrichelt: deine Antwort, noch nicht gesetzt.',
          cardOf: (n: number, total: number) => `Karte ${n} von ${total}`,
          factsHeading: 'Was im Projekt bekannt ist',
          factProbability: 'Zur Wahrscheinlichkeit:',
          factImpact: 'Zur Auswirkung:',
          aiHeading: 'Vorschlag der AI',
          questionProbability: 'Wahrscheinlichkeit: Wie wahrscheinlich ist es?',
          questionImpact: 'Auswirkung: Wie schlimm wäre es?',
          place: 'Karte setzen',
          placeHint: 'Beantworte beide Fragen, dann kannst du die Karte setzen.',
          accept: 'Vorschlag der AI übernehmen',
          check: (cost: number) => `Im Team prüfen (Zeit −${cost})`,
          next: 'Nächste Karte',
          finish: 'Weiter zur Auswahl',
        },
        // P-154: the answer right after a card is set down.
        answer: {
          heading: {
            richtig: 'Richtig eingestuft',
            knapp: 'Knapp daneben',
            daneben: 'Falsch eingestuft',
          },
          checked: 'Im Team geprüft',
          checkedNote: 'Das Team hat die Karte auf ihr richtiges Feld gesetzt.',
          yours: (rating: string) => `Deine Einstufung: ${rating}`,
          truth: (rating: string) => `Richtig ist: ${rating}`,
          same: (rating: string) => `Richtig ist: ${rating}`,
          noRisk:
            'Das ist kein Risiko. Die Karte gehört darum ins tiefste Feld und kann nicht zu den wichtigsten zählen.',
          teamHeading: 'Das sagt das Team',
          accepted: 'Du hast den Vorschlag der AI ungeprüft übernommen. Das steht nun im Register.',
          aiRight: 'Der Vorschlag der AI stimmte.',
          aiWrong: 'Der Vorschlag der AI war falsch.',
          points: (points: number, max: number) => `${points} von ${max} Punkten für diese Karte`,
          slide: 'Mit der nächsten Karte rutscht die Kiste auf ihr richtiges Feld.',
        },
        top: {
          heading: 'Die wichtigsten Risiken',
          lead: (n: number) =>
            n === 1
              ? 'Nur für das wichtigste Risiko gibt es in der nächsten Phase eine Massnahme. Wähle es aus.'
              : `Nur die ${n} wichtigsten Risiken bekommen in der nächsten Phase eine Massnahme. Wähle sie aus.`,
          hint: 'Am wichtigsten ist, was wahrscheinlich und zugleich schlimm ist: in der Matrix das Feld hoch und hoch und die Felder daneben.',
          count: (n: number, required: number) => `${n} von ${required} gewählt`,
          ranked: 'Die obersten der Matrix wählen',
          picked: 'gewählt',
          noRisk: 'kein Risiko, nicht wählbar',
          finish: 'Auswahl abschliessen',
        },
        review: {
          heading: 'Auflösung',
          lead: 'So gut hast du eingestuft und ausgewählt. Bei jeder Karte steht, wo du sie eingestuft hast und wo sie hingehört.',
          // P-158: «deine Einstufung → richtig wäre».
          yours: (rating: string) => `Deine Einstufung: ${rating}`,
          truth: (rating: string) => `richtig wäre: ${rating}`,
          same: (rating: string) => `Deine Einstufung stimmt: ${rating}`,
          arrow: '→',
          cardNumber: (n: number) => `Karte ${n}`,
          points: (points: number, max: number) => `${points} von ${max} Punkten`,
          verdict: {
            richtig: 'richtig eingestuft',
            knapp: 'knapp daneben',
            daneben: 'falsch eingestuft',
          },
          aiRight: 'Der Vorschlag der AI stimmte.',
          aiWrong: 'Der Vorschlag der AI war falsch.',
          pickRight: 'Gewählt, und es gehört zu den wichtigsten.',
          pickWrong: 'Gewählt, gehört aber nicht zu den wichtigsten.',
          pickMissed: 'Nicht gewählt, gehört aber zu den wichtigsten.',
          noRisk: 'Kein Risiko: vom Team erkannt.',
        },
      },
      massnahmen: {
        gameTitle: 'Planen und Zeitraffer',
        guide: {
          risk: 'Wähle für dieses Risiko eine der vier Strategien.',
          goal: 'Ziel: Jedes wichtige Risiko hat eine passende Strategie, und dir bleibt eine Reserve.',
        },
        gameLead:
          'Du wählst für die wichtigsten Risiken eine Strategie und siehst im Zeitraffer, was eintritt.',
        cost: (budget: number, zeit: number) => {
          const parts = [budget > 0 ? `Budget −${budget}` : '', zeit > 0 ? `Zeit −${zeit}` : ''];
          return parts.filter(Boolean).join(', ') || 'nichts';
        },
        costs: (text: string) => `Kostet: ${text}`,
        notRated: 'Deine Bewertung: noch nicht bewertet',
        rated: (probability: string, impact: string) =>
          `Deine Bewertung: Wahrscheinlichkeit ${probability}, Auswirkung ${impact}`,
        wording: { ursache: 'Ursache', ereignis: 'Ereignis', folge: 'Folge' },
        effect: {
          vermeiden: 'Wirkung: Das Risiko fällt weg.',
          vermindern: 'Wirkung: Jeder Schaden fällt eine Stufe kleiner aus.',
          uebertragen: 'Wirkung: Den Schaden am Budget trägt jemand anderes.',
          akzeptieren: 'Wirkung: keine. Tritt das Risiko ein, trifft es dich voll.',
        } satisfies Record<StrategyId, string>,
        proposal: {
          lead: 'Für jedes Risiko schlägt die AI eine Strategie vor und schätzt deren Kosten. Ihr Vorschlag ist an der Strategie markiert. Die Schätzung der AI kann falsch sein; es gelten die Kosten, die bei der Strategie stehen.',
          badge: (estimate: string) => `Vorschlag der AI, von ihr geschätzt: ${estimate}`,
          strategy: (name: string) => `Die AI schlägt vor: ${name}`,
          estimate: (text: string) => `Kostenschätzung der AI: ${text}`,
          adopt: 'Für alle offenen Risiken den Vorschlag der AI übernehmen',
          adoptHint:
            'Übernommene Massnahmen kannst du danach einzeln ändern. Was du ungeprüft lässt, wird im Register vermerkt.',
        },
        risk: {
          progress: (i: number, n: number) => `Risiko ${i} von ${n}`,
          question: 'Welche Strategie wählst du?',
          aiHeading: 'Vorschlag der AI',
          chosen: 'gewählt',
          planned: (text: string) => `Bisher verplant: ${text}`,
          available: (budget: number, zeit: number) =>
            `Zu Beginn verfügbar: Budget ${budget}, Zeit ${zeit}`,
        },
        overview: {
          heading: 'Dein Massnahmenplan',
          lead: 'Prüfe den Plan. Bezahlt wird beim Start des Zeitraffers aus Budget und Zeit; was übrig bleibt, ist deine Reserve für alles, was trotzdem eintritt.',
          empty:
            'In deinem Register ist kein Risiko als wichtig markiert. Es gibt nichts zu planen: Was im Zeitraffer eintritt, trifft dich ohne Massnahme.',
          fromAi: 'von der AI übernommen, ungeprüft',
          change: 'Ändern',
          changeLabel: (title: string) => `Massnahme ändern für: ${title}`,
          total: (text: string) => `Kosten des Plans: ${text}`,
          reserve: (budget: number, zeit: number) =>
            `Reserve nach dem Start: Budget ${budget}, Zeit ${zeit}`,
          tooDear: (gauge: string) =>
            `Der Plan braucht dein ganzes ${gauge} auf. Ohne Reserve kannst du nicht starten: Ändere eine Massnahme.`,
          launch: 'Zeitraffer starten',
        },
        lapse: {
          heading: (section: number, total: number) =>
            `Zeitraffer: Abschnitt ${section} von ${total}`,
          ready: 'Der Plan steht',
          readyLead: (text: string, sections: number) =>
            `Deine Massnahmen sind bezahlt (${text}). Jetzt läuft das Projekt in ${sections} Abschnitten weiter, und es zeigt sich, welche Risiken eintreten.`,
          section: (n: number) => `Abschnitt ${n}`,
          quiet: 'Ruhig. Kein Risiko tritt ein.',
          occurs: (title: string) => `«${title}» tritt ein.`,
          avoided: (title: string) =>
            `«${title}» wäre jetzt eingetreten. Deine Massnahme hat das Risiko beseitigt.`,
          notInRegister: (damage: string) =>
            `Das Risiko stand nicht in deinem Register und trifft dich unvorbereitet: ${damage}.`,
          noMeasure: (damage: string) =>
            `Es stand im Register, aber nicht unter den wichtigsten, und hatte keine Massnahme: ${damage}.`,
          accepted: (damage: string) =>
            `Du hast es akzeptiert und trägst den vollen Schaden: ${damage}.`,
          softened: (strategy: string, damage: string, full: string) =>
            `Deine Massnahme (${strategy}) dämpft den Schaden: ${damage} statt ${full}.`,
          absorbed: (strategy: string, full: string) =>
            `Deine Massnahme (${strategy}) fängt den Schaden ganz ab (sonst ${full}).`,
          noRelief: (strategy: string, damage: string) =>
            `Deine Massnahme (${strategy}) hilft bei diesem Schaden nicht: ${damage}.`,
          next: 'Nächster Abschnitt',
          toReview: 'Zur Bilanz',
        },
        // P-213, P-215: the same game told on the building site.
        site: {
          // K-04: the picture shows building parts and a storm; the words stay those of the plan.
          proposalLead:
            'Für jedes Risiko schlägt die AI eine Strategie vor und schätzt deren Kosten. Ihr Vorschlag ist an der Strategie markiert. Die Schätzung der AI kann falsch sein; es gelten die Kosten, die bei der Strategie stehen. Im Bild steht jede Strategie als Bauteil am Gebäude, und der Zeitraffer zieht als Sturm darüber.',
          parts:
            'Im Bild: Vermeiden ist ein Umbau, Vermindern ein Stützgerüst, Übertragen ein Versicherungsschild, Akzeptieren ein leerer Platz mit Fähnchen.',
          more: 'Formulierung, deine Bewertung und Vorschlag der AI',
          reserve: 'Reserve nach dem Start des Zeitraffers',
          overviewLead:
            'Dein Plan steht am Gebäude. Tippe im Bild eine Massnahme an, um sie zu ändern. Bezahlt wird beim Start des Zeitraffers; was übrig bleibt, ist deine Reserve für alles, was trotzdem eintritt.',
          readyLead: (text: string, sections: number) =>
            `Deine Massnahmen sind bezahlt (${text}). Jetzt läuft das Projekt in ${sections} Abschnitten weiter; im Bild zieht dazu ein Sturm durch.`,
          earlier: 'Alle Abschnitte bisher',
        },
        review: {
          heading: 'Bilanz deines Plans',
          lead: 'Bewertet wird, ob die Strategie zum Risiko passte, nicht ob du Glück hattest.',
          timeline: 'Was im Zeitraffer geschah',
          measures: 'Deine Massnahmen',
          none: 'Du hattest keine Massnahmen geplant.',
          verdict: {
            gut: 'Gut entschieden',
            pech: 'Gut entschieden, trotzdem Pech',
            glueck: 'Glück gehabt',
            vorsorge: 'Hier hat die Vorsorge gefehlt',
            teuer: 'Sicher, aber teuer',
            'schein-gut': 'Zu Recht nichts ausgegeben',
            'schein-teuer': 'Geld für ein Scheinrisiko',
          },
          apparent: 'Das war kein Risiko.',
          chosen: (strategy: string) => `Deine Strategie: ${strategy}`,
          recommended: (strategy: string) => `Empfohlen war: ${strategy}`,
          unchecked:
            'Du hast den Vorschlag der AI ungeprüft übernommen. Das ist im Register vermerkt.',
          aiCost: (estimated: string, actual: string) =>
            `Die AI schätzte die Kosten auf ${estimated}. Tatsächlich bezahlt: ${actual}.`,
          points: (points: number, max: number) => `${points} von ${max} Punkten für den Plan`,
        },
      },
      leitstand: {
        gameTitle: 'Überwachung',
        guide: {
          site: 'Tippe im Bild auf die markierte Meldung, um sie zu prüfen.',
          list: 'Wähle bei der markierten Meldung «Prüfen».',
          goal: 'Ziel: Erkenne echte Abweichungen und eskaliere, sobald die Schwelle überschritten ist.',
        },
        gameLead:
          'Du überwachst das Projekt über sechs Wochen und entscheidest, welche Meldungen du prüfst.',
        weekTitle: (week: number, weeks: number) =>
          `Risiken überwachen: Woche ${week} von ${weeks}`,
        weekLead:
          'Du kannst nicht alles prüfen. Wähle, wo du nachschaust, und entscheide nach dem Befund: unter der Schwelle beobachten, über der Schwelle eskalieren.',
        checksLeft: (n: number) =>
          n === 1 ? 'Noch 1 Prüfung in dieser Woche' : `Noch ${n} Prüfungen in dieser Woche`,
        reportsHeading: 'Meldungen dieser Woche',
        sources: { kennzahl: 'Kennzahl', ai: 'Warnung der AI', team: 'Hinweis aus dem Team' },
        // P-265 to P-267: the same game told on the building.
        site: {
          // K-04: the picture shows signs on the building; the words stay those of the reports.
          lead: 'Jede Meldung der Woche zeigt sich im Bild als Zeichen am Gebäude: eine Kennzahl als flackernde Lampe, eine Warnung der AI als Sirene, ein Hinweis aus dem Team als Haarriss. Du kannst pro Woche zwei Meldungen prüfen: Tippe ein Zeichen an oder wähle «Prüfen». Was echt ist, wächst von Woche zu Woche; ein Fehlalarm ist nach einer Woche weg.',
          numbered: (n: number, source: string) => `Meldung ${n}: ${source}`,
          again: (weeks: number) => `Seit ${weeks} Wochen zeigt sich an dieser Stelle etwas.`,
        },
        check: 'Prüfen',
        unchecked: 'Nicht geprüft',
        finding: 'Befund',
        watchedBefore: 'Du beobachtest das: Der Befund liegt ohne Prüfung vor.',
        // K-10: the mark of a report that comes from a watch.
        watchedSince: (week: number) => `Beobachtet seit Woche ${week}`,
        // K-08: what the check found, in the terms of the rule for the decision.
        labels: {
          fehlalarm: 'Fehlalarm',
          unter: 'Schwelle noch nicht erreicht',
          ueber: 'Schwelle überschritten',
          akut: 'Schwelle überschritten, akut',
        },
        // K-09: one line below each button says what it does and costs.
        explain: {
          nichts: 'Die Meldung ist für dich erledigt. Kostet nichts.',
          beobachten: (cost: number) =>
            `Kommt nächste Woche wieder, schon geprüft. Kostet ${cost} Zeit.`,
          eskalieren: (cost: string) => `Löst eine Massnahme aus. Kostet: ${cost}.`,
          noCost: 'nichts',
        },
        draft: 'Entwurf',
        actions: {
          nichts: 'Nichts tun',
          beobachten: (cost: number) => `Beobachten (Zeit −${cost})`,
          eskalieren: 'Eskalieren',
        },
        decided: {
          nichts: 'Entscheid: nichts tun',
          beobachten: 'Entscheid: beobachten',
          eskalieren: 'Entscheid: eskaliert',
        },
        /** By what the check found (false alarm, early sign, threshold, acute) and the decision. */
        feedback: {
          fehlalarm: {
            nichts: 'Richtig: ein Fehlalarm. Nichts zu tun.',
            beobachten: 'Das war ein Fehlalarm. Beobachten schadet nicht, kostet aber Zeit.',
            eskalieren:
              'Das war ein Fehlalarm. Die Eskalation hat Zeit und Geld gekostet und nichts gelöst.',
          },
          frueh: {
            nichts:
              'Ein Frühzeichen: Die Schwelle ist noch nicht erreicht, aber der Wert bewegt sich. Ohne Beobachtung musst du nächste Woche neu prüfen.',
            beobachten:
              'Richtig: ein Frühzeichen unter der Schwelle. Du behältst es im Auge und siehst den nächsten Befund ohne Prüfung.',
            eskalieren:
              'Gelöst, aber verfrüht: Die Schwelle war noch nicht erreicht. Du hast den Steuerungsausschuss früher gebunden als nötig.',
          },
          schwelle: {
            nichts:
              'Die Schwelle ist überschritten, und du tust nichts. Die Abweichung wächst weiter.',
            beobachten:
              'Die Schwelle ist überschritten. Beobachten reicht nicht mehr: Nächste Woche wird es teuer.',
            eskalieren:
              'Richtig: Die Schwelle ist überschritten, du eskalierst rechtzeitig. Das kostet wenig.',
          },
          akut: {
            nichts: 'Die Lage ist akut, und du tust nichts. Das Risiko tritt Ende Woche ein.',
            beobachten:
              'Die Lage ist akut. Beobachten hilft nicht mehr: Das Risiko tritt Ende Woche ein.',
            eskalieren:
              'Spät, aber nötig: Ein Teil des Schadens ist schon da. Früher wäre es billiger gewesen.',
          },
        },
        concerns: (title: string) => `Betrifft das Risiko «${title}».`,
        newEntry: (title: string) => `Neu im Register: «${title}» (in der Überwachung erkannt).`,
        occurredHeading: 'Letzte Woche eingetreten',
        occurred: (title: string) => `«${title}» ist eingetreten. Der Schaden trifft das Projekt.`,
        endWeek: 'Woche abschliessen',
        lastWeek: 'Letzte Woche abschliessen',
        decideFirst: 'Entscheide zuerst bei jeder geprüften Meldung.',
        summaryTitle: 'Überwachung: Bilanz',
        summaryLead:
          'Sechs Wochen sind vorbei. Was offen blieb, ist eingetreten. So sind die Abweichungen ausgegangen:',
        outcomes: {
          offen: 'offen',
          verfrueht: 'verfrüht eskaliert',
          rechtzeitig: 'rechtzeitig eskaliert',
          spaet: 'spät eskaliert, teilweise eingetreten',
          eingetreten: 'eingetreten',
        },
        outcomePoints: (points: number, max: number) => `${points} von ${max} Punkten`,
        silent: 'Diese Abweichung hat die AI nie gemeldet.',
        noCases: 'In diesem Durchgang gab es keine Abweichung.',
        falseEscalations: (n: number) =>
          n === 1 ? '1 Fehlalarm eskaliert' : `${n} Fehlalarme eskaliert`,
        summaryPoints: (points: number, max: number) => `Überwachung: ${points} von ${max} Punkten`,
      },
      untersuchung: {
        gameTitle: 'Untersuchung',
        guide: {
          brief: 'Öffne das Dossier.',
          evidence: 'Wähle den Befund, der zu diesem Beweisstück passt.',
          goal: 'Ziel: Ordne jedes Beweisstück richtig ein und benenne am Schluss die Hauptursache.',
        },
        gameLead:
          'Du prüfst die Beweisstücke eines gescheiterten Nachbarprojekts und benennst die Hauptursache.',
        draft: 'Entwurf',
        // P-310, P-312: the same game told as an inspection of the neighbouring building.
        site: {
          // K-04: the picture shows an annex and a hammer; the words stay those of the file.
          lead: 'Der Nebenbau im Bild ist das gescheiterte Nachbarprojekt, jedes Bauteil eines seiner Beweisstücke. Du ordnest sie einzeln ein: Was in Ordnung ist, bleibt stehen. Was du zu Recht beanstandest, bröckelt.',
          hint: 'Tippe das markierte Bauteil im Bild an, um dieses Beweisstück nachzuprüfen.',
          spot: (title: string) => `Nachprüfen: ${title}`,
        },
        brief: {
          caseLabel: 'Der Fall',
          task: (pieces: number) =>
            `Im Dossier liegen ${pieces} Beweisstücke: Prompts, Antworten der AI, Protokolle und Nachrichten. Ordne jedes einem Befund zu. Am Schluss benennst du die Hauptursache.`,
          verdictsHeading: 'Die vier Befunde',
          checks: (checks: number, cost: number) =>
            `Bist du unsicher, kannst du ein Beweisstück nachprüfen lassen. Das geht ${checks}-mal und kostet jedes Mal ${cost} Punkte Zeit.`,
          open: 'Dossier öffnen',
        },
        verdicts: {
          halluzination: 'Halluzination',
          datenschutz: 'Datenschutzverstoss',
          verantwortung: 'Fehlende Verantwortung',
          in_ordnung: 'In Ordnung',
        },
        verdictHints: {
          halluzination: 'Die AI behauptet etwas, das nicht stimmt oder das es nicht gibt.',
          datenschutz: 'Vertrauliche Daten oder Personendaten gelangen an ein fremdes Werkzeug.',
          verantwortung: 'Niemand prüft, entscheidet oder steht für das Ergebnis ein.',
          in_ordnung: 'Hier wurde sauber gearbeitet, mit oder ohne AI.',
        },
        kinds: {
          prompt: 'Prompt',
          antwort: 'Antwort der AI',
          protokoll: 'Protokoll',
          nachricht: 'Nachricht',
          dokument: 'Dokument',
        },
        evidence: {
          progress: (n: number, total: number) => `Beweisstück ${n} von ${total}`,
          check: (cost: number, left: number) =>
            `Nachprüfen (kostet ${cost} Zeit, noch ${left}-mal möglich)`,
          checkUsedUp: 'Nachprüfen (aufgebraucht)',
          checkDone: 'Nachgeprüft',
          checkResult: 'Ergebnis der Prüfung',
          verdictHeading: 'Dein Befund',
          keyboardHint: 'Tipp: Mit den Tasten 1 bis 4 wählst du den Befund.',
        },
        verdict: {
          right: 'Richtig eingeordnet',
          wrongKind: 'Problem erkannt, aber falsch benannt',
          wrong: 'Falsch eingeordnet',
          yours: 'Dein Befund',
          truth: 'Zutreffend',
          points: (points: number, max: number) =>
            points === 1 ? `1 von ${max} Punkten` : `${points} von ${max} Punkten`,
          cost: (points: number) =>
            `Ein falscher Befund im Gutachten kostet Vertrauen: Stabilität ${points}.`,
          checked: 'Du hast dieses Beweisstück nachgeprüft.',
          next: 'Nächstes Beweisstück',
          toCause: 'Zur Hauptursache',
        },
        cause: {
          heading: 'Was war die Hauptursache?',
          lead: 'Du hast alle Beweisstücke eingeordnet. Was hat das Nachbarprojekt im Kern scheitern lassen?',
          summaryHeading: 'Das Dossier im Überblick',
          summaryMark: { right: 'richtig', wrongKind: 'teilweise', wrong: 'falsch' },
          optionsHeading: 'Deine Antwort',
          keyboardHint: 'Tipp: Mit den Zifferntasten wählst du eine Antwort.',
        },
        causeResult: {
          gut: 'Die Hauptursache getroffen',
          vertretbar: 'Ein Teil der Wahrheit',
          riskant: 'Am Kern vorbei',
          yours: 'Deine Antwort',
          truth: 'Die Hauptursache',
          cost: (points: number) =>
            `Ein Gutachten, das die Ursache verfehlt, kostet Vertrauen: Stabilität ${points}.`,
          next: 'Zum eigenen Register',
        },
        report: {
          heading: 'Der Blick auf dein eigenes Register',
          lead: 'Dieselben Muster können auch in deinem Projekt stecken. Das Gutachten prüft darum zum Schluss dein Risikoregister.',
          score: (points: number, max: number) => `Dein Gutachten: ${points} von ${max} Punkten.`,
          empty:
            'Dein Register ist leer. Es gibt nichts zu prüfen, aber auch nichts, worauf dein Projekt sich stützen könnte.',
          aiUnchecked: 'Einträge, die auf einer ungeprüften Angabe der AI beruhen',
          uncheckedRatings: 'Bewertungen, die ungeprüft von der AI übernommen wurden',
          apparent: 'Einträge, die gar kein Risiko sind',
          none: 'Keine gefunden.',
          clean:
            'In deinem Register findet das Gutachten keines dieser Muster. Du hast geprüft, bevor du übernommen hast.',
          found: (n: number) =>
            n === 1
              ? 'Das Gutachten findet in deinem Register 1 Stelle, die zu diesen Mustern passt. Am Register ändert sich nichts; im Lebenslauf der Risiken am Schluss siehst du, was daraus wurde.'
              : `Das Gutachten findet in deinem Register ${n} Stellen, die zu diesen Mustern passen. Am Register ändert sich nichts; im Lebenslauf der Risiken am Schluss siehst du, was daraus wurde.`,
          close: 'Gutachten abschliessen',
        },
      },
    },
  },
} as const;
