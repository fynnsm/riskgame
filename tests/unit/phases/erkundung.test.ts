import { describe, expect, it } from 'vitest';
import type { ErkundungSpiel } from '../../../src/content/phases/erkundung.ts';
import type { PhaseContent } from '../../../src/content/project-schema.ts';
import { BALANCE } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import type { Gauges } from '../../../src/core/gauges.ts';
import type { ClueState, ErkundungState } from '../../../src/core/phases/erkundung.ts';
import {
  canBuyStep,
  erkundungCounts,
  erkundungGame,
  canBrainstorm,
  canExamine,
  clueVerdict,
  erkundungReview,
  isLocked,
  nextPlace,
  reviewOf,
  wordingOf,
} from '../../../src/core/phases/erkundung.ts';
import { PHASE_GAMES } from '../../../src/core/phases/index.ts';
import type {
  PhaseContext,
  PhaseGame,
  PhaseInput,
  PlayStyle,
} from '../../../src/core/project/phase.ts';
import { PLAY_STYLES } from '../../../src/core/project/phase.ts';
import { placeholderGame } from '../../../src/core/project/placeholder.ts';
import type { Register } from '../../../src/core/project/register.ts';
import {
  addEntry,
  drawRisks,
  emptyRegister,
  findEntry,
  standardRegister,
} from '../../../src/core/project/register.ts';
import { simulateProject } from '../../../src/core/project/simulate.ts';
import { createRng } from '../../../src/core/rng.ts';
import { makeContent, makePhase, makeProject } from '../project/fixtures.ts';

const B = BALANCE.project.phases.erkundung;
const game = erkundungGame as unknown as PhaseGame<ErkundungState, ErkundungSpiel>;
const project = makeProject();
const phase = makePhase(1) as PhaseContent<ErkundungSpiel>;
const FULL: Gauges = { budget: 76, zeit: 76, stabilitaet: 76 };

function context(seed = 7): PhaseContext<ErkundungSpiel> {
  return { project, phase, draw: drawRisks(project, 99), seed };
}

interface Table {
  ctx: PhaseContext<ErkundungSpiel>;
  state: ErkundungState;
  register: Register;
  gauges: Gauges;
  events: string[];
}

/** The exploration as it starts: only the first place is open (P-118). */
function fresh(register: Register = emptyRegister(), gauges: Gauges = FULL, seed = 7): Table {
  const ctx = context(seed);
  return { ctx, state: game.start(ctx, register, gauges), register, gauges, events: [] };
}

/** The exploration with every place open, for the rules that are not about the order of places. */
function begin(register: Register = emptyRegister(), gauges: Gauges = FULL, seed = 7): Table {
  let table = fresh(register, gauges, seed);
  while (nextPlace(table.state) !== null) table = send(table, { type: 'nextPlace' });
  return { ...send(table, { type: 'overview' }), events: [] };
}

function send(table: Table, ...inputs: PhaseInput[]): Table {
  let { state, register, gauges } = table;
  const events = [...table.events];
  for (const input of inputs) {
    const step = game.apply(state, input, table.ctx, register, gauges);
    state = step.state;
    register = step.register;
    gauges = {
      budget: gauges.budget + (step.delta?.budget ?? 0),
      zeit: gauges.zeit + (step.delta?.zeit ?? 0),
      stabilitaet: gauges.stabilitaet + (step.delta?.stabilitaet ?? 0),
    };
    events.push(...(step.events ?? []).map((e) => e.event));
  }
  return { ...table, state, register, gauges, events };
}

const clueOf = (table: Table, pick: (c: ClueState) => boolean): ClueState => {
  const found = table.state.clues.find(pick);
  if (!found) throw new Error('no such clue in this run');
  return found;
};
const realClue = (table: Table, n = 0): ClueState =>
  table.state.clues.filter((c) => c.real)[n] as ClueState;
const apparentClue = (table: Table, n = 0): ClueState =>
  table.state.clues.filter((c) => !c.real)[n] as ClueState;
const cleanIndex = (clue: ClueState): number => clue.options.indexOf(-1);
const flawedIndex = (clue: ClueState): number => clue.options.indexOf(0);

/** Goes to the clue and examines it. */
function examine(table: Table, clue: ClueState): Table {
  return send(table, { type: 'visit', ort: clue.ort }, { type: 'examine', clueId: clue.clueId });
}
function enter(table: Table, clue: ClueState, wording = cleanIndex(clue)): Table {
  return send(examine(table, clue), { type: 'enter', clueId: clue.clueId, wording });
}

/** Plays the game to its end in one style and returns the table. */
function autoplay(style: PlayStyle, table: Table = begin(), rngSeed = 1): Table {
  const rng = createRng(rngSeed);
  let current = table;
  for (let i = 0; !game.isDone(current.state); i++) {
    if (i > 500) throw new Error(`«${style}» does not end`);
    current = send(
      current,
      game.autoplay(current.state, current.ctx, current.register, style, rng),
    );
  }
  return current;
}

describe('the start of the exploration (P-101, P-108)', () => {
  it('lays out one clue per drawn risk at the place of the risk', () => {
    const { state, ctx } = begin();
    expect(state.clues).toHaveLength(14);
    expect(state.clues.map((c) => c.riskId).sort()).toEqual(
      [...ctx.draw.echt, ...ctx.draw.schein].sort(),
    );
    for (const clue of state.clues) {
      const risk = project.risiken.find((r) => r.id === clue.riskId);
      expect(clue.ort).toBe(risk?.ort);
      expect(clue.real).toBe(risk?.art === 'echt');
      expect([...clue.options].sort()).toEqual([-1, 0, 1]);
      expect(clue).toMatchObject({ seen: false, decision: 'offen', fixed: false });
    }
    expect(state).toMatchObject({
      stepsLeft: B.steps,
      extraBought: 0,
      brainstormed: false,
      stage: 'erkunden',
      where: { kind: 'overview' },
    });
    expect(game.isDone(state)).toBe(false);
  });

  it('prepares the suggestions of the AI: three real risks and two apparent ones', () => {
    const { state } = begin();
    expect(state.suggestions).toHaveLength(B.brainstorm.echt + B.brainstorm.schein);
    const real = state.suggestions.filter((id) => id.startsWith('R-'));
    expect(real).toHaveLength(B.brainstorm.echt);
    expect(new Set(state.suggestions).size).toBe(state.suggestions.length);
  });

  it('gives the same layout for the same seed and another for another (M-03)', () => {
    expect(begin().state).toEqual(begin().state);
    const other = begin(emptyRegister(), FULL, 8).state;
    expect(other.clues.map((c) => c.clueId)).not.toEqual(begin().state.clues.map((c) => c.clueId));
  });

  it('keeps what is already in the register and counts it (P-108)', () => {
    const ctx = context();
    const [first, second] = ctx.draw.echt as [string, string];
    const fake = ctx.draw.schein[0] as string;
    let register = addEntry(emptyRegister(), { riskId: first, origin: 'nachmeldung', phase: 1 });
    register = addEntry(register, {
      riskId: second,
      origin: 'erkundung',
      phase: 1,
      sauberFormuliert: false,
      aiUngeprueft: true,
    });
    register = addEntry(register, { riskId: fake, origin: 'erkundung', phase: 1 });
    const table = begin(register);
    const fixed = table.state.clues.filter((c) => c.fixed);
    expect(fixed.map((c) => c.riskId).sort()).toEqual([first, second, fake].sort());
    expect(table.state.suggestions.some((id) => [first, second, fake].includes(id))).toBe(false);
    expect(erkundungCounts(table.state)).toEqual({
      found: 2,
      apparent: 1,
      clean: 1,
      unchecked: 1,
      unexamined: 11,
    });
    const clue = clueOf(table, (c) => c.riskId === first);
    expect(() =>
      send(table, { type: 'visit', ort: clue.ort }, { type: 'examine', clueId: clue.clueId }),
    ).toThrow(GameError);
    const done = send(table, { type: 'finish' });
    expect(done.register).toEqual(register);
  });

  it('starts with a full register: nothing left to find, all points for finding', () => {
    const ctx = context();
    const table = begin(standardRegister(project, ctx.draw, 1));
    expect(erkundungCounts(table.state)).toMatchObject({ found: 10, apparent: 0, clean: 10 });
    const done = send(table, { type: 'finish' }, { type: 'close' });
    expect(game.score(done.state, done.ctx)).toEqual({ points: 6, max: 6 });
  });

  it('refuses to start if a drawn risk has no clue', () => {
    const bare = { ...phase, spiel: { hinweise: phase.spiel.hinweise.slice(0, 3) } };
    expect(() => game.start({ ...context(), phase: bare }, emptyRegister(), FULL)).toThrow(
      /has no clue/,
    );
  });
});

describe('moving and examining (P-102)', () => {
  it('visits a place for free and examines a clue there for one step', () => {
    const start = begin();
    const clue = realClue(start);
    const at = send(start, { type: 'visit', ort: clue.ort });
    expect(at.state.where).toEqual({ kind: 'place', ort: clue.ort });
    expect(at.state.stepsLeft).toBe(B.steps);
    const seen = send(at, { type: 'examine', clueId: clue.clueId });
    expect(seen.state.stepsLeft).toBe(B.steps - 1);
    expect(seen.state.where).toEqual({ kind: 'clue', clueId: clue.clueId });
    expect(clueOf(seen, (c) => c.clueId === clue.clueId).seen).toBe(true);
    expect(seen.events).toEqual(['phase.erkundung.visit', 'phase.erkundung.examine']);
    expect(seen.register).toEqual(emptyRegister());
  });

  it('refuses a place the project does not have, and a clue of another place', () => {
    const start = begin();
    expect(() => send(start, { type: 'visit', ort: 'mond' })).toThrow(/Unknown place/);
    expect(() => send(start, { type: 'visit' })).toThrow(GameError);
    const clue = realClue(start);
    const elsewhere = project.orte.find((o) => o.id !== clue.ort)?.id ?? '';
    expect(() =>
      send(start, { type: 'visit', ort: elsewhere }, { type: 'examine', clueId: clue.clueId }),
    ).toThrow(/is not at/);
    expect(() => send(start, { type: 'examine', clueId: clue.clueId })).toThrow(GameError);
  });

  it('refuses to examine a clue twice or one that is not in this run', () => {
    const start = begin();
    const clue = realClue(start);
    const seen = examine(start, clue);
    expect(() => examine(seen, clue)).toThrow(/already examined/);
    const absent = phase.spiel.hinweise.find(
      (h) => !start.state.clues.some((c) => c.clueId === h.id),
    );
    expect(() => send(start, { type: 'examine', clueId: absent?.id ?? '' })).toThrow(
      /not part of this run/,
    );
    expect(() => send(start, { type: 'examine', clueId: 5 })).toThrow(GameError);
  });

  it('runs out of steps after twelve clues', () => {
    let table = begin();
    for (const clue of table.state.clues.slice(0, B.steps)) table = examine(table, clue);
    expect(table.state.stepsLeft).toBe(0);
    const next = table.state.clues[B.steps] as ClueState;
    expect(() => examine(table, next)).toThrow(/No steps left/);
  });

  it('opens an examined clue again for free, and no other', () => {
    const start = begin();
    const clue = realClue(start);
    const back = send(examine(start, clue), { type: 'overview' });
    expect(back.state.where).toEqual({ kind: 'overview' });
    const again = send(back, { type: 'open', clueId: clue.clueId });
    expect(again.state.where).toEqual({ kind: 'clue', clueId: clue.clueId });
    expect(again.state.stepsLeft).toBe(B.steps - 1);
    expect(() => send(start, { type: 'open', clueId: clue.clueId })).toThrow(/not examined/);
  });

  it('sells two more steps for time, and no third (P-102)', () => {
    const start = begin();
    expect(canBuyStep(start.state)).toBe(true);
    const one = send(start, { type: 'buyStep' });
    expect(one.state.stepsLeft).toBe(B.steps + 1);
    expect(one.gauges.zeit).toBe(FULL.zeit - B.extraSteps.costTime);
    const two = send(one, { type: 'buyStep' });
    expect(two.state.extraBought).toBe(B.extraSteps.max);
    expect(canBuyStep(two.state)).toBe(false);
    expect(() => send(two, { type: 'buyStep' })).toThrow(/No more extra steps/);
    expect(two.events).toEqual(['phase.erkundung.step.buy', 'phase.erkundung.step.buy']);
  });

  it('does not sell a step that would use up the time', () => {
    const poor = begin(emptyRegister(), { ...FULL, zeit: B.extraSteps.costTime });
    expect(canBuyStep(poor.state)).toBe(false);
    expect(() => send(poor, { type: 'buyStep' })).toThrow(/Not enough time/);
    const enough = begin(emptyRegister(), { ...FULL, zeit: B.extraSteps.costTime + 1 });
    expect(send(enough, { type: 'buyStep' }).gauges.zeit).toBe(1);
  });
});

describe('deciding about a clue (P-103, P-104)', () => {
  it('enters a risk with the clean wording', () => {
    const start = begin();
    const clue = realClue(start);
    const done = enter(start, clue);
    expect(findEntry(done.register, clue.riskId)).toMatchObject({
      origin: 'erkundung',
      phase: 1,
      sauberFormuliert: true,
      aiUngeprueft: false,
    });
    expect(clueOf(done, (c) => c.clueId === clue.clueId)).toMatchObject({
      decision: 'aufgenommen',
      clean: true,
      wording: cleanIndex(clue),
    });
    // The clue stays open: it now shows the answer (P-103).
    expect(done.state.where).toEqual({ kind: 'clue', clueId: clue.clueId });
    expect(done.events.at(-1)).toBe('phase.erkundung.enter');
  });

  it('marks an entry with a flawed wording as not clean', () => {
    const start = begin();
    const clue = realClue(start);
    const done = enter(start, clue, flawedIndex(clue));
    expect(findEntry(done.register, clue.riskId)?.sauberFormuliert).toBe(false);
    expect(erkundungCounts(done.state)).toMatchObject({ found: 1, clean: 0 });
  });

  it('takes an apparent risk into the register if the player says so (P-14)', () => {
    const start = begin();
    const clue = apparentClue(start);
    const done = enter(start, clue);
    expect(findEntry(done.register, clue.riskId)).not.toBeNull();
    expect(erkundungCounts(done.state)).toMatchObject({ found: 0, apparent: 1 });
  });

  it('takes one decision per clue and answers at once (P-103)', () => {
    const start = begin();
    const clue = realClue(start);
    const seen = examine(start, clue);
    expect(clueVerdict(clueOf(seen, (c) => c.clueId === clue.clueId))).toBeNull();
    const entered = send(seen, {
      type: 'enter',
      clueId: clue.clueId,
      wording: flawedIndex(clue),
    });
    const decided = clueOf(entered, (c) => c.clueId === clue.clueId);
    expect(decided.judged).toBe(true);
    expect(clueVerdict(decided)).toBe('right');
    expect(reviewOf(decided, entered.ctx)).toMatchObject({
      entered: true,
      correct: true,
      clean: false,
      flaw: wordingOf(entered.ctx, decided, flawedIndex(clue)).flaw,
    });
    // The decision is final: neither a better wording nor a way out.
    expect(() =>
      send(entered, { type: 'enter', clueId: clue.clueId, wording: cleanIndex(clue) }),
    ).toThrow(/already decided/);
    expect(() => send(entered, { type: 'dismiss', clueId: clue.clueId })).toThrow(
      /already decided/,
    );
    const reopened = send(entered, { type: 'overview' }, { type: 'open', clueId: clue.clueId });
    expect(() => send(reopened, { type: 'dismiss', clueId: clue.clueId })).toThrow(
      /already decided/,
    );
    expect(findEntry(reopened.register, clue.riskId)?.sauberFormuliert).toBe(false);
  });

  it('calls a real risk left out wrong, and an apparent one left out right', () => {
    const start = begin();
    const real = realClue(start);
    const apparent = apparentClue(start);
    const done = send(
      examine(start, real),
      { type: 'dismiss', clueId: real.clueId },
      { type: 'visit', ort: apparent.ort },
      { type: 'examine', clueId: apparent.clueId },
      { type: 'dismiss', clueId: apparent.clueId },
    );
    expect(clueVerdict(clueOf(done, (c) => c.clueId === real.clueId))).toBe('wrong');
    expect(clueVerdict(clueOf(done, (c) => c.clueId === apparent.clueId))).toBe('right');
    expect(done.register).toEqual(emptyRegister());
    expect(clueOf(done, (c) => c.clueId === real.clueId)).toMatchObject({
      decision: 'verworfen',
      wording: null,
      clean: false,
    });
    const entered = enter(start, apparent);
    expect(clueVerdict(clueOf(entered, (c) => c.clueId === apparent.clueId))).toBe('wrong');
  });

  it('refuses a decision about a clue that is not open, and a wording that does not exist', () => {
    const start = begin();
    const clue = realClue(start);
    expect(() => send(start, { type: 'enter', clueId: clue.clueId, wording: 0 })).toThrow(
      /is not open/,
    );
    expect(() => send(start, { type: 'dismiss', clueId: clue.clueId })).toThrow(/is not open/);
    const open = examine(start, clue);
    for (const wording of [3, -1, 1.5, '1']) {
      expect(() => send(open, { type: 'enter', clueId: clue.clueId, wording })).toThrow(
        /Unknown wording/,
      );
    }
  });
});

describe('the brainstorming of the AI (P-105)', () => {
  const brainstormed = () => send(begin(), { type: 'ai' }, { type: 'brainstorm' });

  it('costs one step and can be started once', () => {
    const table = brainstormed();
    expect(table.state.where).toEqual({ kind: 'ai' });
    expect(table.state.brainstormed).toBe(true);
    expect(table.state.stepsLeft).toBe(B.steps - B.brainstorm.costSteps);
    expect(table.events.at(-1)).toBe('phase.erkundung.brainstorm');
    expect(() => send(table, { type: 'brainstorm' })).toThrow(/already/);
  });

  it('needs a step', () => {
    let table = begin();
    for (const clue of table.state.clues.slice(0, B.steps)) table = examine(table, clue);
    expect(() => send(table, { type: 'brainstorm' })).toThrow(/No steps left/);
  });

  it('adopts a suggestion unchecked: flagged, and not worded cleanly', () => {
    const table = brainstormed();
    const riskId = table.state.suggestions[0] as string;
    expect(() => send(begin(), { type: 'adopt', riskId })).toThrow(/has not run/);
    const adopted = send(table, { type: 'adopt', riskId });
    expect(findEntry(adopted.register, riskId)).toMatchObject({
      origin: 'erkundung',
      sauberFormuliert: false,
      aiUngeprueft: true,
    });
    expect(clueOf(adopted, (c) => c.riskId === riskId)).toMatchObject({
      decision: 'aufgenommen',
      unchecked: true,
      seen: false,
    });
    expect(adopted.state.stepsLeft).toBe(table.state.stepsLeft);
    expect(() => send(adopted, { type: 'adopt', riskId })).toThrow(/already in the register/);
  });

  it('adopts only what the AI suggested', () => {
    const table = brainstormed();
    const other = clueOf(table, (c) => !table.state.suggestions.includes(c.riskId));
    expect(() => send(table, { type: 'adopt', riskId: other.riskId })).toThrow(/not suggested/);
    expect(() => send(table, { type: 'reject', riskId: other.riskId })).toThrow(/not suggested/);
    expect(() => send(table, { type: 'adopt', riskId: 7 })).toThrow(GameError);
  });

  it('adopts all open suggestions at once, real and apparent', () => {
    const table = brainstormed();
    const first = table.state.suggestions[0] as string;
    const all = send(table, { type: 'reject', riskId: first }, { type: 'adoptAll' });
    expect(all.register.entries.map((e) => e.riskId).sort()).toEqual(
      table.state.suggestions.slice(1).sort(),
    );
    expect(erkundungCounts(all.state).unchecked).toBe(4);
    expect(() => send(all, { type: 'adoptAll' })).toThrow(/Nothing to adopt/);
    expect(() => send(begin(), { type: 'adoptAll' })).toThrow(/has not run/);
  });

  it('rejects a suggestion, also one that was adopted', () => {
    const table = brainstormed();
    const riskId = table.state.suggestions[1] as string;
    const rejected = send(table, { type: 'adopt', riskId }, { type: 'reject', riskId });
    expect(rejected.register).toEqual(emptyRegister());
    expect(clueOf(rejected, (c) => c.riskId === riskId)).toMatchObject({
      decision: 'verworfen',
      unchecked: false,
    });
    expect(rejected.events.slice(-2)).toEqual(['phase.erkundung.adopt', 'phase.erkundung.reject']);
    expect(() => send(rejected, { type: 'reject', riskId })).toThrow(/already rejected/);
  });

  it('replaces the adoption once the clue is examined and decided on the spot', () => {
    const table = brainstormed();
    const riskId = table.state.suggestions.find((id) => id.startsWith('R-')) as string;
    const clue = clueOf(table, (c) => c.riskId === riskId);
    const seen = examine(send(table, { type: 'adopt', riskId }), clue);
    // Looking alone does not check anything.
    expect(findEntry(seen.register, riskId)?.aiUngeprueft).toBe(true);
    expect(() => send(seen, { type: 'adopt', riskId })).toThrow(/decide at the clue/);
    expect(() => send(seen, { type: 'reject', riskId })).toThrow(/decide at the clue/);
    const checked = send(seen, { type: 'enter', clueId: clue.clueId, wording: cleanIndex(clue) });
    expect(findEntry(checked.register, riskId)).toMatchObject({
      sauberFormuliert: true,
      aiUngeprueft: false,
    });
    expect(clueOf(checked, (c) => c.riskId === riskId).unchecked).toBe(false);
    expect(checked.register.entries).toHaveLength(1);
  });
});

describe('place by place (P-118)', () => {
  it('starts with the first place that has a clue and opens the others in order', () => {
    const start = fresh();
    const { route } = start.state;
    expect(route).toEqual(
      project.orte.map((o) => o.id).filter((ort) => start.state.clues.some((c) => c.ort === ort)),
    );
    expect(route.length).toBeGreaterThan(1);
    expect(start.state.opened).toBe(1);
    expect(nextPlace(start.state)).toBe(route[1]);
    expect(isLocked(start.state, route[0] as string)).toBe(false);
    expect(isLocked(start.state, route[1] as string)).toBe(true);
    const next = send(start, { type: 'nextPlace' });
    expect(next.state.opened).toBe(2);
    expect(next.state.where).toEqual({ kind: 'place', ort: route[1] });
    expect(next.state.stepsLeft).toBe(B.steps);
    expect(next.events).toEqual(['phase.erkundung.place']);
    expect(isLocked(next.state, route[1] as string)).toBe(false);
  });

  it('refuses a clue or a visit at a place that is not open yet', () => {
    const start = fresh();
    const far = clueOf(start, (c) => isLocked(start.state, c.ort));
    const near = clueOf(start, (c) => !isLocked(start.state, c.ort));
    expect(canExamine(start.state, far)).toBe(false);
    expect(canExamine(start.state, near)).toBe(true);
    expect(() => send(start, { type: 'visit', ort: far.ort })).toThrow(/not open yet/);
    expect(() => send(start, { type: 'fly', clueId: far.clueId })).toThrow(/not open yet/);
    expect(send(start, { type: 'fly', clueId: near.clueId }).state.stepsLeft).toBe(B.steps - 1);
  });

  it('has no next place once all are open', () => {
    const all = begin();
    expect(nextPlace(all.state)).toBeNull();
    expect(() => send(all, { type: 'nextPlace' })).toThrow(/Every place is open/);
  });

  it('asks the AI only after the first place (P-105)', () => {
    const start = fresh();
    expect(canBrainstorm(start.state)).toBe(false);
    expect(() => send(start, { type: 'brainstorm' })).toThrow(/after the first place/);
    const second = send(start, { type: 'nextPlace' });
    expect(canBrainstorm(second.state)).toBe(true);
    const asked = send(second, { type: 'brainstorm' });
    expect(asked.state.brainstormed).toBe(true);
    expect(canBrainstorm(asked.state)).toBe(false);
  });

  it('asks the AI at once if there is only one place to explore', () => {
    // Everything but the clues of one place is in the register already.
    const probe = fresh();
    const keep = probe.state.route[0] as string;
    let register = emptyRegister();
    for (const clue of probe.state.clues.filter((c) => c.ort !== keep)) {
      register = addEntry(register, { riskId: clue.riskId, origin: 'erkundung', phase: 1 });
    }
    const single = fresh(register);
    expect(single.state.route).toEqual([keep]);
    expect(nextPlace(single.state)).toBeNull();
    expect(canBrainstorm(single.state)).toBe(true);
    for (const clue of probe.state.clues.filter((c) => c.ort === keep)) {
      register = addEntry(register, { riskId: clue.riskId, origin: 'erkundung', phase: 1 });
    }
    const full = fresh(register);
    expect(full.state).toMatchObject({ route: [], opened: 0 });
    expect(canBrainstorm(full.state)).toBe(true);
  });
});

describe('finishing and points (P-106, P-107)', () => {
  it('can be finished at any time; then nothing can be changed', () => {
    const start = begin();
    const review = send(start, { type: 'finish' });
    expect(review.state.stage).toBe('auswertung');
    expect(game.isDone(review.state)).toBe(false);
    expect(review.events).toEqual(['phase.erkundung.finish']);
    for (const type of [
      'visit',
      'examine',
      'enter',
      'dismiss',
      'brainstorm',
      'adopt',
      'adoptAll',
      'reject',
      'buyStep',
      'finish',
      'overview',
      'ai',
      'open',
    ]) {
      expect(() => send(review, { type, ort: 'ort-a' })).toThrow(/only «close»/);
    }
    const done = send(review, { type: 'close' });
    expect(game.isDone(done.state)).toBe(true);
    expect(() => send(done, { type: 'close' })).toThrow(/is over/);
    expect(() => send(start, { type: 'close' })).toThrow(GameError);
  });

  it('refuses an input it does not know', () => {
    expect(() => send(begin(), { type: 'dance' })).toThrow(/Unknown input «dance»/);
  });

  it('gives no points for an empty register, and the maximum never changes', () => {
    const start = begin();
    expect(game.score(start.state, start.ctx)).toEqual({ points: 0, max: 6 });
  });

  /** Enters `real` real risks, `clean` of them worded cleanly, and `apparent` apparent ones. */
  function scoreWith(real: number, clean: number, apparent: number): number {
    let table = send(begin(), { type: 'buyStep' }, { type: 'buyStep' });
    for (let i = 0; i < real; i++) {
      const clue = realClue(table, i);
      table = enter(table, clue, i < clean ? cleanIndex(clue) : flawedIndex(clue));
    }
    for (let i = 0; i < apparent; i++) table = enter(table, apparentClue(table, i));
    return game.score(table.state, table.ctx).points;
  }

  it.each([
    [3, 0, 0, 0],
    [4, 0, 0, 2],
    [4, 0, 1, 1],
    [5, 2, 0, 2],
    [6, 3, 0, 4],
    [7, 5, 1, 3],
    [8, 5, 0, 5],
    [8, 6, 0, 6],
    [10, 10, 0, 6],
    [10, 10, 4, 5],
  ])('%i real (%i clean) and %i apparent entries give %i points', (real, clean, fake, points) => {
    expect(scoreWith(real, clean, fake)).toBe(points);
  });

  it('shows in the review what was right and wrong, and only counts the rest (P-106)', () => {
    let table = send(begin(), { type: 'ai' }, { type: 'brainstorm' });
    const real = realClue(table, 0);
    const fake = apparentClue(table, 0);
    const adopted = clueOf(
      table,
      (c) =>
        table.state.suggestions.includes(c.riskId) &&
        c.clueId !== real.clueId &&
        c.clueId !== fake.clueId,
    );
    table = enter(table, real, flawedIndex(real));
    table = enter(table, fake);
    table = send(table, { type: 'adopt', riskId: adopted.riskId });
    const taken = [real.clueId, adopted.clueId];
    const others = table.state.clues.filter((c) => c.real && !taken.includes(c.clueId));
    const [missed, open] = others as [ClueState, ClueState];
    table = send(examine(table, missed), { type: 'dismiss', clueId: missed.clueId });
    table = examine(table, open);
    table = send(table, { type: 'finish' });

    const review = erkundungReview(table.state, table.ctx);
    const item = (clue: ClueState) => review.items.find((i) => i.clue.id === clue.clueId);
    expect(review.items).toHaveLength(5);
    expect(item(real)).toMatchObject({ entered: true, correct: true, clean: false });
    expect(item(real)?.flaw).toBe('Ursache und Ereignis fehlen.');
    expect(item(real)?.wording).toMatch(/^Nur die Folge/);
    expect(item(fake)).toMatchObject({ entered: true, correct: false, flaw: null });
    expect(item(adopted)).toMatchObject({ entered: true, unchecked: true, wording: null });
    expect(item(adopted)?.correct).toBe(adopted.real);
    expect(item(missed)).toMatchObject({ entered: false, correct: false });
    expect(item(open)).toMatchObject({ entered: false, correct: false });
    expect(review.unexamined).toBe(9);
    expect(review.score).toEqual(game.score(table.state, table.ctx));
    expect(review.counts).toEqual(erkundungCounts(table.state));
  });

  it('names the wording of every option of a clue', () => {
    const table = begin();
    const clue = realClue(table);
    const texts = clue.options.map((_, i) => wordingOf(table.ctx, clue, i).text);
    expect(new Set(texts).size).toBe(3);
    expect(wordingOf(table.ctx, clue, cleanIndex(clue))).toMatchObject({ clean: true, flaw: null });
    expect(wordingOf(table.ctx, clue, flawedIndex(clue)).clean).toBe(false);
    expect(() => wordingOf(table.ctx, clue, 9)).toThrow(/Unknown wording/);
  });
});

describe('ways of playing (P-111)', () => {
  it('careful play buys the extra steps, finds every real risk and no apparent one', () => {
    const done = autoplay('sorgfaeltig');
    expect(erkundungCounts(done.state)).toEqual({
      found: 10,
      apparent: 0,
      clean: 10,
      unchecked: 0,
      unexamined: 0,
    });
    expect(game.score(done.state, done.ctx)).toEqual({ points: 6, max: 6 });
    expect(done.gauges.zeit).toBe(FULL.zeit - B.extraSteps.max * B.extraSteps.costTime);
    expect(done.register.entries.map((e) => e.riskId).sort()).toEqual(
      [...done.ctx.draw.echt].sort(),
    );
  });

  it('careful play makes do with twelve steps if time is short', () => {
    const done = autoplay('sorgfaeltig', begin(emptyRegister(), { ...FULL, zeit: 3 }));
    expect(done.gauges.zeit).toBe(3);
    expect(erkundungCounts(done.state).unexamined).toBe(2);
    expect(erkundungCounts(done.state).apparent).toBe(0);
  });

  it('careful play checks what was adopted from the AI and decides it on the spot', () => {
    const table = send(begin(), { type: 'ai' }, { type: 'brainstorm' }, { type: 'adoptAll' });
    expect(erkundungCounts(table.state).unchecked).toBeGreaterThan(0);
    const done = autoplay('sorgfaeltig', table);
    expect(erkundungCounts(done.state)).toMatchObject({ apparent: 0, unchecked: 0 });
    for (const riskId of table.state.suggestions.filter((id) => id.startsWith('R-'))) {
      expect(findEntry(done.register, riskId)?.sauberFormuliert).toBe(true);
    }
  });

  it('every way of playing walks through the places in their order', () => {
    for (const style of PLAY_STYLES) {
      const done = autoplay(style, fresh());
      expect(game.isDone(done.state)).toBe(true);
    }
    const careful = autoplay('sorgfaeltig', fresh());
    expect(careful.state.opened).toBe(careful.state.route.length);
    expect(careful.events.filter((e) => e === 'phase.erkundung.place')).toHaveLength(
      careful.state.route.length - 1,
    );
    // The AI is not ready before the second place, so a hasty player opens it first.
    const hasty = fresh();
    expect(game.autoplay(hasty.state, hasty.ctx, hasty.register, 'riskant', createRng(1))).toEqual({
      type: 'nextPlace',
    });
  });

  it('careful play throws out an apparent risk of the AI unseen if no step is left', () => {
    let table = send(begin(), { type: 'ai' }, { type: 'brainstorm' }, { type: 'adoptAll' });
    const others = table.state.clues.filter((c) => !table.state.suggestions.includes(c.riskId));
    for (const clue of others) table = examine(table, clue);
    expect(table.state.stepsLeft).toBeLessThan(5);
    const done = autoplay('sorgfaeltig', {
      ...table,
      gauges: { ...FULL, zeit: 1 },
      state: { ...table.state, zeit: 1 },
    });
    expect(erkundungCounts(done.state).apparent).toBe(0);
    expect(done.events).toContain('phase.erkundung.reject');
  });

  it('middling play trusts the AI and words carelessly: some points, not all', () => {
    const done = autoplay('vertretbar');
    const counts = erkundungCounts(done.state);
    expect(counts.unchecked).toBe(5);
    expect(counts.apparent).toBe(2);
    const { points, max } = game.score(done.state, done.ctx);
    expect(points).toBeGreaterThan(0);
    expect(points).toBeLessThan(max);
  });

  it('reckless play takes over the list of the AI and leaves', () => {
    const done = autoplay('riskant');
    expect(done.register.entries).toHaveLength(5);
    expect(done.register.entries.every((e) => e.aiUngeprueft)).toBe(true);
    expect(game.score(done.state, done.ctx).points).toBe(0);
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8])('random play always ends (seed %i)', (seed) => {
    const done = autoplay('zufall', begin(emptyRegister(), FULL, seed), seed);
    expect(game.isDone(done.state)).toBe(true);
    const { points, max } = game.score(done.state, done.ctx);
    expect(points).toBeGreaterThanOrEqual(0);
    expect(points).toBeLessThanOrEqual(max);
  });

  it.each([...PLAY_STYLES])('«%s» ends from a full register too', (style) => {
    const full = begin(standardRegister(project, context().draw, 1));
    expect(game.isDone(autoplay(style, full).state)).toBe(true);
  });
});

describe('replay and the whole project', () => {
  it('gives the same state for the same seed and inputs (P-51)', () => {
    const inputs: PhaseInput[] = [];
    const rng = createRng(3);
    let table = begin();
    while (!game.isDone(table.state)) {
      const input = game.autoplay(table.state, table.ctx, table.register, 'zufall', rng);
      inputs.push(input);
      table = send(table, input);
    }
    const again = send(begin(), ...inputs);
    expect(again.state).toEqual(table.state);
    expect(again.register).toEqual(table.register);
    expect(again.gauges).toEqual(table.gauges);
  });

  it('is wired as the game of phase 1', () => {
    expect(PHASE_GAMES[0]).toBe(erkundungGame);
    expect(erkundungGame.id).toBe('erkundung');
  });

  const games: PhaseGame[] = [
    erkundungGame,
    ...(['matrix', 'massnahmen', 'leitstand', 'untersuchung'] as const).map(placeholderGame),
  ];

  it.each([11, 12, 13])('careful play passes the project without a retry (seed %i)', (seed) => {
    const report = simulateProject(makeContent(), games, 'sorgfaeltig', seed);
    expect(report).toMatchObject({ finished: true, retries: 0, collapses: 0 });
  });

  it.each([11, 12, 13])('reckless play does not get through phase 1 (seed %i)', (seed) => {
    const report = simulateProject(makeContent(), games, 'riskant', seed);
    expect(report).toMatchObject({ finished: false, stuckIn: 1 });
  });

  it.each([11, 12, 13])('random play ends one way or the other (seed %i)', (seed) => {
    const report = simulateProject(makeContent(), games, 'zufall', seed);
    expect(typeof report.finished).toBe('boolean');
  });
});

describe('the drone flight in the picture (P-114, P-115)', () => {
  const site = (table: Table) => {
    if (!game.site) throw new Error('the exploration has no site');
    const found = game.site(table.state, table.ctx, table.register);
    return { tour: found.tour ?? [], droneRound: found.droneRound ?? 0 };
  };

  it('flies to a place: examines its clue for one step and opens it, wherever the player was', () => {
    const start = begin();
    const clue = clueOf(start, (c) => !c.fixed);
    const after = send(start, { type: 'fly', clueId: clue.clueId });
    expect(after.state.stepsLeft).toBe(B.steps - 1);
    expect(after.state.where).toEqual({ kind: 'clue', clueId: clue.clueId });
    expect(clueOf(after, (c) => c.clueId === clue.clueId).seen).toBe(true);
    expect(after.events).toEqual(['phase.erkundung.examine']);
  });

  it('flies back to an examined place for nothing, even with an empty battery', () => {
    let table = begin();
    const first = clueOf(table, (c) => !c.fixed);
    table = send(table, { type: 'fly', clueId: first.clueId }, { type: 'overview' });
    table = { ...table, state: { ...table.state, stepsLeft: 0 } };
    const again = send(table, { type: 'fly', clueId: first.clueId });
    expect(again.state.stepsLeft).toBe(0);
    expect(again.state.where).toEqual({ kind: 'clue', clueId: first.clueId });
  });

  it('refuses a flight without battery, to an unknown place and to a risk already entered', () => {
    const empty = begin();
    const clue = clueOf(empty, (c) => !c.fixed);
    const drained = { ...empty, state: { ...empty.state, stepsLeft: 0 } };
    expect(() => send(drained, { type: 'fly', clueId: clue.clueId })).toThrow(GameError);
    expect(() => send(empty, { type: 'fly', clueId: 'H-99' })).toThrow(GameError);
    expect(() => send(empty, { type: 'fly' })).toThrow(GameError);
    const draw = drawRisks(project, 99);
    const known = begin(
      addEntry(emptyRegister(), { riskId: draw.echt[0] as string, origin: 'erkundung', phase: 1 }),
    );
    const fixed = clueOf(known, (c) => c.fixed);
    expect(() => send(known, { type: 'fly', clueId: fixed.clueId })).toThrow(GameError);
  });

  it('puts every clue of the open places on the site, grouped by its place', () => {
    const table = begin();
    const { tour, droneRound } = site(table);
    expect(tour.map((m) => m.siteId).sort()).toEqual(table.state.clues.map((c) => c.clueId).sort());
    expect(droneRound).toBe(0);
    expect(tour.every((m) => !m.marked && !m.judged && m.verdict === null && !m.selected)).toBe(
      true,
    );
    // Clues of one place share a prop; the slots are all different.
    for (const marker of tour) {
      const clue = clueOf(table, (c) => c.clueId === marker.siteId);
      const mate = tour.find((m) => clueOf(table, (c) => c.clueId === m.siteId).ort === clue.ort);
      expect(marker.ort).toBe(mate?.ort);
    }
    expect(new Set(tour.map((m) => m.at?.angle)).size).toBe(tour.length);
  });

  it('marks what the AI suggests once its drone has flown, and the place that is open', () => {
    let table = send(begin(), { type: 'brainstorm' });
    const marked = site(table).tour.filter((m) => m.marked);
    expect(marked).toHaveLength(B.brainstorm.echt + B.brainstorm.schein);
    expect(site(table).droneRound).toBe(1);
    const clue = clueOf(table, (c) => !c.fixed);
    table = send(table, { type: 'fly', clueId: clue.clueId });
    expect(
      site(table)
        .tour.filter((m) => m.selected)
        .map((m) => m.siteId),
    ).toEqual([clue.clueId]);
    table = send(table, { type: 'dismiss', clueId: clue.clueId });
    const pin = site(table).tour.find((m) => m.siteId === clue.clueId);
    expect(pin?.judged).toBe(true);
    // The answer is on the card, so the pin stays the selected one and shows right or wrong.
    expect(pin?.selected).toBe(true);
    expect(pin?.verdict).toBe(clue.real ? 'wrong' : 'right');
    expect(site(send(table, { type: 'overview' })).tour.some((m) => m.selected)).toBe(false);
  });

  it('resolves a pin at once when decided on the spot, and an adopted one only in the review', () => {
    let table = send(begin(), { type: 'brainstorm' }, { type: 'adoptAll' });
    const adopted = clueOf(table, (c) => c.unchecked);
    const own = clueOf(table, (c) => c.real && !c.unchecked);
    table = send(
      table,
      { type: 'fly', clueId: own.clueId },
      { type: 'enter', clueId: own.clueId, wording: cleanIndex(own) },
    );
    const pinOf = (t: Table, id: string) => site(t).tour.find((m) => m.siteId === id);
    expect(pinOf(table, own.clueId)?.verdict).toBe('right');
    expect(pinOf(table, adopted.clueId)).toMatchObject({ judged: true, verdict: null });
    const reviewed = send(table, { type: 'finish' });
    expect(pinOf(reviewed, adopted.clueId)?.verdict).toBe(adopted.real ? 'right' : 'wrong');
  });

  it('shows only the pins of the places that are open (P-118)', () => {
    let table = fresh();
    const first = table.state.route[0] as string;
    const here = table.state.clues.filter((c) => c.ort === first).map((c) => c.clueId);
    expect(
      site(table)
        .tour.map((m) => m.siteId)
        .sort(),
    ).toEqual([...here].sort());
    const before = site(table).tour.map((m) => m.at);
    table = send(table, { type: 'nextPlace' });
    const after = site(table).tour;
    expect(after.length).toBeGreaterThan(here.length);
    // A pin does not move when another place opens.
    expect(after.filter((m) => here.includes(m.siteId)).map((m) => m.at)).toEqual(before);
    // What was adopted at a place still closed shows up in the review.
    let early = send(fresh(), { type: 'nextPlace' }, { type: 'brainstorm' }, { type: 'adoptAll' });
    const hidden = clueOf(early, (c) => c.unchecked && isLocked(early.state, c.ort));
    expect(site(early).tour.some((m) => m.siteId === hidden.clueId)).toBe(false);
    early = send(early, { type: 'finish' });
    expect(site(early).tour.some((m) => m.siteId === hidden.clueId)).toBe(true);
  });

  it('shows right and wrong in the review only for what the player touched', () => {
    let table = begin();
    const real = clueOf(table, (c) => c.real);
    const apparent = clueOf(table, (c) => !c.real);
    table = send(
      table,
      { type: 'fly', clueId: real.clueId },
      { type: 'dismiss', clueId: real.clueId },
      { type: 'fly', clueId: apparent.clueId },
      { type: 'dismiss', clueId: apparent.clueId },
      { type: 'finish' },
    );
    const { tour } = site(table);
    expect(tour.find((m) => m.siteId === real.clueId)?.verdict).toBe('wrong');
    expect(tour.find((m) => m.siteId === apparent.clueId)?.verdict).toBe('right');
    expect(tour.filter((m) => m.verdict === null)).toHaveLength(tour.length - 2);
    expect(tour.some((m) => m.selected)).toBe(false);
  });
});
