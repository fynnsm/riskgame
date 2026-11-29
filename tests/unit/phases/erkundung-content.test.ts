import { describe, expect, it } from 'vitest';
import { CONTENT_RULES } from '../../../src/core/balance.ts';
import type { ErkundungSpiel } from '../../../src/content/phases/erkundung.ts';
import { cleanWording, erkundungContent } from '../../../src/content/phases/erkundung.ts';
import { validateProject } from '../../../src/content/project-validate.ts';
import { makeFiles, makePhase, makeProject } from '../project/fixtures.ts';
import { makeErkundungSpiel } from './erkundung.fixture.ts';

const RULES = CONTENT_RULES;
type Clue = ErkundungSpiel['hinweise'][number];
// Content files are untyped by nature; these tests break them in ways the types would forbid.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

/** The errors of a project whose phase 1 has the changed block. */
function errorsWith(change: (spiel: ErkundungSpiel, files: Loose) => void): string[] {
  const files = makeFiles() as Loose;
  change(files['phase-1.json'].spiel as ErkundungSpiel, files);
  const result = validateProject(files, RULES);
  return result.ok ? [] : result.errors;
}

const clue = (spiel: ErkundungSpiel, index: number): Clue => spiel.hinweise[index] as Clue;

describe('the content of the exploration (P-110)', () => {
  it('accepts one clue per risk of the project', () => {
    const result = validateProject(makeFiles(), RULES);
    expect(result.ok).toBe(true);
    const spiel = result.ok ? (result.content.phases[0]?.spiel as ErkundungSpiel) : null;
    expect(spiel?.hinweise).toHaveLength(19);
  });

  it('is the module of phase 1', () => {
    expect(erkundungContent.id).toBe('erkundung');
    const project = makeProject();
    const phase = { ...makePhase(1), spiel: makeErkundungSpiel(project) };
    expect(erkundungContent.checkRules(phase, project, RULES)).toEqual([]);
  });

  it.each<[string, (spiel: Loose) => void, string]>([
    ['an empty block', (s) => void delete s.hinweise, 'phase-1.json, Feld «spiel.hinweise»'],
    [
      'an unknown field',
      (s) => void (s.hinweise[0].extra = 1),
      'phase-1.json, Feld «spiel.hinweise[0]',
    ],
    [
      'an unknown kind of clue',
      (s) => void (s.hinweise[0].art = 'geruecht'),
      'phase-1.json, Feld «spiel.hinweise[0].art»',
    ],
    [
      'an empty text',
      (s) => void (s.hinweise[2].text = ' '),
      'phase-1.json, Feld «spiel.hinweise[2].text»: darf nicht leer sein',
    ],
    [
      'a title that is too long',
      (s) => void (s.hinweise[1].titel = 'x'.repeat(61)),
      'phase-1.json, Feld «spiel.hinweise[1].titel»: ist zu lang (61 Zeichen, erlaubt sind 60)',
    ],
    [
      'a ß in a wording',
      (s) => void (s.hinweise[0].varianten[0].text = 'Das Budget ist groß.'),
      'phase-1.json, Feld «spiel.hinweise[0].varianten[0].text»: enthält ein ß',
    ],
    [
      'an unknown status',
      (s) => void (s.hinweise[0].status = 'fertig'),
      'phase-1.json, Feld «spiel.hinweise[0].status»',
    ],
  ])('rejects %s (schema)', (_name, change, message) => {
    const errors = errorsWith(change);
    expect(errors.some((e) => e.startsWith(message))).toBe(true);
  });

  it('rejects an id that does not fit the pattern', () => {
    expect(errorsWith((s) => void (clue(s, 0).id = 'Hinweis-1'))).toEqual([
      'phase-1.json, Feld «spiel.hinweise[0] (Hinweis-1).id»: passt nicht zum Muster H-<zweistellige Nummer>',
    ]);
  });

  it('rejects an id that is used twice', () => {
    expect(errorsWith((s) => void (clue(s, 1).id = 'H-01'))).toEqual([
      'phase-1.json, Feld «spiel.hinweise»: die ID «H-01» kommt mehrfach vor',
    ]);
  });

  it('rejects a clue for a risk the project does not have', () => {
    expect(errorsWith((s) => void (clue(s, 3).risiko = 'R-99'))).toEqual([
      'phase-1.json, Feld «spiel.hinweise[3] (H-04).risiko»: «R-99» ist kein Risiko des Projekts',
      'phase-1.json, Feld «spiel.hinweise»: für das Risiko «R-04» fehlt ein Hinweis',
    ]);
  });

  it('rejects a risk without a clue', () => {
    expect(errorsWith((s) => void s.hinweise.pop())).toEqual([
      'phase-1.json, Feld «spiel.hinweise»: für das Risiko «SR-05» fehlt ein Hinweis',
    ]);
  });

  it('rejects two clues for the same risk', () => {
    const errors = errorsWith((s) => void s.hinweise.push({ ...clue(s, 0), id: 'H-20' }));
    expect(errors).toEqual([
      'phase-1.json, Feld «spiel.hinweise»: das Risiko «R-01» hat 2 Hinweise, erlaubt ist genau einer',
    ]);
  });

  it('rejects a clue with one or three flawed wordings', () => {
    expect(errorsWith((s) => void clue(s, 0).varianten.pop())).toEqual([
      'phase-1.json, Feld «spiel.hinweise[0] (H-01).varianten»: braucht genau 2 mangelhafte Formulierungen, hat aber 1',
    ]);
    const third = { text: 'Noch eine.', mangel: 'Zu viel.' };
    expect(errorsWith((s) => void clue(s, 0).varianten.push(third))[0]).toContain('hat aber 3');
  });

  it('rejects a real risk with a wording of its own: the clean one comes from the risk', () => {
    expect(errorsWith((s) => void (clue(s, 0).formulierung = 'Eigene Formulierung.'))).toEqual([
      'phase-1.json, Feld «spiel.hinweise[0] (H-01).formulierung»: ist nur bei Scheinrisiken erlaubt; bei echten Risiken stammt die saubere Formulierung aus Ursache, Ereignis und Folge',
    ]);
  });

  it('rejects an apparent risk without a wording that looks clean', () => {
    expect(errorsWith((s) => void delete clue(s, 14).formulierung)).toEqual([
      'phase-1.json, Feld «spiel.hinweise[14] (H-15).formulierung»: fehlt; ein Scheinrisiko braucht eine Formulierung, die sauber aussieht',
    ]);
  });

  it('rejects wordings that say the same', () => {
    const errors = errorsWith((s) => {
      const first = clue(s, 0).varianten[0];
      if (first) clue(s, 0).varianten[1] = { ...first };
    });
    expect(errors).toEqual([
      'phase-1.json, Feld «spiel.hinweise[0] (H-01).varianten»: zwei Formulierungen sind gleich',
    ]);
    const clean = errorsWith((s) => {
      const first = clue(s, 14).varianten[0];
      if (first) first.text = clue(s, 14).formulierung ?? '';
    });
    expect(clean).toHaveLength(1);
  });

  it('rejects a released risk whose clue is still a draft (F-906)', () => {
    expect(errorsWith((s) => void (clue(s, 5).status = 'entwurf'))).toEqual([
      'phase-1.json, Feld «spiel.hinweise[5] (H-06).status»: das Risiko «R-06» ist freigegeben, sein Hinweis aber noch ein Entwurf',
    ]);
  });

  it('lets a draft risk have a released clue or a draft one', () => {
    const errors = errorsWith((s, files) => {
      files['projekt.json'].risiken[5].status = 'entwurf';
      clue(s, 5).status = 'entwurf';
      files['projekt.json'].risiken[6].status = 'entwurf';
    });
    expect(errors).toEqual([]);
  });
});

describe('hiding drafts in the published build (P-64, F-906)', () => {
  it('keeps released clues only; the rules make sure every released risk still has one', () => {
    const project = makeProject();
    const spiel = makeErkundungSpiel(project);
    clue(spiel, 5).status = 'entwurf';
    const phase = { ...makePhase(1), spiel };
    const selected = erkundungContent.selectReleased?.(spiel, phase);
    expect(selected?.available).toBe(true);
    expect(selected?.spiel.hinweise).toHaveLength(18);
    expect(selected?.spiel.hinweise.some((h) => h.id === 'H-06')).toBe(false);
  });

  it('leaves a block without drafts as it is', () => {
    const spiel = makeErkundungSpiel(makeProject());
    const selected = erkundungContent.selectReleased?.(spiel, { ...makePhase(1), spiel });
    expect(selected).toEqual({ spiel, available: true });
  });
});

describe('the clean wording of a risk (P-104)', () => {
  const project = makeProject();
  const spiel = makeErkundungSpiel(project);

  it('joins cause, event and consequence of a real risk', () => {
    const risk = project.risiken[0]!;
    expect(cleanWording(risk, clue(spiel, 0))).toBe('Ursache 1. Ereignis 1. Folge 1.');
  });

  it('is the wording of the clue for an apparent risk', () => {
    const risk = project.risiken[14]!;
    expect(cleanWording(risk, clue(spiel, 14))).toBe('Scheinbar sauber 15.');
  });

  it('falls back to the description if an apparent risk has no wording', () => {
    const risk = project.risiken[14]!;
    const bare = { ...clue(spiel, 14), formulierung: undefined };
    expect(cleanWording(risk, bare)).toBe('Beschreibung 1.');
  });
});
