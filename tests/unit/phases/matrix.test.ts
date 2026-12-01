import { describe, expect, it } from 'vitest';
import { validateProject } from '../../../src/content/project-validate.ts';
import type { PhaseContent } from '../../../src/content/project-schema.ts';
import type { MatrixSpiel } from '../../../src/content/phases/matrix.ts';
import { matrixContent } from '../../../src/content/phases/matrix.ts';
import { BALANCE, CONTENT_RULES } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import { startGauges } from '../../../src/core/gauges.ts';
import { PHASE_GAMES } from '../../../src/core/phases/index.ts';
import type { MatrixContext, MatrixState } from '../../../src/core/phases/matrix.ts';
import {
  cardFacts,
  cellDistance,
  matrixGame,
  matrixStrain,
  strainCost,
  openCards,
  requiredPicks,
  reviewCards,
  teamStatement,
  trueCell,
  verdictOf,
} from '../../../src/core/phases/matrix.ts';
import type { PhaseInput, PlayStyle } from '../../../src/core/project/phase.ts';
import { PLAY_STYLES } from '../../../src/core/project/phase.ts';
import type { Register, RiskDraw } from '../../../src/core/project/register.ts';
import {
  addEntry,
  emptyRegister,
  findEntry,
  flagAiUnchecked,
  standardRegister,
} from '../../../src/core/project/register.ts';
import { createRng } from '../../../src/core/rng.ts';
import { simulateProject } from '../../../src/core/project/simulate.ts';
import { makeContent, makeFiles, makePhase, makeProject } from '../project/fixtures.ts';

const B = BALANCE.project.phases.matrix;
const project = makeProject();
const phase = makePhase(2) as PhaseContent<MatrixSpiel>;
const draw: RiskDraw = {
  echt: ['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06', 'R-07', 'R-08', 'R-09', 'R-10'],
  schein: ['SR-01', 'SR-02', 'SR-03', 'SR-04'],
};
const ctx: MatrixContext = { project, phase, draw, seed: 7 };
const gauges = startGauges();

/** The game as the flow sees it: typed loosely, state passed back as it came. */
const game = matrixGame;
const start = (register: Register) => game.start(ctx, register, gauges) as MatrixState;

interface Table {
  state: MatrixState;
  register: Register;
  zeit: number;
  events: string[];
}

function open(register: Register): Table {
  return { state: start(register), register, zeit: 0, events: [] };
}

function send(table: Table, ...inputs: PhaseInput[]): Table {
  let current = table;
  for (const input of inputs) {
    const step = game.apply(current.state, input, ctx, current.register, gauges);
    current = {
      state: step.state as MatrixState,
      register: step.register,
      zeit: current.zeit + (step.delta?.zeit ?? 0),
      events: [...current.events, ...(step.events ?? []).map((e) => e.event)],
    };
  }
  return current;
}

const placeTrue = (riskId: string): PhaseInput => ({
  type: 'place',
  riskId,
  ...trueCell(project, riskId),
});

function playOut(register: Register, style: PlayStyle, seed = 1): Table {
  const rng = createRng(seed);
  let table = open(register);
  for (let i = 0; !game.isDone(table.state); i++) {
    if (i > 500) throw new Error('game does not end');
    table = send(table, game.autoplay(table.state, ctx, table.register, style, rng));
  }
  return table;
}

/** Ten real risks as phase 1 leaves them, plus one apparent risk that slipped in. */
const found = standardRegister(project, draw, 1);
const withApparent = addEntry(found, { riskId: 'SR-01', origin: 'erkundung', phase: 1 });

const next: PhaseInput = { type: 'next' };
/** Every card in turn on its true field, each answer acknowledged: the sorting is over. */
const allTrue = (register: Register) =>
  send(open(register), ...register.entries.flatMap((e) => [placeTrue(e.riskId), next]));
/** The cards before `riskId` rated rightly, so that `riskId` is the open card. */
const upTo = (register: Register, riskId: string) => {
  const index = register.entries.findIndex((e) => e.riskId === riskId);
  return send(
    open(register),
    ...register.entries.slice(0, index).flatMap((e) => [placeTrue(e.riskId), next]),
  );
};

describe('matrix: start (P-151)', () => {
  it('holds one card per entry, the first one open, nothing set down yet', () => {
    const state = start(withApparent);
    expect(state.stage).toBe('sort');
    expect(state.cards.map((c) => c.riskId)).toEqual([...draw.echt, 'SR-01']);
    expect(state).toMatchObject({ focus: 'R-01', judged: false, aim: { w: null, a: null } });
    expect(state.checksLeft).toBe(B.teamChecks);
    for (const card of state.cards) {
      const ai = project.risiken.find((r) => r.id === card.riskId)?.aiSchaetzung;
      expect(card.ai).toEqual({ w: ai?.wahrscheinlichkeit, a: ai?.auswirkung });
      expect(card).toMatchObject({
        decided: false,
        checked: false,
        accepted: false,
        noRisk: false,
      });
    }
  });

  it('is over at once with an empty register, without points to win (P-159)', () => {
    const state = start(emptyRegister());
    expect(game.isDone(state)).toBe(true);
    expect(game.score(state, ctx)).toEqual({ points: 0, max: 0 });
  });

  it('refuses a register with a risk the project does not know', () => {
    const odd: Register = {
      entries: [{ ...(found.entries[0] as Register['entries'][number]), riskId: 'R-99' }],
    };
    expect(() => start(odd)).toThrow(GameError);
  });
});

describe('matrix: answering the two questions (P-152)', () => {
  it('keeps each answer, lets it change, and changes nothing else', () => {
    let table = send(open(found), { type: 'aim', riskId: 'R-01', w: 'hoch' });
    expect(table.state.aim).toEqual({ w: 'hoch', a: null });
    table = send(table, { type: 'aim', riskId: 'R-01', a: 'tief' });
    table = send(table, { type: 'aim', riskId: 'R-01', w: 'mittel' });
    expect(table.state.aim).toEqual({ w: 'mittel', a: 'tief' });
    expect(table.state.cards[0]?.decided).toBe(false);
    expect(table.register).toEqual(found);
    expect(table.events).toEqual(['phase.matrix.aim', 'phase.matrix.aim', 'phase.matrix.aim']);
  });

  it('takes both answers at once, as a tap on a field gives them', () => {
    const table = send(open(found), { type: 'aim', riskId: 'R-01', w: 'tief', a: 'hoch' });
    expect(table.state.aim).toEqual({ w: 'tief', a: 'hoch' });
  });

  it.each([
    [{ type: 'aim', riskId: 'R-01' }, 'needs «w» or «a»'],
    [{ type: 'aim', riskId: 'R-01', w: 'riesig' }, '«w» must be one of'],
    [{ type: 'aim', riskId: 'R-02', w: 'tief' }, 'is not the open card'],
    [{ type: 'place', riskId: 'R-02', w: 'tief', a: 'tief' }, 'is not the open card'],
    [{ type: 'accept', riskId: 'R-02' }, 'is not the open card'],
    [{ type: 'check', riskId: 'R-02' }, 'is not the open card'],
    [{ type: 'place', riskId: 'R-99', w: 'tief', a: 'tief' }, 'names no card'],
    [{ type: 'place', w: 'tief', a: 'tief' }, 'names no card'],
    [{ type: 'place', riskId: 'R-01', w: 'riesig', a: 'tief' }, '«w» must be one of'],
    [{ type: 'place', riskId: 'R-01', w: 'tief', a: 3 }, '«a» must be one of'],
    [{ type: 'next' }, 'is not set down yet'],
    [{ type: 'show', riskId: 'R-01' }, 'unknown input'],
    [{ type: 'dance' }, 'unknown input'],
  ])('rejects %j', (input, message) => {
    expect(() => send(open(found), input as PhaseInput)).toThrow(GameError);
    expect(() => send(open(found), input as PhaseInput)).toThrow(message);
  });
});

describe('matrix: setting a card down and its answer (P-152, P-154)', () => {
  it('is final, shows the answer, and gives the entry its true rating', () => {
    // R-01 is truly tief/mittel in the fixture; the player puts it two steps off.
    const table = send(open(found), { type: 'place', riskId: 'R-01', w: 'hoch', a: 'hoch' });
    expect(table.state).toMatchObject({ focus: 'R-01', judged: true, aim: { w: null, a: null } });
    const card = table.state.cards[0];
    expect(card).toMatchObject({ cell: { w: 'hoch', a: 'hoch' }, decided: true, checked: false });
    expect(card && verdictOf(card, project)).toBe('daneben');
    expect(findEntry(table.register, 'R-01')).toMatchObject({
      bewertung: { wahrscheinlichkeit: 'tief', auswirkung: 'mittel', geprueft: false },
      aiUngeprueft: false,
    });
    expect(table.events).toEqual(['phase.matrix.place']);
    expect(table.zeit).toBe(0);
    expect(() => send(table, placeTrue('R-01'))).toThrow('is not the open card');
    expect(() => send(table, { type: 'check', riskId: 'R-01' })).toThrow('is not the open card');
  });

  it('does not mark a card the player rated alone, even on the field of the AI', () => {
    const ai = start(found).cards[0]?.ai ?? { w: 'tief', a: 'tief' };
    const table = send(open(found), { type: 'place', riskId: 'R-01', ...ai });
    expect(table.state.cards[0]?.accepted).toBe(false);
    expect(findEntry(table.register, 'R-01')?.aiUngeprueft).toBe(false);
  });

  it('marks the entry of whoever takes over the proposal of the AI', () => {
    const table = send(open(found), { type: 'accept', riskId: 'R-01' });
    const card = table.state.cards[0];
    expect(card).toMatchObject({ cell: card?.ai, decided: true, accepted: true });
    expect(findEntry(table.register, 'R-01')?.aiUngeprueft).toBe(true);
    expect(table.events).toEqual(['phase.matrix.accept']);
  });

  it('never removes a mark an earlier phase has set', () => {
    const marked = flagAiUnchecked(found, 'R-01');
    expect(findEntry(send(open(marked), placeTrue('R-01')).register, 'R-01')).toMatchObject({
      aiUngeprueft: true,
    });
    expect(
      findEntry(send(open(marked), { type: 'check', riskId: 'R-01' }).register, 'R-01'),
    ).toMatchObject({ aiUngeprueft: true });
  });

  it('brings the next card after the answer, and the picks after the last (P-155)', () => {
    let table = send(open(found), placeTrue('R-01'), next);
    expect(table.state).toMatchObject({ focus: 'R-02', judged: false, settled: 'R-01' });
    expect(openCards(table.state)).toHaveLength(found.entries.length - 1);
    expect(table.events).toEqual(['phase.matrix.place', 'phase.matrix.next']);
    table = allTrue(found);
    expect(table.state).toMatchObject({ stage: 'top', picks: [], focus: null, judged: false });
    expect(() => send(table, placeTrue('R-01'))).toThrow('not possible in stage «top»');
    expect(() => send(table, next)).toThrow('not possible in stage «top»');
    expect(() => send(table, { type: 'close' })).toThrow('not possible in stage «top»');
  });

  it('finds an apparent risk out as soon as it is set down', () => {
    const table = send(upTo(withApparent, 'SR-01'), {
      type: 'place',
      riskId: 'SR-01',
      w: 'hoch',
      a: 'mittel',
    });
    expect(table.state.cards.at(-1)).toMatchObject({ noRisk: true, checked: false });
    expect(findEntry(table.register, 'SR-01')?.bewertung).toMatchObject({
      wahrscheinlichkeit: 'tief',
      auswirkung: 'tief',
    });
  });
});

describe('matrix: check by the team (P-153)', () => {
  it('puts the open card on its true field, rates it as checked and costs time', () => {
    const table = send(upTo(found, 'R-04'), { type: 'check', riskId: 'R-04' });
    const truth = trueCell(project, 'R-04');
    expect(table.state.cards[3]).toMatchObject({ cell: truth, decided: true, checked: true });
    expect(table.state.judged).toBe(true);
    expect(table.state.checksLeft).toBe(B.teamChecks - 1);
    expect(table.zeit).toBe(-B.checkCostTime);
    expect(findEntry(table.register, 'R-04')).toMatchObject({
      bewertung: { wahrscheinlichkeit: truth.w, auswirkung: truth.a, geprueft: true },
      aiUngeprueft: false,
    });
    expect(() => send(table, { type: 'check', riskId: 'R-04' })).toThrow('is not the open card');
  });

  it('shows an apparent risk for what it is; it stays in the register, in the lowest field', () => {
    const table = send(upTo(withApparent, 'SR-01'), { type: 'check', riskId: 'SR-01' });
    expect(table.state.cards.at(-1)).toMatchObject({
      cell: { w: 'tief', a: 'tief' },
      checked: true,
      noRisk: true,
    });
    expect(findEntry(table.register, 'SR-01')?.bewertung?.geprueft).toBe(true);
    expect(table.register.entries).toHaveLength(withApparent.entries.length);
  });

  it('goes only as often as the balance allows', () => {
    const ids = draw.echt.slice(0, B.teamChecks);
    const table = send(open(found), ...ids.flatMap((riskId) => [{ type: 'check', riskId }, next]));
    expect(table.state.checksLeft).toBe(0);
    expect(table.zeit).toBe(-B.teamChecks * B.checkCostTime);
    const after = draw.echt[B.teamChecks] as string;
    expect(() => send(table, { type: 'check', riskId: after })).toThrow('no team checks left');
  });
});

describe('matrix: picking the most important (P-156)', () => {
  it('picks and unpicks cards, at most as many as get a measure', () => {
    let table = allTrue(found);
    expect(requiredPicks(table.state)).toBe(BALANCE.project.topRisks);
    expect(() => send(table, { type: 'finish' })).toThrow('0 cards picked, 5 are needed');
    const five = draw.echt.slice(0, 5);
    table = send(table, ...five.map((riskId) => ({ type: 'pick', riskId })));
    expect(table.state.picks).toEqual(five);
    expect(() => send(table, { type: 'pick', riskId: 'R-06' })).toThrow('only 5 cards');
    table = send(table, { type: 'pick', riskId: 'R-01' });
    expect(table.state.picks).toEqual(five.slice(1));
    expect(() => send(table, { type: 'pick', riskId: 'R-99' })).toThrow(GameError);
  });

  it('takes the highest ranked of the matrix on request (P-34)', () => {
    const table = send(allTrue(found), { type: 'pickRanked' }, { type: 'finish' });
    const top = table.register.entries.filter((e) => e.top).map((e) => e.riskId);
    expect(top).toEqual(
      standardRegister(project, draw, 2)
        .entries.filter((e) => e.top)
        .map((e) => e.riskId),
    );
    expect(table.state.stage).toBe('review');
    expect(game.isDone(table.state)).toBe(false);
    expect(() => send(table, { type: 'pick', riskId: 'R-01' })).toThrow('stage «review»');
    const closed = send(table, { type: 'close' });
    expect(game.isDone(closed.state)).toBe(true);
    expect(closed.events.slice(-2)).toEqual(['phase.matrix.finish', 'phase.matrix.close']);
  });

  it('needs fewer picks if fewer cards can be picked, and never a card that is no risk', () => {
    let small = emptyRegister();
    for (const riskId of ['R-01', 'R-02', 'SR-01']) {
      small = addEntry(small, { riskId, origin: 'erkundung', phase: 1 });
    }
    // The apparent risk is rated wrongly and without a check; it is found out all the same.
    let table = send(
      open(small),
      placeTrue('R-01'),
      next,
      placeTrue('R-02'),
      next,
      { type: 'place', riskId: 'SR-01', w: 'tief', a: 'tief' },
      next,
    );
    expect(requiredPicks(table.state)).toBe(2);
    expect(() => send(table, { type: 'pick', riskId: 'SR-01' })).toThrow('is no risk');
    table = send(table, { type: 'pickRanked' });
    expect([...table.state.picks].sort()).toEqual(['R-01', 'R-02']);
    table = send(table, { type: 'finish' }, { type: 'close' });
    expect(game.score(table.state, ctx)).toEqual({ points: 8, max: 8 });
  });
});

describe('matrix: points (P-157, P-158)', () => {
  it('gives two points per card on its true field and one per right pick', () => {
    const table = playOut(withApparent, 'sorgfaeltig');
    const max = withApparent.entries.length * B.points.exact + 5 * B.points.top;
    expect(game.score(table.state, ctx)).toEqual({ points: max, max });
    expect(table.zeit).toBe(-B.teamChecks * B.checkCostTime);
    // A check went to the card the AI was furthest off: the apparent risk.
    expect(table.state.cards.at(-1)).toMatchObject({ noRisk: true, checked: true });
  });

  it('knows the maximum from the first moment, and counts picks only once they are final', () => {
    const state = start(withApparent);
    const max = withApparent.entries.length * B.points.exact + 5 * B.points.top;
    expect(game.score(state, ctx)).toEqual({ points: 0, max });
    const table = send(allTrue(found), { type: 'pickRanked' });
    expect(game.score(table.state, ctx).points).toBe(found.entries.length * B.points.exact);
  });

  it('gives one point for the field next to the true one and none further off', () => {
    expect(cellDistance({ w: 'tief', a: 'hoch' }, { w: 'hoch', a: 'tief' })).toBe(4);
    // R-01 is truly tief/mittel in the fixture.
    expect(trueCell(project, 'R-01')).toEqual({ w: 'tief', a: 'mittel' });
    const near = send(open(found), { type: 'place', riskId: 'R-01', w: 'mittel', a: 'mittel' });
    expect(game.score(near.state, ctx).points).toBe(B.points.near);
    const far = send(open(found), { type: 'place', riskId: 'R-01', w: 'hoch', a: 'hoch' });
    expect(game.score(far.state, ctx).points).toBe(0);
  });

  it('scores worse for whoever takes over everything from the AI, and marks those entries', () => {
    const table = playOut(withApparent, 'riskant');
    const { points, max } = game.score(table.state, ctx);
    expect(points / max).toBeLessThan(BALANCE.acceptance.minScoreRatio);
    expect(table.zeit).toBe(0);
    expect(table.register.entries.every((e) => e.aiUngeprueft && !e.bewertung?.geprueft)).toBe(
      true,
    );
    const review = reviewCards(table.state, project);
    expect(review.find((r) => r.riskId === 'SR-01')).toMatchObject({
      verdict: 'daneben',
      aiRight: false,
      belongsToTop: false,
    });
    expect(review.find((r) => r.riskId === 'R-01')).toMatchObject({
      verdict: 'richtig',
      aiRight: true,
    });
  });

  it('counts every card that ties with the last of the top as a right pick', () => {
    const table = playOut(found, 'sorgfaeltig');
    const review = reviewCards(table.state, project);
    expect(review.filter((r) => r.picked)).toHaveLength(5);
    expect(review.filter((r) => r.picked).every((r) => r.belongsToTop)).toBe(true);
    expect(review.filter((r) => r.belongsToTop).length).toBeGreaterThanOrEqual(5);
  });

  it('names the own field and the true one for every card of the review (P-158)', () => {
    const table = send(
      open(withApparent),
      { type: 'place', riskId: 'R-01', w: 'hoch', a: 'hoch' },
      next,
      ...withApparent.entries.slice(1).flatMap((e) => [placeTrue(e.riskId), next]),
      { type: 'pickRanked' },
      { type: 'finish' },
    );
    const review = reviewCards(table.state, project);
    expect(review.find((r) => r.riskId === 'R-01')).toMatchObject({
      verdict: 'daneben',
      yours: { w: 'hoch', a: 'hoch' },
      truth: { w: 'tief', a: 'mittel' },
    });
    // An apparent risk belongs in the lowest field.
    expect(review.find((r) => r.riskId === 'SR-01')?.truth).toEqual({ w: 'tief', a: 'tief' });
    for (const card of review.filter((r) => r.verdict === 'richtig')) {
      expect(card.yours).toEqual(card.truth);
    }
  });
});

describe('matrix: ways of playing and replay (P-161, P-51)', () => {
  it.each(PLAY_STYLES)('ends when played «%s», with a consistent register', (style) => {
    for (const register of [found, withApparent, emptyRegister()]) {
      const table = playOut(register, style, 3);
      expect(game.isDone(table.state)).toBe(true);
      expect(table.register.entries.every((e) => e.bewertung !== null)).toBe(true);
      expect(table.register.entries.filter((e) => e.top).length).toBe(requiredPicks(table.state));
    }
  });

  it('orders the ways of playing: careful beats middling beats reckless', () => {
    const points = (style: PlayStyle) => game.score(playOut(withApparent, style).state, ctx).points;
    expect(points('sorgfaeltig')).toBeGreaterThan(points('vertretbar'));
    expect(points('vertretbar')).toBeGreaterThan(points('riskant'));
  });

  it('uses only half of the checks when played middling', () => {
    const table = playOut(withApparent, 'vertretbar');
    expect(table.state.checksLeft).toBe(B.teamChecks - Math.floor(B.teamChecks / 2));
  });

  it('gives the same state for the same inputs', () => {
    const inputs: PhaseInput[] = [];
    const rng = createRng(11);
    let table = open(withApparent);
    while (!game.isDone(table.state)) {
      const input = game.autoplay(table.state, ctx, table.register, 'zufall', rng);
      inputs.push(input);
      table = send(table, input);
    }
    const again = send(open(withApparent), ...inputs);
    expect(again.state).toEqual(table.state);
    expect(again.register).toEqual(table.register);
  });

  it('keeps whole projects going: careful play passes, reckless play repeats (P-65)', () => {
    const content = makeContent();
    for (const seed of [1, 2, 3, 4, 5]) {
      const careful = simulateProject(content, PHASE_GAMES, 'sorgfaeltig', seed);
      expect(careful).toMatchObject({ finished: true, retries: 0 });
      expect(simulateProject(content, PHASE_GAMES, 'riskant', seed).retries).toBeGreaterThan(0);
    }
  });
});

describe('matrix: content of the block «spiel» (P-160)', () => {
  const statement = {
    risiko: 'R-03',
    text: 'Das Team sagt etwas.',
    autor: 'XX',
    status: 'entwurf',
  };
  const fact = {
    risiko: 'R-03',
    wahrscheinlichkeit: 'Das Update ist angekündigt.',
    auswirkung: 'Einige Tage Anpassung.',
    autor: 'XX',
    status: 'entwurf',
  };
  const validate = (spiel: unknown) => {
    const files = makeFiles() as Record<string, Record<string, unknown>>;
    (files['phase-2.json'] as Record<string, unknown>).spiel = spiel;
    return validateProject(files, CONTENT_RULES);
  };
  const errors = (spiel: unknown) => {
    const result = validate(spiel);
    return result.ok ? [] : result.errors;
  };

  it('accepts statements for real risks, facts for any risk, and a block without either', () => {
    expect(validate({ teamAussagen: [statement] }).ok).toBe(true);
    expect(validate({ tatsachen: [fact, { ...fact, risiko: 'SR-01' }] }).ok).toBe(true);
    expect(validate({}).ok).toBe(true);
    expect(matrixContent.id).toBe('matrix');
  });

  it('finds the statement and the facts of a risk, or none', () => {
    const withText = {
      ...phase,
      spiel: { teamAussagen: [statement], tatsachen: [fact] },
    } as PhaseContent<MatrixSpiel>;
    expect(teamStatement(withText, 'R-03')?.text).toBe('Das Team sagt etwas.');
    expect(teamStatement(withText, 'R-04')).toBeNull();
    expect(cardFacts(withText, 'R-03')?.auswirkung).toBe('Einige Tage Anpassung.');
    expect(cardFacts(withText, 'R-04')).toBeNull();
    const bare = { ...phase, spiel: {} } as PhaseContent<MatrixSpiel>;
    expect(teamStatement(bare, 'R-03')).toBeNull();
    expect(cardFacts(bare, 'R-03')).toBeNull();
  });

  it('hides drafts in the published build and stays playable (P-64)', () => {
    const released = { ...statement, risiko: 'R-04', status: 'freigegeben' as const };
    const releasedFact = { ...fact, risiko: 'R-04', status: 'freigegeben' as const };
    const spiel = {
      tatsachen: [{ ...fact, status: 'entwurf' as const }, releasedFact],
      teamAussagen: [{ ...statement, status: 'entwurf' as const }, released],
    };
    expect(matrixContent.selectReleased?.(spiel, { ...phase, spiel })).toEqual({
      spiel: { tatsachen: [releasedFact], teamAussagen: [released] },
      available: true,
    });
    expect(matrixContent.selectReleased?.({}, { ...phase, spiel: {} })).toEqual({
      spiel: {},
      available: true,
    });
  });

  it('rejects unknown fields and texts that break the rules for texts', () => {
    expect(errors({ hinweise: [] })).toEqual([expect.stringContaining('phase-2.json')]);
    expect(errors({ teamAussagen: [{ ...statement, text: 'x'.repeat(241) }] })).toEqual([
      expect.stringContaining('«spiel.teamAussagen[0].text»: ist zu lang (241 Zeichen'),
    ]);
    expect(errors({ teamAussagen: [{ ...statement, status: 'fertig' }] })).toEqual([
      expect.stringContaining('«spiel.teamAussagen[0].status»'),
    ]);
    expect(errors({ tatsachen: [{ ...fact, auswirkung: 'x'.repeat(201) }] })).toEqual([
      expect.stringContaining('«spiel.tatsachen[0].auswirkung»: ist zu lang (201 Zeichen'),
    ]);
    expect(errors({ tatsachen: [{ risiko: 'R-03', autor: 'XX', status: 'entwurf' }] })).not.toEqual(
      [],
    );
  });

  it('rejects a statement for a risk the project does not have', () => {
    expect(errors({ teamAussagen: [{ ...statement, risiko: 'R-99' }] })).toEqual([
      'phase-2.json, Feld «spiel.teamAussagen[0].risiko»: «R-99» ist kein Risiko des Projekts',
    ]);
  });

  it('rejects a statement for an apparent risk', () => {
    expect(errors({ teamAussagen: [{ ...statement, risiko: 'SR-01' }] })).toEqual([
      expect.stringContaining('«SR-01» ist ein Scheinrisiko'),
    ]);
  });

  it('rejects two statements for the same risk', () => {
    expect(errors({ teamAussagen: [statement, statement] })).toEqual([
      'phase-2.json, Feld «spiel.teamAussagen[1].risiko»: für «R-03» gibt es schon eine Aussage des Teams',
    ]);
  });

  it('rejects facts for a risk the project does not have, and two for the same risk', () => {
    expect(errors({ tatsachen: [{ ...fact, risiko: 'R-99' }] })).toEqual([
      'phase-2.json, Feld «spiel.tatsachen[0].risiko»: «R-99» ist kein Risiko des Projekts',
    ]);
    expect(errors({ tatsachen: [fact, fact] })).toEqual([
      'phase-2.json, Feld «spiel.tatsachen[1].risiko»: für «R-03» gibt es schon Tatsachen',
    ]);
  });
});

describe('matrix: the slab and how it takes each crate (P-164, P-165)', () => {
  const slabOf = (table: Table) => {
    const slab = game.site?.(table.state, ctx, table.register).slab;
    if (!slab) throw new Error('the matrix has no slab');
    return slab;
  };

  it('is empty and at rest at the start, and offers its fields', () => {
    const slab = slabOf(open(found));
    expect(slab).toMatchObject({ crates: [], strain: 0, movable: true });
    expect(matrixStrain(start(found), project)).toEqual({ level: 0, probability: 0, impact: 0 });
  });

  it('lets the open card float above the field once both questions are answered', () => {
    let table = send(open(found), { type: 'aim', riskId: 'R-01', w: 'hoch' });
    expect(slabOf(table).crates).toEqual([]);
    table = send(table, { type: 'aim', riskId: 'R-01', a: 'tief' });
    expect(slabOf(table).crates).toEqual([
      {
        id: 'R-01',
        col: 0,
        row: 2,
        look: 'open',
        selected: true,
        strapped: false,
        verdict: null,
        from: null,
      },
    ]);
  });

  it('takes stability for a card set down wrongly: 5, 10 or 20 by how far off it is', () => {
    const table = open(found);
    const riskId = table.state.cards[0]?.riskId ?? '';
    const truth = trueCell(project, riskId);
    const order = ['tief', 'mittel', 'hoch'] as const;
    const cost = (cell: { w: string; a: string }) => {
      const steps =
        Math.abs(order.indexOf(truth.w) - order.indexOf(cell.w as 'tief')) +
        Math.abs(order.indexOf(truth.a) - order.indexOf(cell.a as 'tief'));
      return [0, ...B.strainCost][Math.min(3, steps)] ?? 0;
    };
    expect(B.strainCost).toEqual([5, 10, 20]);
    const seen = new Set<number>();
    for (const w of order) {
      for (const a of order) {
        const step = game.apply(
          table.state,
          { type: 'place', riskId, w, a },
          ctx,
          table.register,
          gauges,
        );
        const expected = cost({ w, a });
        seen.add(expected);
        expect(strainCost(project, riskId, { w, a })).toBe(expected);
        // Only stability pays, and a card on its true field pays nothing at all.
        expect(step.delta).toEqual(expected > 0 ? { stabilitaet: -expected } : undefined);
        expect(step.events?.[0]?.data).toMatchObject({ stabilitaet: -expected });
      }
    }
    expect(seen.has(0)).toBe(true);
    expect(seen.has(5)).toBe(true);
    expect(seen.has(10)).toBe(true);
    // Three steps or more cost the most, and no more than that: an apparent risk in the top field.
    expect(strainCost(project, 'SR-01', { w: 'hoch', a: 'hoch' })).toBe(20);
    expect(strainCost(project, 'SR-01', { w: 'tief', a: 'tief' })).toBe(0);
  });

  it('charges the proposal of the AI like any other field, and a check by the team only time', () => {
    const table = open(found);
    for (const card of table.state.cards) {
      const at = upTo(found, card.riskId);
      const accepted = game.apply(
        at.state,
        { type: 'accept', riskId: card.riskId },
        ctx,
        at.register,
        gauges,
      );
      const cost = strainCost(project, card.riskId, card.ai);
      expect(accepted.delta).toEqual(cost > 0 ? { stabilitaet: -cost } : undefined);
    }
    const first = table.state.cards[0]?.riskId ?? '';
    const checked = game.apply(
      table.state,
      { type: 'check', riskId: first },
      ctx,
      table.register,
      gauges,
    );
    expect(checked.delta).toEqual({ zeit: -B.checkCostTime });
  });

  it('never costs a careful player stability, whatever the seed', () => {
    for (const seed of [1, 7, 2026]) {
      const rng = createRng(seed);
      let state = start(withApparent);
      let register = withApparent;
      for (let i = 0; !game.isDone(state); i++) {
        if (i > 500) throw new Error('game does not end');
        const input = game.autoplay(state, ctx, register, 'sorgfaeltig', rng);
        const step = game.apply(state, input, ctx, register, gauges);
        expect(step.delta?.stabilitaet).toBeUndefined();
        state = step.state as MatrixState;
        register = step.register;
      }
    }
  });

  it('stays at rest under a crate on its true field', () => {
    const table = send(open(found), placeTrue('R-01'));
    expect(matrixStrain(table.state, project)).toEqual({ level: 0, probability: 0, impact: 0 });
    const slab = slabOf(table);
    expect(slab).toMatchObject({ strain: 0, movable: false });
    expect(slab.tilt.x).toBeCloseTo(0);
    expect(slab.tilt.z).toBeCloseTo(0);
    expect(slab.crates[0]).toMatchObject({ id: 'R-01', col: 1, row: 0, verdict: 'right' });
  });

  it.each([
    [{ w: 'mittel', a: 'mittel' }, 1],
    [{ w: 'hoch', a: 'mittel' }, 2],
    [{ w: 'hoch', a: 'hoch' }, 3],
    [{ w: 'hoch', a: 'tief' }, 3],
  ])('tilts by the steps the crate is off: %j gives level %i', (cell, level) => {
    // R-01 is truly tief/mittel.
    const table = send(open(found), { type: 'place', riskId: 'R-01', ...cell });
    const steps = cellDistance(cell as ReturnType<typeof trueCell>, trueCell(project, 'R-01'));
    expect(B.strain.filter((from) => steps >= from).length).toBe(level);
    expect(matrixStrain(table.state, project).level).toBe(level);
    const slab = slabOf(table);
    expect(Math.hypot(slab.tilt.x, slab.tilt.z)).toBeCloseTo(level / B.strain.length);
  });

  it('says on which axis the crate was rated too high or too low, and sinks on that side', () => {
    const high = send(open(found), { type: 'place', riskId: 'R-01', w: 'tief', a: 'hoch' });
    expect(matrixStrain(high.state, project)).toMatchObject({ probability: 0, impact: 1 });
    expect(slabOf(high).tilt.x).toBeGreaterThan(0);
    expect(slabOf(high).tilt.z).toBeCloseTo(0);
    const low = send(open(found), { type: 'place', riskId: 'R-01', w: 'tief', a: 'tief' });
    expect(matrixStrain(low.state, project)).toMatchObject({ probability: 0, impact: -1 });
    expect(slabOf(low).tilt.x).toBeLessThan(0);
  });

  it('shows the crate where it was put while its answer is on show, then lets it slide (K-07)', () => {
    let table = send(open(found), { type: 'place', riskId: 'R-01', w: 'hoch', a: 'hoch' });
    expect(slabOf(table).crates).toEqual([
      {
        id: 'R-01',
        col: 2,
        row: 2,
        look: 'placed',
        selected: false,
        strapped: false,
        verdict: 'wrong',
        from: null,
      },
    ]);
    table = send(table, next);
    // With the next card the slab is at rest and the crate is on its way to its true field.
    expect(slabOf(table)).toMatchObject({ strain: 0, tilt: { x: 0, z: -0 }, movable: true });
    expect(slabOf(table).crates).toEqual([
      {
        id: 'R-01',
        col: 1,
        row: 0,
        look: 'placed',
        selected: false,
        strapped: false,
        verdict: null,
        from: { col: 2, row: 2 },
      },
    ]);
    // Once the next card is set down nothing slides any more.
    table = send(table, placeTrue('R-02'));
    expect(slabOf(table).crates.find((c) => c.id === 'R-01')?.from).toBeNull();
    // The player's own field stays on the card: it decided the points.
    expect(table.state.cards[0]?.cell).toEqual({ w: 'hoch', a: 'hoch' });
  });

  it('marks a crate the team has checked', () => {
    const table = send(open(found), { type: 'check', riskId: 'R-01' }, next);
    expect(slabOf(table).crates[0]).toMatchObject({ look: 'checked', col: 1, row: 0, from: null });
  });

  it('straps the picked crates and gives the verdicts again only in the review', () => {
    let table = send(allTrue(found), { type: 'pickRanked' });
    expect(slabOf(table).movable).toBe(false);
    expect(slabOf(table).crates).toHaveLength(found.entries.length);
    expect(slabOf(table).crates.filter((c) => c.strapped)).toHaveLength(requiredPicks(table.state));
    expect(slabOf(table).crates.every((c) => c.verdict === null && !c.selected)).toBe(true);
    table = send(table, { type: 'finish' });
    expect(slabOf(table).crates.every((c) => c.verdict === 'right')).toBe(true);
    expect(slabOf(table)).toMatchObject({ strain: 0, movable: false });
  });

  it('has an empty slab for an empty register', () => {
    const slab = slabOf(open(emptyRegister()));
    expect(slab.crates).toEqual([]);
    expect(slab.strain).toBe(0);
  });
});
