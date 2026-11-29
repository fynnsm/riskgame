import type {
  PhaseContent,
  Project,
  ProjectContent,
  Risk,
} from '../../../src/content/project-schema.ts';
import { PROCESS_STEPS, STRATEGY_IDS } from '../../../src/content/schema.ts';
import { GameError } from '../../../src/core/game.ts';
import type { PhaseGame } from '../../../src/core/project/phase.ts';
import { definePhaseGame } from '../../../src/core/project/phase.ts';
import { placeholderGame } from '../../../src/core/project/placeholder.ts';
import { PHASE_IDS } from '../../../src/content/project-schema.ts';
import { makeSituation } from '../fixtures.ts';
import { makeErkundungSpiel } from '../phases/erkundung.fixture.ts';
import { makeMassnahmenSpiel } from '../phases/massnahmen.fixture.ts';
import { makeLeitstandSpiel } from '../phases/leitstand.fixture.ts';
import { makeUntersuchungSpiel } from '../phases/untersuchung.fixture.ts';

const two = (n: number) => String(n).padStart(2, '0');

/** A valid project: 14 real risks, 5 apparent ones, 5 places. Half of the AI estimates are right. */
export function makeProject(): Project {
  const orte = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
    id: `ort-${id}`,
    name: `Ort ${id}`,
    beschreibung: `Beschreibung ${id}.`,
  }));
  const levels = ['tief', 'mittel', 'hoch'] as const;
  const real: Risk[] = Array.from({ length: 14 }, (_, i) => {
    const w = levels[i % 3] ?? 'tief';
    const a = levels[(i + 1) % 3] ?? 'tief';
    return {
      art: 'echt',
      id: `R-${two(i + 1)}`,
      titel: `Risiko ${i + 1}`,
      ort: orte[i % orte.length]?.id ?? 'ort-a',
      ursache: `Ursache ${i + 1}.`,
      ereignis: `Ereignis ${i + 1}.`,
      folge: `Folge ${i + 1}.`,
      wahrscheinlichkeit: w,
      auswirkung: a,
      aiSchaetzung: {
        wahrscheinlichkeit: i % 2 === 0 ? w : (levels[(i + 2) % 3] ?? 'hoch'),
        auswirkung: a,
        begruendung: `Begründung ${i + 1}.`,
      },
      schaden: { budget: '-klein', zeit: '-mittel', stabilitaet: '0' },
      empfohleneStrategie: STRATEGY_IDS[i % STRATEGY_IDS.length] ?? 'vermindern',
      autor: 'XX',
      status: 'freigegeben',
    };
  });
  const apparent: Risk[] = Array.from({ length: 5 }, (_, i) => ({
    art: 'schein',
    id: `SR-${two(i + 1)}`,
    titel: `Scheinrisiko ${i + 1}`,
    ort: orte[i % orte.length]?.id ?? 'ort-a',
    beschreibung: `Beschreibung ${i + 1}.`,
    erklaerung: `Erklärung ${i + 1}.`,
    aiSchaetzung: { wahrscheinlichkeit: 'hoch', auswirkung: 'hoch', begruendung: 'Klingt ernst.' },
    autor: 'XX',
    status: 'freigegeben',
  }));
  return {
    schemaVersion: 3,
    id: 'projekt-1',
    titel: 'Testprojekt',
    beschreibung: 'Ein Projekt für die Tests.',
    gebaeude: 'turm',
    orte,
    risiken: [...real, ...apparent],
  };
}

/**
 * The block `spiel` of the phases whose game is built; the others have none yet. Each phase
 * adds its own line and keeps its fixture in tests/unit/phases.
 */
const SPIEL: Partial<Record<number, () => unknown>> = {
  1: () => makeErkundungSpiel(makeProject()),
  3: makeMassnahmenSpiel,
  4: makeLeitstandSpiel,
  5: makeUntersuchungSpiel,
};

/** A valid phase: two goals, two cards, three situations of which two are drawn. */
export function makePhase(nummer: number, situations = 3, drawn = 2): PhaseContent {
  return {
    schemaVersion: 3,
    id: `phase-${nummer}`,
    nummer,
    titel: `Phase ${nummer}`,
    prozessschritt: PROCESS_STEPS[nummer - 1] ?? 'identifizieren',
    einleitung: `Einleitung ${nummer}.`,
    lernziele: [1, 2].map((i) => ({ id: `P${nummer}-Z${i}`, text: `Ziel ${i}.` })),
    theorie: [1, 2].map((i) => ({
      typ: 'karte' as const,
      id: `P${nummer}-T${i}`,
      titel: `Karte ${i}`,
      text: `Text ${i}.`,
    })),
    situationenProDurchgang: drawn,
    situationen: Array.from({ length: situations }, (_, i) => ({
      ...makeSituation(nummer, i + 1, (i % 2) + 1),
      id: `P${nummer}-S${two(i + 1)}`,
      lernziel: `P${nummer}-Z${(i % 2) + 1}`,
    })),
    spiel: SPIEL[nummer]?.() ?? {},
  };
}

export function makeContent(): ProjectContent {
  return { project: makeProject(), phases: [1, 2, 3, 4, 5].map((n) => makePhase(n)) };
}

/** The files of a valid project as the loader gets them. */
export function makeFiles(content: ProjectContent = makeContent()): Record<string, unknown> {
  const files: Record<string, unknown> = { 'projekt.json': content.project };
  for (const phase of content.phases) files[`phase-${phase.nummer}.json`] = phase;
  return structuredClone(files);
}

export const PLACEHOLDERS: readonly PhaseGame[] = PHASE_IDS.map((id) => placeholderGame(id));

export interface CounterState {
  left: number;
  points: number;
}

/**
 * A small game for the tests of the flow: `steps` inputs of type «work», each with points
 * and a change of the gauges of its own. With zero steps it is over before it starts.
 */
export function counterGame(steps: number, max = steps): PhaseGame {
  return definePhaseGame<CounterState, unknown>({
    id: 'erkundung',
    start: () => ({ left: steps, points: 0 }),
    apply(state, input, _ctx, register) {
      if (input.type !== 'work' || state.left === 0) {
        throw new GameError(`Cannot «${input.type}» with ${state.left} steps left`);
      }
      const points = typeof input.points === 'number' ? input.points : 0;
      const delta: Record<string, number> = {};
      for (const key of ['budget', 'zeit', 'stabilitaet']) {
        const value = input[key];
        if (typeof value === 'number') delta[key] = value;
      }
      return {
        state: { left: state.left - 1, points: state.points + points },
        register,
        delta: Object.keys(delta).length > 0 ? delta : undefined,
        events: [{ event: 'test.work', data: { left: state.left - 1 } }],
      };
    },
    isDone: (state) => state.left === 0,
    score: (state) => ({ points: state.points, max }),
    autoplay: (_state, _ctx, _register, style) => ({
      type: 'work',
      points: style === 'sorgfaeltig' ? 1 : 0,
    }),
  });
}
