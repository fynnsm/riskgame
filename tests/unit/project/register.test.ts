import { describe, expect, it } from 'vitest';
import { BALANCE } from '../../../src/core/balance.ts';
import { GameError } from '../../../src/core/game.ts';
import {
  addEntry,
  apparentRisk,
  drawRisks,
  emptyRegister,
  entryScore,
  findEntry,
  findRisk,
  flagAiUnchecked,
  isRegisterConsistent,
  levelValue,
  lifecycle,
  missedRisks,
  rankedEntries,
  rateEntry,
  realRisk,
  removeEntry,
  setMeasure,
  setStatus,
  setTopRisks,
  standardRegister,
} from '../../../src/core/project/register.ts';
import { makeProject } from './fixtures.ts';

const project = makeProject();
const entry = (riskId: string) => ({ riskId, origin: 'erkundung' as const, phase: 1 });
const filled = (...ids: string[]) =>
  ids.reduce((register, id) => addEntry(register, entry(id)), emptyRegister());

describe('drawing the risks of a run (P-12)', () => {
  it('draws the configured number of real and apparent risks, each once', () => {
    const draw = drawRisks(project, 7);
    expect(draw.echt).toHaveLength(BALANCE.project.draw.echt);
    expect(draw.schein).toHaveLength(BALANCE.project.draw.schein);
    expect(new Set([...draw.echt, ...draw.schein]).size).toBe(14);
    expect(draw.echt.every((id) => realRisk(project, id) !== null)).toBe(true);
    expect(draw.schein.every((id) => apparentRisk(project, id) !== null)).toBe(true);
  });

  it('draws the same for the same seed and something else for another', () => {
    expect(drawRisks(project, 7)).toEqual(drawRisks(project, 7));
    expect(drawRisks(project, 7)).not.toEqual(drawRisks(project, 8));
  });

  it('refuses a pool that is too small', () => {
    const small = { ...project, risiken: project.risiken.slice(0, 5) };
    expect(() => drawRisks(small, 1)).toThrow(GameError);
    const noApparent = { ...project, risiken: project.risiken.filter((r) => r.art === 'echt') };
    expect(() => drawRisks(noApparent, 1)).toThrow(GameError);
  });
});

describe('looking up risks', () => {
  it('finds a risk by id and tells real from apparent', () => {
    expect(findRisk(project, 'R-01').titel).toBe('Risiko 1');
    expect(realRisk(project, 'SR-01')).toBeNull();
    expect(apparentRisk(project, 'R-01')).toBeNull();
    expect(realRisk(project, 'nope')).toBeNull();
    expect(apparentRisk(project, 'nope')).toBeNull();
  });

  it('throws for a risk the project does not have', () => {
    expect(() => findRisk(project, 'R-99')).toThrow(GameError);
  });
});

describe('the risk register (P-10)', () => {
  it('adds an entry with empty rating, no measure and status open', () => {
    const register = addEntry(emptyRegister(), entry('R-01'));
    expect(findEntry(register, 'R-01')).toEqual({
      riskId: 'R-01',
      origin: 'erkundung',
      phase: 1,
      sauberFormuliert: true,
      bewertung: null,
      top: false,
      massnahme: null,
      status: 'offen',
      aiUngeprueft: false,
    });
  });

  it('keeps what phase 1 says about wording and unchecked AI input', () => {
    const register = addEntry(emptyRegister(), {
      ...entry('R-02'),
      sauberFormuliert: false,
      aiUngeprueft: true,
    });
    expect(findEntry(register, 'R-02')).toMatchObject({
      sauberFormuliert: false,
      aiUngeprueft: true,
    });
  });

  it('never changes the register it is given', () => {
    const before = filled('R-01');
    const copy = structuredClone(before);
    rateEntry(before, 'R-01', { wahrscheinlichkeit: 'hoch', auswirkung: 'hoch', geprueft: true });
    setMeasure(before, 'R-01', 'vermeiden');
    removeEntry(before, 'R-01');
    expect(before).toEqual(copy);
  });

  it('refuses a second entry for the same risk', () => {
    expect(() => addEntry(filled('R-01'), entry('R-01'))).toThrow(GameError);
  });

  it('rates, gives a measure, sets the status, flags and removes an entry', () => {
    let register = filled('R-01', 'R-02');
    register = rateEntry(register, 'R-01', {
      wahrscheinlichkeit: 'hoch',
      auswirkung: 'mittel',
      geprueft: false,
    });
    register = setMeasure(register, 'R-01', 'uebertragen');
    register = setStatus(register, 'R-01', 'eingetreten');
    register = flagAiUnchecked(register, 'R-01');
    expect(findEntry(register, 'R-01')).toMatchObject({
      bewertung: { wahrscheinlichkeit: 'hoch', auswirkung: 'mittel', geprueft: false },
      massnahme: 'uebertragen',
      status: 'eingetreten',
      aiUngeprueft: true,
    });
    expect(findEntry(flagAiUnchecked(register, 'R-01', false), 'R-01')?.aiUngeprueft).toBe(false);
    expect(findEntry(setMeasure(register, 'R-01', null), 'R-01')?.massnahme).toBeNull();
    expect(removeEntry(register, 'R-01').entries.map((e) => e.riskId)).toEqual(['R-02']);
  });

  it.each([
    [
      'rate',
      () =>
        rateEntry(emptyRegister(), 'R-01', {
          wahrscheinlichkeit: 'tief',
          auswirkung: 'tief',
          geprueft: true,
        }),
    ],
    ['measure', () => setMeasure(emptyRegister(), 'R-01', 'vermeiden')],
    ['status', () => setStatus(emptyRegister(), 'R-01', 'erledigt')],
    ['flag', () => flagAiUnchecked(emptyRegister(), 'R-01')],
    ['remove', () => removeEntry(emptyRegister(), 'R-01')],
    ['top', () => setTopRisks(emptyRegister(), ['R-01'])],
  ])('refuses to %s a risk that is not in the register', (_name, act) => {
    expect(act).toThrow(GameError);
  });

  it('marks exactly the chosen risks as top and unmarks the others', () => {
    let register = filled('R-01', 'R-02', 'R-03');
    register = setTopRisks(register, ['R-01', 'R-02']);
    register = setTopRisks(register, ['R-03']);
    expect(register.entries.filter((e) => e.top).map((e) => e.riskId)).toEqual(['R-03']);
  });

  it('allows at most the configured number of top risks, each once', () => {
    const ids = ['R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06'];
    const register = filled(...ids);
    expect(() => setTopRisks(register, ids)).toThrow(GameError);
    expect(() => setTopRisks(register, ['R-01', 'R-01'])).toThrow(GameError);
    expect(setTopRisks(register, ids.slice(0, 5)).entries.filter((e) => e.top)).toHaveLength(5);
  });

  it('ranks by probability times impact; unrated entries come last, ties keep their order', () => {
    let register = filled('R-01', 'R-02', 'R-03', 'R-04');
    const rate = (id: string, w: 'tief' | 'mittel' | 'hoch', a: 'tief' | 'mittel' | 'hoch') =>
      (register = rateEntry(register, id, {
        wahrscheinlichkeit: w,
        auswirkung: a,
        geprueft: true,
      }));
    rate('R-02', 'hoch', 'hoch');
    rate('R-03', 'mittel', 'mittel');
    rate('R-04', 'mittel', 'mittel');
    expect(rankedEntries(register).map((e) => e.riskId)).toEqual(['R-02', 'R-03', 'R-04', 'R-01']);
    expect(levelValue('tief')).toBe(1);
    expect(levelValue('hoch')).toBe(3);
    expect(entryScore(findEntry(register, 'R-02')!)).toBe(9);
    expect(entryScore(findEntry(register, 'R-01')!)).toBe(0);
  });

  it('lists the real risks of the run that are missing', () => {
    const draw = drawRisks(project, 3);
    const [first, second] = draw.echt;
    const register = filled(first!, second!);
    expect(missedRisks(register, draw)).toEqual(draw.echt.slice(2));
    expect(missedRisks(standardRegister(project, draw, 1), draw)).toEqual([]);
  });
});

describe('checking a stored register (F-704)', () => {
  it('accepts a register built with the functions above', () => {
    expect(isRegisterConsistent(standardRegister(project, drawRisks(project, 1), 3), project)).toBe(
      true,
    );
    expect(isRegisterConsistent(emptyRegister(), project)).toBe(true);
  });

  it('rejects unknown risks, doubled entries and too many top risks', () => {
    expect(isRegisterConsistent(filled('R-99'), project)).toBe(false);
    const one = filled('R-01');
    expect(isRegisterConsistent({ entries: [...one.entries, ...one.entries] }, project)).toBe(
      false,
    );
    const many = filled('R-01', 'R-02', 'R-03', 'R-04', 'R-05', 'R-06');
    expect(
      isRegisterConsistent({ entries: many.entries.map((e) => ({ ...e, top: true })) }, project),
    ).toBe(false);
  });
});

describe('the standard register (P-25, P-16)', () => {
  const draw = drawRisks(project, 11);

  it('is empty before phase 1 and holds every real risk of the run after it', () => {
    expect(standardRegister(project, draw, 0).entries).toEqual([]);
    const after1 = standardRegister(project, draw, 1);
    expect(after1.entries.map((e) => e.riskId)).toEqual(draw.echt);
    expect(after1.entries.every((e) => e.bewertung === null && !e.top)).toBe(true);
  });

  it('rates every risk as it truly is and marks the highest ranked after phase 2', () => {
    const after2 = standardRegister(project, draw, 2);
    for (const e of after2.entries) {
      const risk = realRisk(project, e.riskId)!;
      expect(e.bewertung).toEqual({
        wahrscheinlichkeit: risk.wahrscheinlichkeit,
        auswirkung: risk.auswirkung,
        geprueft: true,
      });
    }
    const top = after2.entries.filter((e) => e.top);
    expect(top).toHaveLength(BALANCE.project.topRisks);
    const lowestTop = Math.min(...top.map(entryScore));
    const highestRest = Math.max(...after2.entries.filter((e) => !e.top).map(entryScore));
    expect(lowestTop).toBeGreaterThanOrEqual(highestRest);
    expect(after2.entries.every((e) => e.massnahme === null)).toBe(true);
  });

  it('gives the top risks their recommended measure from phase 3 on', () => {
    for (const phase of [3, 4, 5]) {
      const register = standardRegister(project, draw, phase);
      for (const e of register.entries) {
        expect(e.massnahme).toBe(e.top ? realRisk(project, e.riskId)!.empfohleneStrategie : null);
      }
    }
  });

  it('refuses a draw that names something else than a real risk', () => {
    expect(() => standardRegister(project, { echt: ['SR-01'], schein: [] }, 2)).toThrow(GameError);
  });
});

describe('the life of every risk (P-40)', () => {
  const draw = drawRisks(project, 5);

  it('reports a careful project as found, rated right and with the fitting measure', () => {
    const life = lifecycle(project, draw, standardRegister(project, draw, 5));
    expect(life.risks.map((r) => r.riskId)).toEqual(draw.echt);
    expect(life.risks.every((r) => r.finding === 'gefunden' && r.rating === 'richtig')).toBe(true);
    expect(life.risks.filter((r) => r.top).every((r) => r.measure === 'empfohlen')).toBe(true);
    expect(life.risks.filter((r) => !r.top).every((r) => r.measure === 'keine')).toBe(true);
    expect(life.falseEntries).toEqual([]);
    expect(life.dismissed).toEqual(draw.schein);
  });

  it('reports an empty register as everything missed', () => {
    const life = lifecycle(project, draw, emptyRegister());
    expect(life.risks.every((r) => r.finding === 'uebersehen' && r.rating === 'keine')).toBe(true);
    expect(life.risks.every((r) => r.measure === 'keine' && !r.top)).toBe(true);
  });

  it('tells late reports, wrong ratings, other measures and apparent risks apart', () => {
    const [a, b, c] = draw.echt as [string, string, string];
    const risk = realRisk(project, a)!;
    const wrong = risk.wahrscheinlichkeit === 'hoch' ? 'tief' : 'hoch';
    const other = risk.empfohleneStrategie === 'akzeptieren' ? 'vermeiden' : 'akzeptieren';
    let register = addEntry(emptyRegister(), { riskId: a, origin: 'nachmeldung', phase: 2 });
    register = rateEntry(register, a, {
      wahrscheinlichkeit: wrong,
      auswirkung: risk.auswirkung,
      geprueft: false,
    });
    register = setMeasure(register, a, other);
    register = setStatus(register, a, 'eingetreten');
    register = flagAiUnchecked(register, a);
    register = addEntry(register, { riskId: b, origin: 'ueberwachung', phase: 4 });
    register = addEntry(register, entry(draw.schein[0]!));
    const life = lifecycle(project, draw, register);
    expect(life.risks.find((r) => r.riskId === a)).toEqual({
      riskId: a,
      finding: 'nachgemeldet',
      rating: 'falsch',
      top: false,
      measure: 'andere',
      status: 'eingetreten',
      aiUngeprueft: true,
    });
    expect(life.risks.find((r) => r.riskId === b)?.finding).toBe('spaet-erkannt');
    expect(life.risks.find((r) => r.riskId === c)?.finding).toBe('uebersehen');
    expect(life.falseEntries).toEqual([draw.schein[0]]);
    expect(life.dismissed).toEqual(draw.schein.slice(1));
  });
});
