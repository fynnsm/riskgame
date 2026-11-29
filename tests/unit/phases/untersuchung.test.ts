import { describe, expect, it } from 'vitest';
import { readProjectFiles } from '../../../scripts/read-project.ts';
import type { UntersuchungSpiel, Verdict } from '../../../src/content/phases/untersuchung.ts';
import {
  selectReleasedEvidence,
  UNTERSUCHUNG_LIMITS,
  untersuchungContent,
  VERDICTS,
} from '../../../src/content/phases/untersuchung.ts';
import type { PhaseContent } from '../../../src/content/project-schema.ts';
import { loadProject } from '../../../src/content/project-load.ts';
import { validateProject, validateProjectJson } from '../../../src/content/project-validate.ts';
import { BALANCE } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import type { UntersuchungState } from '../../../src/core/phases/untersuchung.ts';
import {
  checksLeft,
  currentEvidence,
  drawEvidence,
  findCause,
  findEvidence,
  judge,
  maxPoints,
  ownFindings,
  ownFindingsCount,
  untersuchungGame,
} from '../../../src/core/phases/untersuchung.ts';
import type { PhaseContext, PhaseInput, PlayStyle } from '../../../src/core/project/phase.ts';
import { PLAY_STYLES } from '../../../src/core/project/phase.ts';
import type { Register } from '../../../src/core/project/register.ts';
import {
  addEntry,
  drawRisks,
  emptyRegister,
  flagAiUnchecked,
  rateEntry,
  standardRegister,
} from '../../../src/core/project/register.ts';
import { createRng } from '../../../src/core/rng.ts';
import { simulateProject } from '../../../src/core/project/simulate.ts';
import { RULES } from '../fixtures.ts';
import {
  makeContent,
  makeFiles,
  makePhase,
  makeProject,
  PLACEHOLDERS,
} from '../project/fixtures.ts';
import { makeUntersuchungSpiel } from './untersuchung.fixture.ts';

const B = BALANCE.project.phases.untersuchung;
const GAUGES = { budget: 60, zeit: 60, stabilitaet: 60 };
const game = untersuchungGame;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

function makeCtx(seed = 7, spiel = makeUntersuchungSpiel()): PhaseContext<UntersuchungSpiel> {
  const project = makeProject();
  const phase = { ...makePhase(5), spiel } as PhaseContent<UntersuchungSpiel>;
  return { project, phase, draw: drawRisks(project, 99), seed };
}

interface Table {
  state: UntersuchungState;
  register: Register;
  delta: Record<string, number> | undefined;
  events: string[];
}

function begin(ctx = makeCtx(), register: Register = emptyRegister()): Table {
  const state = game.start(ctx, register, GAUGES) as UntersuchungState;
  return { state, register, delta: undefined, events: [] };
}

function send(table: Table, input: PhaseInput, ctx = makeCtx()): Table {
  const step = game.apply(table.state, input, ctx, table.register, GAUGES);
  return {
    state: step.state as UntersuchungState,
    register: step.register,
    delta: step.delta,
    events: (step.events ?? []).map((e) => e.event),
  };
}

function truth(table: Table, ctx = makeCtx()): Verdict {
  const piece = currentEvidence(table.state, ctx.phase.spiel);
  if (!piece) throw new Error('no piece on the table');
  return piece.befund;
}

function classify(table: Table, verdict: Verdict, ctx = makeCtx()): Table {
  const evidenceId = table.state.evidenceIds[table.state.index] ?? '';
  return send(table, { type: 'classify', evidenceId, verdict }, ctx);
}

/** Plays with the moves of one style until the game is over; returns every input sent. */
function playOut(style: PlayStyle, ctx = makeCtx(), register: Register = emptyRegister()) {
  const rng = createRng(1);
  let table = begin(ctx, register);
  const inputs: PhaseInput[] = [];
  const deltas: Record<string, number>[] = [];
  for (let guard = 0; !game.isDone(table.state); guard++) {
    if (guard > 100) throw new Error('the investigation does not end');
    const input = game.autoplay(table.state, ctx, table.register, style, rng);
    inputs.push(input);
    table = send(table, input, ctx);
    if (table.delta) deltas.push(table.delta);
  }
  return { table, inputs, deltas, score: game.score(table.state, ctx) };
}

/** Judges all pieces rightly and stops where the main cause is asked. */
function toCause(ctx = makeCtx()): Table {
  let table = send(begin(ctx), { type: 'openCase' }, ctx);
  while (table.state.stage === 'evidence') {
    table = send(classify(table, truth(table, ctx), ctx), { type: 'advance' }, ctx);
  }
  return table;
}

describe('the content of the investigation (P-306, IMPORT.md)', () => {
  function broken(mutate: (spiel: Loose) => void): string[] {
    const files = makeFiles() as Loose;
    mutate(files['phase-5.json'].spiel as Loose);
    const result = validateProject(files, RULES);
    return result.ok ? [] : result.errors;
  }

  it('accepts a valid block', () => {
    expect(broken(() => undefined)).toEqual([]);
    const phase = { ...makePhase(5), spiel: makeUntersuchungSpiel() };
    expect(untersuchungContent.checkRules(phase, makeProject(), RULES)).toEqual([]);
  });

  it('accepts what the repository ships, with a pool that covers the draw', () => {
    const result = validateProjectJson(readProjectFiles(), RULES);
    expect(result.ok ? [] : result.errors).toEqual([]);
    const spiel = (result.ok ? result.content.phases[4]?.spiel : null) as UntersuchungSpiel;
    expect(drawEvidence(spiel.beweisstuecke, createRng(1))).toHaveLength(B.evidence);
  });

  it('keeps the minimum pool one piece above the draw for every finding', () => {
    for (const verdict of VERDICTS) {
      expect(UNTERSUCHUNG_LIMITS.minPerVerdict[verdict]).toBeGreaterThan(B.mix[verdict]);
    }
    expect(VERDICTS.reduce((sum, v) => sum + B.mix[v], 0)).toBe(B.evidence);
  });

  it('hides draft evidence in the published build and stays on offer with a full pool (P-64)', () => {
    const spiel = makeUntersuchungSpiel();
    expect(selectReleasedEvidence(spiel)).toEqual({ spiel, available: true });
    // One draft among five pieces of a finding still leaves the pool full.
    (spiel.beweisstuecke[0] as Loose).status = 'entwurf';
    const one = selectReleasedEvidence(spiel);
    expect(one.available).toBe(true);
    expect(one.spiel.beweisstuecke.map((p) => p.id)).not.toContain('B-01');
    expect(one.spiel.hauptursachen).toEqual(spiel.hauptursachen);
    expect(loadProject(makeFiles(), RULES, false).available).toBe(true);
  });

  it('takes the project off offer when too little released evidence remains (P-64)', () => {
    const spiel = makeUntersuchungSpiel();
    for (const piece of spiel.beweisstuecke) {
      if (piece.befund === 'datenschutz') (piece as Loose).status = 'entwurf';
    }
    expect(selectReleasedEvidence(spiel).available).toBe(false);
    const content = makeContent();
    (content.phases[4] as Loose).spiel = spiel;
    expect(loadProject(makeFiles(content), RULES, false).available).toBe(false);
    expect(loadProject(makeFiles(content), RULES, true).available).toBe(true);
  });

  it.each<[string, (spiel: Loose) => void, string]>([
    [
      'an unknown finding',
      (s) => (s.beweisstuecke[0].befund = 'unklar'),
      'phase-5.json, Feld «spiel.beweisstuecke[0].befund»',
    ],
    [
      'an unknown kind of record',
      (s) => (s.beweisstuecke[0].art = 'video'),
      'phase-5.json, Feld «spiel.beweisstuecke[0].art»',
    ],
    [
      'a text that is too long',
      (s) => (s.beweisstuecke[1].inhalt = 'x'.repeat(501)),
      'ist zu lang (501 Zeichen, erlaubt sind 500)',
    ],
    [
      'a missing check result',
      (s) => delete s.beweisstuecke[2].pruefung,
      'phase-5.json, Feld «spiel.beweisstuecke[2].pruefung»',
    ],
    [
      'a missing status',
      (s) => delete s.beweisstuecke[2].status,
      'phase-5.json, Feld «spiel.beweisstuecke[2].status»',
    ],
    ['a missing case', (s) => delete s.fall, 'phase-5.json, Feld «spiel.fall»'],
    ['an unknown field', (s) => (s.extra = 1), 'phase-5.json, Feld «spiel»'],
    [
      'an id of a piece that does not fit the pattern',
      (s) => (s.beweisstuecke[3].id = 'X-1'),
      'spiel.beweisstuecke[3] (X-1).id»: passt nicht zum Muster B-<zweistellige Nummer>',
    ],
    [
      'an id of a piece used twice',
      (s) => (s.beweisstuecke[4].id = 'B-01'),
      'spiel.beweisstuecke»: die ID «B-01» kommt mehrfach vor',
    ],
    [
      'too few pieces of one finding',
      (s) =>
        (s.beweisstuecke = s.beweisstuecke.filter(
          (p: Loose, i: number) => p.befund !== 'datenschutz' || i < 6,
        )),
      'zu wenige Beweisstücke mit dem Befund «datenschutz»: 2, nötig sind mindestens 3',
    ],
    [
      'too few main causes',
      (s) => s.hauptursachen.pop(),
      'spiel.hauptursachen»: braucht 3 bis 4 Einträge, hat aber 2',
    ],
    [
      'too many main causes',
      (s) =>
        s.hauptursachen.push(
          { ...s.hauptursachen[2], id: 'U-4' },
          { ...s.hauptursachen[2], id: 'U-5' },
        ),
      'spiel.hauptursachen»: braucht 3 bis 4 Einträge, hat aber 5',
    ],
    [
      'an id of a main cause that does not fit the pattern',
      (s) => (s.hauptursachen[0].id = 'Ursache'),
      'spiel.hauptursachen[0] (Ursache).id»: passt nicht zum Muster U-<Ziffer>',
    ],
    [
      'an id of a main cause used twice',
      (s) => (s.hauptursachen[1].id = 'U-1'),
      'spiel.hauptursachen»: die ID «U-1» kommt mehrfach vor',
    ],
    [
      'two main causes rated «gut»',
      (s) => s.hauptursachen.push({ ...s.hauptursachen[0], id: 'U-4' }),
      'genau eine Hauptursache muss «gut» sein, es sind 2',
    ],
    [
      'no main cause rated «gut»',
      (s) => (s.hauptursachen[0].einstufung = 'riskant'),
      'genau eine Hauptursache muss «gut» sein, es sind 0',
    ],
    [
      'no main cause rated «vertretbar»',
      (s) => (s.hauptursachen[1].einstufung = 'riskant'),
      'mindestens eine Hauptursache muss «vertretbar» sein',
    ],
    [
      'no main cause rated «riskant»',
      (s) => (s.hauptursachen[2].einstufung = 'vertretbar'),
      'mindestens eine Hauptursache muss «riskant» sein',
    ],
  ])('rejects %s', (_name, mutate, message) => {
    const errors = broken(mutate);
    expect(errors.join('\n')).toContain(message);
  });
});

describe('the draw of the evidence (P-301)', () => {
  it('takes the agreed number of every finding, each piece once', () => {
    const ctx = makeCtx();
    const { state } = begin(ctx);
    expect(state.evidenceIds).toHaveLength(B.evidence);
    expect(new Set(state.evidenceIds).size).toBe(B.evidence);
    for (const verdict of VERDICTS) {
      const count = state.evidenceIds.filter(
        (id) => findEvidence(ctx.phase.spiel, id).befund === verdict,
      ).length;
      expect(count).toBe(B.mix[verdict]);
    }
    expect([...state.causeIds].sort()).toEqual(['U-1', 'U-2', 'U-3']);
  });

  it('is the same for the same seed and differs between seeds', () => {
    expect(begin(makeCtx(7)).state).toEqual(begin(makeCtx(7)).state);
    const orders = new Set([1, 2, 3, 4, 5].map((s) => begin(makeCtx(s)).state.evidenceIds.join()));
    expect(orders.size).toBeGreaterThan(1);
  });

  it('refuses a pool that cannot supply the draw', () => {
    const spiel = makeUntersuchungSpiel();
    spiel.beweisstuecke = spiel.beweisstuecke.filter((p) => p.befund !== 'halluzination');
    expect(() => begin(makeCtx(7, spiel))).toThrow(GameError);
    expect(() => begin(makeCtx(7, spiel))).toThrow(/halluzination/);
  });

  it('refuses content without a right main cause', () => {
    const spiel = makeUntersuchungSpiel();
    spiel.hauptursachen = spiel.hauptursachen.filter((c) => c.einstufung !== 'gut');
    expect(() => begin(makeCtx(7, spiel))).toThrow(/main cause/);
  });
});

describe('judging the evidence (P-300, P-302)', () => {
  it('starts with the case and puts the first piece on the table', () => {
    const table = begin();
    expect(table.state.stage).toBe('brief');
    const opened = send(table, { type: 'openCase' });
    expect(opened.state.stage).toBe('evidence');
    expect(opened.events).toEqual(['phase.untersuchung.open']);
    expect(currentEvidence(opened.state, makeCtx().phase.spiel)?.id).toBe(
      opened.state.evidenceIds[0],
    );
  });

  it('compares a finding with the truth', () => {
    expect(judge('halluzination', 'halluzination')).toBe('right');
    expect(judge('in_ordnung', 'in_ordnung')).toBe('right');
    expect(judge('datenschutz', 'halluzination')).toBe('wrongKind');
    expect(judge('in_ordnung', 'verantwortung')).toBe('wrong');
    expect(judge('verantwortung', 'in_ordnung')).toBe('wrong');
  });

  it('gives full points for the right finding and leaves the gauges alone', () => {
    const opened = send(begin(), { type: 'openCase' });
    const judged = classify(opened, truth(opened));
    expect(judged.state.stage).toBe('verdict');
    expect(judged.state.records).toEqual([
      {
        evidenceId: opened.state.evidenceIds[0],
        verdict: truth(opened),
        result: 'right',
        points: B.points.right,
        checked: false,
      },
    ]);
    expect(judged.delta).toBeUndefined();
    expect(judged.events).toEqual(['phase.untersuchung.classify']);
    expect(judged.register).toBe(opened.register);
  });

  it('gives part of the points for a problem named as another kind', () => {
    let table = send(begin(), { type: 'openCase' });
    while (truth(table) === 'in_ordnung') {
      table = send(classify(table, 'in_ordnung'), { type: 'advance' });
    }
    const other = truth(table) === 'datenschutz' ? 'halluzination' : 'datenschutz';
    const judged = classify(table, other);
    expect(judged.state.records.at(-1)).toMatchObject({
      result: 'wrongKind',
      points: B.points.wrongKind,
    });
    expect(judged.delta).toBeUndefined();
  });

  it('gives nothing for a missed problem or a false alarm, and that costs trust', () => {
    let table = send(begin(), { type: 'openCase' });
    const results: string[] = [];
    while (table.state.stage === 'evidence') {
      const wrong = truth(table) === 'in_ordnung' ? 'datenschutz' : 'in_ordnung';
      table = classify(table, wrong);
      expect(table.delta).toEqual(B.wrongVerdictDelta);
      results.push(table.state.records.at(-1)?.result ?? '');
      table = send(table, { type: 'advance' });
    }
    expect(results).toEqual(Array(B.evidence).fill('wrong'));
    expect(game.score(table.state, makeCtx()).points).toBe(0);
  });

  it('moves on piece by piece and asks for the main cause after the last', () => {
    let table = send(begin(), { type: 'openCase' });
    for (let i = 0; i < B.evidence; i++) {
      expect(table.state.stage).toBe('evidence');
      expect(table.state.index).toBe(i);
      table = send(classify(table, truth(table)), { type: 'advance' });
    }
    expect(table.state.stage).toBe('cause');
    expect(currentEvidence(table.state, makeCtx().phase.spiel)).toBeNull();
  });

  it.each<[string, (table: Table) => PhaseInput, RegExp]>([
    [
      'a finding for another piece',
      () => ({ type: 'classify', evidenceId: 'B-99', verdict: 'datenschutz' }),
      /B-99 is not on the table/,
    ],
    [
      'a finding without a piece',
      () => ({ type: 'classify', verdict: 'datenschutz' }),
      /not on the table/,
    ],
    [
      'an unknown finding',
      (t) => ({ type: 'classify', evidenceId: t.state.evidenceIds[0] ?? '', verdict: 'egal' }),
      /Unknown finding egal/,
    ],
    [
      'a finding that is no text',
      (t) => ({ type: 'classify', evidenceId: t.state.evidenceIds[0] ?? '', verdict: 3 }),
      /Unknown finding 3/,
    ],
    [
      'moving on before a finding',
      () => ({ type: 'advance' }),
      /Cannot «advance» in stage evidence/,
    ],
    [
      'the main cause too early',
      () => ({ type: 'nameCause', causeId: 'U-1' }),
      /Cannot «nameCause»/,
    ],
    ['closing too early', () => ({ type: 'closeCase' }), /Cannot «closeCase»/],
    ['opening the case twice', () => ({ type: 'openCase' }), /Cannot «openCase»/],
    ['an input of the flow', () => ({ type: 'finish' }), /Unknown input «finish»/],
  ])('refuses %s', (_name, input, message) => {
    const table = send(begin(), { type: 'openCase' });
    expect(() => send(table, input(table))).toThrow(GameError);
    expect(() => send(table, input(table))).toThrow(message);
  });

  it('refuses a finding before the case is opened and after a finding is made', () => {
    const table = begin();
    const evidenceId = table.state.evidenceIds[0] ?? '';
    const input = { type: 'classify', evidenceId, verdict: 'datenschutz' };
    expect(() => send(table, input)).toThrow(/stage brief/);
    const judged = send(send(table, { type: 'openCase' }), input);
    expect(() => send(judged, input)).toThrow(/stage verdict/);
    expect(() => send(judged, { type: 'check', evidenceId })).toThrow(/stage verdict/);
  });
});

describe('checking a piece (P-303)', () => {
  it('costs time, is remembered, and shows in the record of the finding', () => {
    const opened = send(begin(), { type: 'openCase' });
    const evidenceId = opened.state.evidenceIds[0] ?? '';
    const checked = send(opened, { type: 'check', evidenceId });
    expect(checked.delta).toEqual(B.checkDelta);
    expect(checked.state.checked).toEqual([evidenceId]);
    expect(checksLeft(checked.state)).toBe(B.checks - 1);
    expect(checked.state.stage).toBe('evidence');
    expect(checked.events).toEqual(['phase.untersuchung.check']);
    expect(classify(checked, truth(checked)).state.records[0]?.checked).toBe(true);
  });

  it('works once per piece only', () => {
    const opened = send(begin(), { type: 'openCase' });
    const evidenceId = opened.state.evidenceIds[0] ?? '';
    const checked = send(opened, { type: 'check', evidenceId });
    expect(() => send(checked, { type: 'check', evidenceId })).toThrow(/already checked/);
    expect(() => send(opened, { type: 'check', evidenceId: 'B-99' })).toThrow(/not on the table/);
  });

  it('runs out after the agreed number of checks', () => {
    let table = send(begin(), { type: 'openCase' });
    for (let i = 0; i < B.checks; i++) {
      table = send(table, { type: 'check', evidenceId: table.state.evidenceIds[i] ?? '' });
      table = send(classify(table, truth(table)), { type: 'advance' });
    }
    expect(checksLeft(table.state)).toBe(0);
    const evidenceId = table.state.evidenceIds[B.checks] ?? '';
    expect(() => send(table, { type: 'check', evidenceId })).toThrow(/No checks left/);
  });
});

describe('the main cause and the report (P-304, P-305)', () => {
  it.each(['gut', 'vertretbar', 'riskant'] as const)(
    'scores the cause rated «%s» and moves the gauges by its rating',
    (rating) => {
      const ctx = makeCtx();
      const table = toCause(ctx);
      const cause = ctx.phase.spiel.hauptursachen.find((c) => c.einstufung === rating);
      const named = send(table, { type: 'nameCause', causeId: cause?.id ?? '' }, ctx);
      expect(named.state.stage).toBe('causeResult');
      expect(named.state.causeId).toBe(cause?.id);
      expect(named.events).toEqual(['phase.untersuchung.cause']);
      const change = B.causeDelta[rating];
      expect(named.delta).toEqual(change === 0 ? undefined : { stabilitaet: change });
      expect(game.score(named.state, ctx)).toEqual({
        points: B.evidence * B.points.right + B.causePoints[rating],
        max: maxPoints(),
      });
    },
  );

  it('refuses a cause that is not offered, or a second one', () => {
    const table = toCause();
    expect(() => send(table, { type: 'nameCause', causeId: 'U-9' })).toThrow(
      /Unknown main cause U-9/,
    );
    expect(() => send(table, { type: 'nameCause' })).toThrow(/Unknown main cause undefined/);
    const named = send(table, { type: 'nameCause', causeId: 'U-1' });
    expect(() => send(named, { type: 'nameCause', causeId: 'U-2' })).toThrow(/stage causeResult/);
    expect(() => findCause(makeCtx().phase.spiel, 'U-9')).toThrow(GameError);
    expect(() => findEvidence(makeCtx().phase.spiel, 'B-99')).toThrow(GameError);
  });

  it('ends with the report on the own register and changes nothing in it', () => {
    const ctx = makeCtx();
    const register = standardRegister(ctx.project, ctx.draw, 4);
    let table = begin(ctx, register);
    expect(game.isDone(table.state)).toBe(false);
    for (const input of playOut('sorgfaeltig', ctx, register).inputs.slice(0, -1)) {
      table = send(table, input, ctx);
    }
    expect(table.state.stage).toBe('report');
    const closed = send(table, { type: 'closeCase' }, ctx);
    expect(closed.events).toEqual(['phase.untersuchung.report']);
    expect(game.isDone(closed.state)).toBe(true);
    expect(closed.register).toBe(register);
    expect(() => send(closed, { type: 'closeCase' }, ctx)).toThrow(/stage done/);
    expect(() => game.autoplay(closed.state, ctx, register, 'sorgfaeltig', createRng(1))).toThrow(
      /over/,
    );
  });

  it('finds nothing in an empty register and nothing in a clean one', () => {
    const project = makeProject();
    const draw = drawRisks(project, 99);
    const none = { aiUnchecked: [], uncheckedRatings: [], apparent: [] };
    expect(ownFindings(emptyRegister(), project)).toEqual({ entries: 0, ...none });
    expect(ownFindings(standardRegister(project, draw, 4), project)).toEqual({
      entries: draw.echt.length,
      ...none,
    });
  });

  it('finds unchecked statements of the AI, unchecked ratings and apparent risks', () => {
    const project = makeProject();
    let register = emptyRegister();
    for (const riskId of ['R-01', 'R-02', 'R-03', 'SR-01']) {
      register = addEntry(register, { riskId, origin: 'erkundung', phase: 1 });
    }
    register = flagAiUnchecked(register, 'R-01');
    register = flagAiUnchecked(register, 'SR-01');
    const rating = { wahrscheinlichkeit: 'hoch', auswirkung: 'hoch' } as const;
    register = rateEntry(register, 'R-02', { ...rating, geprueft: false });
    register = rateEntry(register, 'R-03', { ...rating, geprueft: true });
    const found = ownFindings(register, project);
    expect(found).toEqual({
      entries: 4,
      aiUnchecked: ['R-01', 'SR-01'],
      uncheckedRatings: ['R-02'],
      apparent: ['SR-01'],
    });
    expect(begin(makeCtx(), register).state.own).toEqual(found);
    expect(ownFindingsCount(found)).toBe(4);
    expect(ownFindingsCount(ownFindings(emptyRegister(), project))).toBe(0);
  });
});

describe('points and ways of playing (P-302, P-307, P-65)', () => {
  it('has a maximum that does not depend on how it is played', () => {
    const ctx = makeCtx();
    const max = B.evidence * B.points.right + B.causePoints.gut;
    expect(game.score(begin(ctx).state, ctx)).toEqual({ points: 0, max });
    for (const style of PLAY_STYLES) expect(playOut(style, ctx).score.max).toBe(max);
  });

  it('lets careful play reach every point without touching the gauges', () => {
    const { score, deltas } = playOut('sorgfaeltig');
    expect(score.points).toBe(score.max);
    expect(deltas).toEqual([]);
  });

  it('lets middling play see every problem but name some wrongly', () => {
    const { table, score } = playOut('vertretbar');
    const results = table.state.records.map((r) => r.result);
    expect(results).not.toContain('wrong');
    expect(results).toContain('wrongKind');
    expect(score.points).toBeLessThan(score.max);
    expect(score.points).toBeGreaterThan(score.max / 2);
  });

  it('lets reckless play wave everything through', () => {
    const { table, score, deltas } = playOut('riskant');
    expect(table.state.records.every((r) => r.verdict === 'in_ordnung')).toBe(true);
    expect(score.points).toBe(B.mix.in_ordnung * B.points.right + B.causePoints.riskant);
    const lost = deltas.reduce((sum, d) => sum + (d.stabilitaet ?? 0), 0);
    expect(lost).toBe(
      (B.evidence - B.mix.in_ordnung) * B.wrongVerdictDelta.stabilitaet + B.causeDelta.riskant,
    );
    // Even the worst investigation alone does not bring a phase down from its floor (P-21).
    expect(-lost).toBeLessThan(BALANCE.project.phaseStartFloor);
  });

  it('gives the same state for the same seed and inputs (replay, P-51)', () => {
    for (const style of PLAY_STYLES) {
      const first = playOut(style, makeCtx(11));
      let table = begin(makeCtx(11));
      for (const input of first.inputs) table = send(table, input, makeCtx(11));
      expect(table.state).toEqual(first.table.state);
    }
  });

  it('plays random moves to an end, checks included', () => {
    const checks = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => {
      const ctx = makeCtx(seed);
      const rng = createRng(seed);
      let table = begin(ctx);
      for (let guard = 0; !game.isDone(table.state) && guard < 100; guard++) {
        table = send(table, game.autoplay(table.state, ctx, table.register, 'zufall', rng), ctx);
      }
      expect(game.isDone(table.state)).toBe(true);
      expect(table.state.checked.length).toBeLessThanOrEqual(B.checks);
      return table.state.checked.length;
    });
    expect(Math.max(...checks)).toBeGreaterThan(0);
  });

  it('keeps whole projects running: careful play passes, reckless play repeats', () => {
    const games = [...PLACEHOLDERS.slice(0, 4), untersuchungGame];
    for (const seed of [1, 2, 3]) {
      const careful = simulateProject(makeContent(), games, 'sorgfaeltig', seed);
      expect(careful).toMatchObject({ finished: true, retries: 0 });
      expect(simulateProject(makeContent(), games, 'riskant', seed).retries).toBeGreaterThan(0);
      expect(() => simulateProject(makeContent(), games, 'zufall', seed)).not.toThrow();
    }
  });
});

describe('the investigation as an inspection of the annex (P-81, P-311)', () => {
  const ctx = makeCtx();
  const partsOf = (table: Table) => {
    const annex = game.site?.(table.state, ctx, table.register)?.annex;
    if (!annex) throw new Error('phase 5 has no annex');
    return annex.parts;
  };

  it('has one untouched part per piece, and none to pick before the case is opened', () => {
    const table = begin(ctx);
    const parts = partsOf(table);
    expect(parts.map((p) => p.id)).toEqual(table.state.evidenceIds.map((id) => `part:${id}`));
    expect(parts.every((p) => p.state === 'open' && !p.selected && !p.pickable)).toBe(true);
    // What a part looks like follows its position, not its piece.
    expect(parts[0]?.look).toBe(parts[5]?.look);
  });

  it('offers only the part on the table, and marks it once it is knocked on', () => {
    let table = send(begin(ctx), { type: 'openCase' }, ctx);
    let parts = partsOf(table);
    expect(parts.map((p) => p.selected)).toEqual(parts.map((_, i) => i === 0));
    expect(parts.map((p) => p.pickable)).toEqual(parts.map((_, i) => i === 0));
    const evidenceId = table.state.evidenceIds[0] ?? '';
    table = send(table, { type: 'check', evidenceId }, ctx);
    parts = partsOf(table);
    expect(parts[0]).toMatchObject({ state: 'knocked', selected: true, pickable: false });
  });

  it('offers no knock once the checks are used up', () => {
    const table = send(begin(ctx), { type: 'openCase' }, ctx);
    const spent = {
      ...table,
      state: { ...table.state, checked: ['a', 'b', 'c'].slice(0, B.checks) },
    };
    expect(partsOf(spent).some((p) => p.pickable)).toBe(false);
  });

  it('shows on each part what the finding brought', () => {
    const states = new Set<string>();
    for (const verdict of ['in_ordnung', 'halluzination'] as const) {
      let table = send(begin(ctx), { type: 'openCase' }, ctx);
      while (table.state.stage === 'evidence') {
        const real = truth(table, ctx);
        const index = table.state.index;
        table = classify(table, verdict, ctx);
        const part = partsOf(table)[index];
        const expected =
          verdict === 'in_ordnung'
            ? real === 'in_ordnung'
              ? 'solid'
              : 'missed'
            : real === 'in_ordnung'
              ? 'damaged'
              : 'crumbled';
        expect(part).toMatchObject({ state: expected, selected: false, pickable: false });
        states.add(expected);
        table = send(table, { type: 'advance' }, ctx);
      }
    }
    expect([...states].sort()).toEqual(['crumbled', 'damaged', 'missed', 'solid']);
  });
});
