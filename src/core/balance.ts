/**
 * Every number that shapes the balance lives here and nowhere else (CLAUDE.md, rule 5).
 * Values are starting points from REQUIREMENTS.md chapter 4.2 and are meant to be tuned.
 */
export const BALANCE = {
  gauge: {
    min: 0,
    max: 100,
    start: 76,
    /** Below this a gauge counts as critical: the label says so and the site shows a warning sign. */
    criticalBelow: 30,
    /** From here a gauge is comfortable (green); between the two marks it is tight (D-06). */
    comfortableFrom: 50,
  },

  /** F-203: content states step sizes, this table turns them into points. */
  effectPoints: { klein: 6, mittel: 14, gross: 26 },

  /** F-603: points per rating, basis for stars and learning goals. */
  ratingPoints: { gut: 2, vertretbar: 1, riskant: 0 },

  /**
   * F-211, M-26: a building that still stands is only accepted if this share of the possible
   * points was reached, rounded to the nearest whole point. This is what stops blind clicking
   * from passing a level. The share gives 11 of 16 points for a level of decisions alone and
   * grows with the points of the site tour and of the events.
   */
  acceptance: { minScoreRatio: 0.69 },

  /** F-603: an accepted level always earns one star; these bars earn the second and third. */
  stars: {
    three: { minScoreRatio: 0.9, minGauge: 10 },
    two: { minScoreRatio: 0.8, minGauge: 5 },
  },

  /**
   * What `npm run simulate:balance` demands of every level (F-907, F-909, F-910).
   * Careful play must be rewarded with a building that stands straight, careless play must fail.
   */
  checks: {
    /** F-909: how often a player who picks at random may pass a level, at most. */
    maxRandomPassRate: 0.2,
    randomRuns: 5000,
    randomSeed: 20261123,
    /** Only good options: every gauge ends at least here ... */
    goodMinGauge: 40,
    /** ... and the building leans at most this share of the maximum. */
    goodMaxTilt: 0.1,
    /** Only risky options: the building has collapsed by this decision at the latest. */
    riskyCollapseBy: 5,
    /** Random choice: share of runs that must end in a collapse or a failed inspection. */
    randomFailMin: 0.6,
    randomFailMax: 0.9,
    /**
     * M-29: what a level with events must hold, measured over seeded runs with good decisions
     * (brief of update 3, section 5). No single strategy may be right every time.
     */
    events: {
      runs: 5000,
      seed: 20261124,
      /** Recommended strategies, every event happening: no gauge ends below this. */
      recommendedMinGauge: 30,
      /** Accepting everything: at least this share of runs collapses or fails the inspection. */
      acceptFailMin: 0.4,
      /** Avoiding everything: time ends below this value in at least this share of runs. */
      avoidTimeBelow: 20,
      avoidShareMin: 0.5,
      /** Mitigating or transferring everything: budget ends below this value in at least this share. */
      lowBudgetBelow: 30,
      lowBudgetShareMin: 0.5,
    },
  },

  /** F-602: share of the possible rating points needed for a learning goal to count as reached. */
  goalReachedRatio: 0.75,

  /**
   * M-10 to M-13: the site tour. Eight places per run: three real risks the AI drone found,
   * two false alarms, two real risks it missed, one place that is no risk and not marked.
   */
  tour: {
    draw: { gefunden: 3, fehlalarm: 2, uebersehen: 2, unauffaellig: 1 },
    /** Correct judgements needed for the better outcomes. */
    goodFrom: 7,
    fairFrom: 5,
    /** Points for the final inspection: good, fair, poor. */
    points: { good: 2, fair: 1, poor: 0 },
    /** M-13: what the tour does to the stability the building starts with. */
    stability: { good: '+klein', fair: '0', poor: '-klein' },
  },

  /** M-20 to M-28: events and the four strategies. */
  events: {
    /** After which decisions an event is announced. */
    afterDecisions: [2, 4, 6],
    probability: { tief: 0.2, mittel: 0.4, hoch: 0.6 },
    /** What «Im Team prüfen» costs, in points of time. */
    verifyCostTime: 3,
    /** Points for a recommended strategy, whatever the outcome. */
    recommendedPoints: 1,
  },

  /**
   * Chapter 14: one project in five phases. The shared rules own the first block; each
   * phase owns the block under its name in `phases` and changes nothing else in this file.
   */
  project: {
    /** P-12: how many real and how many apparent risks a run draws from the pool. */
    draw: { echt: 10, schein: 4 },
    /** P-34: only this many risks of the register get a measure. */
    topRisks: 5,
    /**
     * P-20: what the client releases at the start of every phase after the first. More time
     * than budget, because every phase spends time (steps, checks, good decisions) and only
     * phases 3 and 4 spend budget (P-71).
     */
    tranche: { budget: 12, zeit: 24 },
    /** P-21: no phase starts with a gauge below this, so that none starts beyond saving. */
    phaseStartFloor: 30,
    /** P-23: the team reports risks the player missed, at the start of these phases. */
    lateReport: { phases: [2, 3], maxRisks: 2, costTime: 4 },
    /** P-22: a phase that is played again draws its situations and its game anew. */
    retryDrawsAnew: true,
    /**
     * P-70: the game of a phase sets one floor of the tower, before the floors of its
     * situations. How the floor looks follows the share of the game's points.
     */
    gameFloor: { goodFrom: 0.85, fairFrom: 0.6 },
    /** What `npm run simulate:balance` plays: whole projects per way of playing. */
    checks: {
      runs: 300,
      seed: 20261129,
      maxRetries: 3,
      /** P-71: careful play ends no phase with a gauge below this ... */
      carefulMinPhaseGauge: 20,
      /** ... and the project with none below this, so its tower never ends in the critical range. */
      carefulMinEndGauge: 30,
      /**
       * P-71: «gemischt» plays this share of its moves carefully and the rest middling. Such a
       * player must reach the end of the project in at least `mixedFinishMin` of the runs.
       */
      mixedCarefulShare: 0.8,
      mixedFinishMin: 0.9,
    },
    /** Starting values from the concept. Each block belongs to the thread of its phase. */
    phases: {
      /** Phase 1 (P-101 to P-107): steps to spend on 14 clues at five places and the AI's list. */
      erkundung: {
        /** Examining a clue costs one step. */
        steps: 12,
        /** More steps can be bought with time, as long as time stays above zero. */
        extraSteps: { max: 2, costTime: 5 },
        /** The brainstorming of the AI: its price, and how many real and apparent risks it lists. */
        brainstorm: { costSteps: 1, echt: 3, schein: 2 },
        /** Points for the acceptance, highest bar first. */
        points: {
          /** Real risks in the register. */
          found: [
            { from: 8, points: 3 },
            { from: 6, points: 2 },
            { from: 4, points: 1 },
          ],
          /** No apparent risk in the register; counts only with this many real ones. */
          sorted: { minFound: 4, points: 1 },
          /** Real risks worded cleanly. */
          clean: [
            { from: 6, points: 2 },
            { from: 3, points: 1 },
          ],
        },
      },
      /** Phase 2: how often the team can check a card the AI has sorted. */
      matrix: {
        teamChecks: 4,
        /** P-153: what one check by the team costs, in points of time. */
        checkCostTime: 3,
        /** P-157: a card on its true field, on a field next to it, and a right pick. */
        points: { exact: 2, near: 1, top: 1 },
        /**
         * P-164: from how many steps between a crate and its true field the slab tilts a
         * little, clearly and badly when that crate is set down.
         */
        strain: [1, 2, 3],
        /** P-164: what a card set down wrongly costs in stability, by the level of the tilt. */
        strainCost: [5, 10, 20],
      },
      /** Phase 3 (P-200 ff.): a plan of measures, then the project in fast motion. */
      massnahmen: {
        /** P-205: sections of the project the time-lapse runs through. */
        sections: 6,
        /**
         * P-205: how many risks of the run happen in the time-lapse. A fixed number, so that
         * luck decides which risks strike and not how many: a careful plan stays winnable.
         */
        occurrences: 4,
        /** P-205: how much more likely a risk is drawn to happen, by its true probability. */
        weight: { tief: 1, mittel: 3, hoch: 6 },
        /**
         * P-206: what a risk that happens takes from a gauge, by the step of its damage. Less
         * than a decision of the same step (`effectPoints`), because several risks strike in a row.
         */
        damagePoints: { klein: 4, mittel: 9, gross: 16 },
        /** P-203: what a measure costs in points of budget or time, by the step in the content. */
        costPoints: { klein: 2, mittel: 4, gross: 7 },
        /**
         * P-209: points per risk with a measure. The recommended strategy counts in full,
         * another active one half; an apparent risk is at best left alone.
         */
        points: { recommended: 2, partial: 1, apparentAccepted: 1 },
      },
      /** Phase 4 (P-250 to P-264): the control room. */
      leitstand: {
        weeks: 6,
        checksPerWeek: 2,
        /** P-251: every week shows this many reports, drawn per week from the seed. */
        reportsPerWeek: { min: 3, max: 4 },
        /** P-252: real deviations per run, and when they may begin. */
        deviations: 4,
        /** P-254: so many of them the AI never reports, so that reading the AI alone cannot pass. */
        silentDeviations: 2,
        lastStartWeek: 5,
        maxStartsPerWeek: 2,
        /** P-253: a deviation shows for this many weeks (early sign, threshold, acute), then it happens. */
        stages: 3,
        /** P-255: watching takes a little time every time. */
        watchCost: { zeit: -1 },
        /** P-256: what escalating costs, by what was escalated. */
        escalation: {
          early: { zeit: -5 },
          timely: { budget: -3, zeit: -2 },
          falseAlarm: { budget: -3, zeit: -5 },
        },
        /** P-256: escalating an acute deviation still costs this share of the risk's damage. */
        lateDamageShare: 0.4,
        /** P-257: share of the damage that hits if the register holds an active measure for the risk. */
        mitigatedDamageShare: 0.6,
        /** P-259: points per deviation, by how it ended. */
        points: { rechtzeitig: 2, verfrueht: 1, spaet: 1, eingetreten: 0, offen: 0 },
        /**
         * P-266: places on the building a sign can show at. Enough that a false alarm never
         * returns to the place of the week before: deviations plus two weeks of reports.
         */
        signSlots: 12,
      },
      /** Phase 5: the expert opinion on the failed neighbouring project (P-300 ff.). */
      untersuchung: {
        /** Pieces of evidence to judge per run. */
        evidence: 10,
        /** P-301: how many pieces of each finding a run draws; adds up to `evidence`. */
        mix: { halluzination: 3, datenschutz: 2, verantwortung: 2, in_ordnung: 3 },
        /** P-302: points per piece. `wrongKind`: a problem was seen, but named as another kind. */
        points: { right: 2, wrongKind: 1, wrong: 0 },
        /** P-302: a finding that misses a problem or raises a false alarm costs trust. */
        wrongVerdictDelta: { stabilitaet: -2 },
        /** P-303: how often a piece can be checked, and what a check costs. */
        checks: 3,
        checkDelta: { zeit: -2 },
        /** P-304: points and effect of the main cause named, by its rating. */
        causePoints: { gut: 4, vertretbar: 2, riskant: 0 },
        causeDelta: { gut: 0, vertretbar: -2, riskant: -6 },
      },
    },
  },

  /** F-205: how gauges turn into tilt and wobble. */
  lean: {
    /** The weakest gauge starts to tilt the building below this value. */
    tiltStartsBelow: 40,
    /** Wobble sets in later than tilt, as a warning that collapse is close. */
    wobbleStartsBelow: 30,
    weakestWeight: 0.85,
    imbalanceWeight: 0.15,
    maxTiltDegrees: 11,
    /** Sideways shift of a new floor at full tilt, in floor widths. */
    maxFloorShift: 0.16,
    /** How battered a floor looks, by the rating of the decision that built it (0 = clean, 1 = badly). */
    damage: { gut: 0, vertretbar: 0.4, riskant: 1 },
    /** Which way each gauge pulls the building when it is the weakest (x = right, z = towards the viewer). */
    directions: {
      budget: { x: -1, z: 0 },
      zeit: { x: 1, z: 0 },
      stabilitaet: { x: 0.5, z: 0.866 },
    },
  },
} as const;

/** What the validation of content needs to know of the balance; handed in, never copied. */
export const CONTENT_RULES = {
  effectPoints: BALANCE.effectPoints,
  tourDraw: BALANCE.tour.draw,
  eventRounds: BALANCE.events.afterDecisions.length,
  projectDraw: BALANCE.project.draw,
} as const;
