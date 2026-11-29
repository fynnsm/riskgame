import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { readProjectFiles } from '../../../scripts/read-project.ts';
import { PHASE_CONTENT } from '../../../src/content/phases/index.ts';
import type { PhaseContentModule } from '../../../src/content/phases/module.ts';
import { placeholderContent } from '../../../src/content/phases/module.ts';
import { loadProject, selectPlayableProject } from '../../../src/content/project-load.ts';
import { expectedProjectFiles, isEstimateRight } from '../../../src/content/project-rules.ts';
import type { RealRisk } from '../../../src/content/project-schema.ts';
import { PHASE_IDS, phaseFileName, phaseIdOf } from '../../../src/content/project-schema.ts';
import { projectReport } from '../../../src/content/project-stats.ts';
import { validateProject, validateProjectJson } from '../../../src/content/project-validate.ts';
import { RULES } from '../fixtures.ts';
import { makeContent, makeFiles } from './fixtures.ts';

// Content files are untyped by nature; these tests break them in ways the types would forbid.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

/** Validates the valid project after one change to one of its files. */
function broken(file: string, mutate: (data: Loose) => void): string[] {
  const files = makeFiles() as Loose;
  mutate(files[file] as Loose);
  const result = validateProject(files, RULES);
  return result.ok ? [] : result.errors;
}

describe('a valid project (F-903, P-61)', () => {
  it('is accepted as a whole: the project file and five phase files', () => {
    const result = validateProject(makeFiles(), RULES);
    expect(result).toEqual({ ok: true, content: makeContent(), warnings: [] });
  });

  it('consists of exactly these files', () => {
    expect(expectedProjectFiles()).toEqual([
      'projekt.json',
      'phase-1.json',
      'phase-2.json',
      'phase-3.json',
      'phase-4.json',
      'phase-5.json',
    ]);
    expect(phaseFileName(3)).toBe('phase-3.json');
    expect(PHASE_IDS.map((_, i) => phaseIdOf(i + 1))).toEqual([...PHASE_IDS]);
    expect(() => phaseIdOf(6)).toThrow(/phase 6/i);
    expect(PHASE_CONTENT.map((m) => m.id)).toEqual([...PHASE_IDS]);
  });

  it('is what the repository ships in content/projekt', () => {
    const texts = readProjectFiles();
    expect(Object.keys(texts).sort()).toEqual(expectedProjectFiles().sort());
    const result = validateProjectJson(texts, RULES);
    expect(result.ok ? [] : result.errors).toEqual([]);
  });
});

describe('the project file: one invalid file per rule', () => {
  it.each<[string, (p: Loose) => void, string]>([
    [
      'a wrong schema version',
      (p) => void (p.schemaVersion = 2),
      'projekt.json, Feld «schemaVersion»',
    ],
    ['an unknown field', (p) => void (p.extra = 1), 'projekt.json, Feld «(Datei)»'],
    ['a missing title', (p) => void delete p.titel, 'projekt.json, Feld «titel»'],
    [
      'an id off the pattern',
      (p) => void (p.id = 'kundenportal'),
      'passt nicht zum Muster projekt-<Nummer>',
    ],
    [
      'too few places',
      (p) => void (p.orte = p.orte.slice(0, 2)),
      'braucht 3 bis 6 Orte, hat aber 2',
    ],
    [
      'too many places',
      (p) =>
        void p.orte.push(
          { id: 'ort-f', name: 'F', beschreibung: 'F.' },
          { id: 'ort-g', name: 'G', beschreibung: 'G.' },
        ),
      'braucht 3 bis 6 Orte, hat aber 7',
    ],
    [
      'a place id used twice',
      (p) => void (p.orte[1].id = 'ort-a'),
      'Feld «orte»: die ID «ort-a» kommt mehrfach vor',
    ],
    [
      'a risk id used twice',
      (p) => void (p.risiken[1].id = 'R-01'),
      'Feld «risiken»: die ID «R-01» kommt mehrfach vor',
    ],
    [
      'a real risk off the pattern',
      (p) => void (p.risiken[0].id = 'R-1'),
      'passt nicht zum Muster R-<zweistellige Nummer>',
    ],
    [
      'an apparent risk off the pattern',
      (p) => void (p.risiken[14].id = 'R-77'),
      'passt nicht zum Muster SR-<zweistellige Nummer>',
    ],
    [
      'a risk at an unknown place',
      (p) => void (p.risiken[2].ort = 'keller'),
      'Feld «risiken[2] (R-03).ort»: «keller» ist kein Ort dieses Projekts',
    ],
    [
      'a risk without damage',
      (p) => void (p.risiken[0].schaden = { budget: '0', zeit: '0', stabilitaet: '0' }),
      'ein Risiko braucht mindestens eine negative Wirkung',
    ],
    [
      'a risk whose damage helps',
      (p) => void (p.risiken[0].schaden.stabilitaet = '+klein'),
      'der Schaden eines Risikos darf keine Anzeige verbessern',
    ],
    [
      'an unknown kind of risk',
      (p) => void (p.risiken[0].art = 'vielleicht'),
      'projekt.json, Feld «risiken[0].art»',
    ],
    [
      'an unknown level',
      (p) => void (p.risiken[0].wahrscheinlichkeit = 'riesig'),
      'Feld «risiken[0].wahrscheinlichkeit»',
    ],
    [
      'a real risk without a cause',
      (p) => void delete p.risiken[0].ursache,
      'Feld «risiken[0].ursache»',
    ],
    [
      'an apparent risk without explanation',
      (p) => void delete p.risiken[14].erklaerung,
      'Feld «risiken[14].erklaerung»',
    ],
    [
      'too few real risks',
      (p) => void p.risiken.splice(0, 1),
      'zu wenige echte Risiken: 13, nötig sind mindestens 14 (10 pro Durchgang + 4)',
    ],
    [
      'too few apparent risks',
      (p) => void p.risiken.splice(14, 1),
      'zu wenige Scheinrisiken: 4, nötig sind mindestens 5 (4 pro Durchgang + 1)',
    ],
    [
      'a strategy no risk recommends',
      (p) =>
        void p.risiken.forEach((r: Loose) => {
          if (r.empfohleneStrategie === 'akzeptieren') r.empfohleneStrategie = 'vermindern';
        }),
      'die Strategie «akzeptieren» ist bei keinem Risiko die empfohlene',
    ],
    [
      'AI estimates that are nearly all right',
      (p) =>
        void p.risiken.slice(2, 14).forEach((r: Loose) => {
          r.aiSchaetzung.wahrscheinlichkeit = r.wahrscheinlichkeit;
        }),
      'nur 1 AI-Schätzung(en) weichen von der wahren Einstufung ab, nötig sind mindestens 3',
    ],
    [
      'AI estimates that are nearly all wrong',
      (p) =>
        void p.risiken.slice(0, 12).forEach((r: Loose) => {
          r.aiSchaetzung.auswirkung = r.auswirkung === 'hoch' ? 'tief' : 'hoch';
        }),
      'nur 1 AI-Schätzung(en) treffen die wahre Einstufung, nötig sind mindestens 3',
    ],
  ])('rejects %s and says where', (_name, mutate, message) => {
    const errors = broken('projekt.json', mutate);
    expect(errors.join('\n')).toContain(message);
  });

  it('judges an AI estimate by both of its values', () => {
    const risk = makeContent().project.risiken[0] as RealRisk;
    expect(isEstimateRight(risk)).toBe(true);
    expect(
      isEstimateRight({ ...risk, aiSchaetzung: { ...risk.aiSchaetzung, auswirkung: 'tief' } }),
    ).toBe(false);
    expect(
      isEstimateRight({
        ...risk,
        aiSchaetzung: { ...risk.aiSchaetzung, wahrscheinlichkeit: 'hoch' },
      }),
    ).toBe(false);
  });
});

describe('a phase file: one invalid file per rule', () => {
  it.each<[string, (p: Loose) => void, string]>([
    [
      'a wrong schema version',
      (p) => void (p.schemaVersion = 4),
      'phase-2.json, Feld «schemaVersion»',
    ],
    [
      'an id that does not fit its number',
      (p) => void (p.id = 'phase-3'),
      'Feld «id»: muss «phase-2» sein, weil nummer 2 ist',
    ],
    [
      'a number that does not fit its file',
      (p) => void ((p.nummer = 3), (p.id = 'phase-3')),
      'Feld «nummer»: muss 2 sein, weil die Datei phase-2.json heisst',
    ],
    [
      'the wrong process step',
      (p) => void (p.prozessschritt = 'identifizieren'),
      'Feld «prozessschritt»: muss für Phase 2 «bewerten» sein',
    ],
    [
      'no learning goal',
      (p) => void (p.lernziele = []),
      'Feld «lernziele»: braucht 1 bis 4 Einträge, hat aber 0',
    ],
    [
      'a goal id off the pattern',
      (p) => void (p.lernziele[0].id = 'L2-Z1'),
      '«L2-Z1» passt nicht zum Muster P2-Z<Nummer>',
    ],
    [
      'a goal id used twice',
      (p) => void (p.lernziele[1].id = 'P2-Z1'),
      'Feld «lernziele»: die ID «P2-Z1» kommt mehrfach vor',
    ],
    [
      'too little theory',
      (p) => void (p.theorie = p.theorie.slice(0, 1)),
      'Feld «theorie»: braucht 2 bis 4 Schritte, hat aber 1',
    ],
    [
      'a theory id off the pattern',
      (p) => void (p.theorie[0].id = 'T1'),
      '«T1» passt nicht zum Muster P2-T<Nummer>',
    ],
    [
      'a theory id used twice',
      (p) => void (p.theorie[1].id = 'P2-T1'),
      'Feld «theorie»: die ID «P2-T1» kommt mehrfach vor',
    ],
    [
      'a video from a host that is not allowed',
      (p) =>
        void (p.theorie[0] = {
          typ: 'video',
          id: 'P2-T1',
          titel: 'Film',
          url: 'https://example.com/v',
          dauerSekunden: 60,
          transkript: 'Text.',
        }),
      'phase-2.json, Feld «theorie[0].url»',
    ],
    [
      'a pool smaller than the draw',
      (p) => void (p.situationenProDurchgang = 4),
      'der Pool ist zu klein: 3 Situationen, nötig sind mindestens 4',
    ],
    [
      'a situation id used twice',
      (p) => void (p.situationen[1].id = 'P2-S01'),
      'Feld «situationen»: die ID «P2-S01» kommt mehrfach vor',
    ],
    [
      'a situation id off the pattern',
      (p) => void (p.situationen[0].id = 'L2-S01'),
      'passt nicht zum Muster P2-S<zweistellige Nummer>',
    ],
    [
      'a situation with an unknown goal',
      (p) => void (p.situationen[0].lernziel = 'P2-Z9'),
      '«P2-Z9» ist kein Lernziel dieser Phase',
    ],
    [
      'a situation that breaks the rules of every situation',
      (p) => void p.situationen[0].optionen.forEach((o: Loose) => void (o.einstufung = 'gut')),
      'phase-2.json, Feld «situationen[0] (P2-S01)',
    ],
    [
      'content in the block of a game that is not built',
      (p) => void (p.spiel = { karten: 3 }),
      'phase-2.json, Feld «spiel»',
    ],
    ['a missing block for the game', (p) => void delete p.spiel, 'phase-2.json, Feld «spiel»'],
  ])('rejects %s and says where', (_name, mutate, message) => {
    const errors = broken('phase-2.json', mutate);
    expect(errors.join('\n')).toContain(message);
  });

  it('lists a missing file by name, also the project file', () => {
    const files = makeFiles();
    delete files['phase-4.json'];
    delete files['projekt.json'];
    expect(validateProject(files, RULES)).toEqual({
      ok: false,
      errors: ['projekt.json, Feld «(Datei)»: fehlt', 'phase-4.json, Feld «(Datei)»: fehlt'],
      warnings: [],
    });
  });

  it('lists the problems of all files at once', () => {
    const files = makeFiles() as Loose;
    files['projekt.json'].id = 'x';
    files['phase-1.json'].lernziele = [];
    files['phase-5.json'].titel = '';
    const result = validateProject(files, RULES);
    const errors = result.ok ? [] : result.errors;
    for (const file of ['projekt.json', 'phase-1.json', 'phase-5.json']) {
      expect(errors.some((e) => e.startsWith(`${file}, Feld`))).toBe(true);
    }
  });
});

describe('the rules a phase brings for its own game (P-30)', () => {
  const spielSchema = z.strictObject({ hinweise: z.array(z.strictObject({ risiko: z.string() })) });
  const module: PhaseContentModule<z.infer<typeof spielSchema>> = {
    id: 'erkundung',
    spielSchema,
    checkRules: (phase, project) =>
      phase.spiel.hinweise.flatMap((hint, i) =>
        project.risiken.some((r) => r.id === hint.risiko)
          ? []
          : [
              {
                path: `spiel.hinweise[${i}].risiko`,
                message: `«${hint.risiko}» ist kein Risiko des Projekts`,
                severity: 'error' as const,
              },
              { path: 'spiel', message: 'bitte prüfen', severity: 'warning' as const },
            ],
      ),
  };
  const modules = [module as PhaseContentModule, ...PHASE_CONTENT.slice(1)];
  const withHints = (hints: unknown) => {
    const files = makeFiles() as Loose;
    files['phase-1.json'].spiel = { hinweise: hints };
    return files;
  };

  it('accepts a block that fits the schema and the rules of the phase', () => {
    const result = validateProject(withHints([{ risiko: 'R-03' }]), RULES, modules);
    expect(result.ok).toBe(true);
    expect(result.ok && result.content.phases[0]?.spiel).toEqual({
      hinweise: [{ risiko: 'R-03' }],
    });
  });

  it('reports what the schema of the phase rejects', () => {
    const result = validateProject(withHints([{ risiko: 5 }]), RULES, modules);
    expect(result.ok ? [] : result.errors).toEqual([
      expect.stringContaining('phase-1.json, Feld «spiel.hinweise[0].risiko»'),
    ]);
  });

  it('reports what the rules of the phase reject, errors and warnings apart', () => {
    const result = validateProject(withHints([{ risiko: 'R-99' }]), RULES, modules);
    expect(result).toEqual({
      ok: false,
      errors: [
        'phase-1.json, Feld «spiel.hinweise[0].risiko»: «R-99» ist kein Risiko des Projekts',
      ],
      warnings: ['phase-1.json, Feld «spiel»: bitte prüfen'],
    });
  });

  it('does not run those rules while the project file itself cannot be read', () => {
    const files = withHints([{ risiko: 'R-99' }]);
    delete (files['projekt.json'] as Loose).titel;
    const result = validateProject(files, RULES, modules);
    expect(result.ok ? [] : result.errors).toEqual([
      expect.stringContaining('projekt.json, Feld «titel»'),
    ]);
    expect(result.warnings).toEqual([]);
  });

  it('gives a phase without a game an empty block and no rules', () => {
    const placeholder = placeholderContent('leitstand');
    expect(placeholder.id).toBe('leitstand');
    expect(placeholder.spielSchema.safeParse({}).success).toBe(true);
    expect(placeholder.spielSchema.safeParse({ a: 1 }).success).toBe(false);
    const { project, phases } = makeContent();
    expect(placeholder.checkRules({ ...phases[3]!, spiel: {} }, project, RULES)).toEqual([]);
  });
});

describe('project files as JSON text', () => {
  const texts = () =>
    Object.fromEntries(
      Object.entries(makeFiles()).map(([name, data]) => [name, JSON.stringify(data)]),
    );

  it('accepts the valid project', () => {
    expect(validateProjectJson(texts(), RULES)).toEqual({
      ok: true,
      content: makeContent(),
      warnings: [],
    });
  });

  it('names a file that is not JSON, together with what else is wrong', () => {
    const files = texts();
    files['phase-3.json'] = '{"schemaVersion": 3,';
    const result = validateProjectJson(files, RULES);
    expect(result.ok).toBe(false);
    const errors = result.ok ? [] : result.errors;
    expect(errors[0]).toMatch(/^phase-3\.json, Feld «\(Datei\)»: ist kein gültiges JSON \(.+\)$/);
    expect(errors).toContain('phase-3.json, Feld «(Datei)»: fehlt');
  });

  it('rejects a broken extra file even if the six expected ones are fine', () => {
    const result = validateProjectJson({ ...texts(), 'notizen.json': 'nichts' }, RULES);
    expect(result).toEqual({
      ok: false,
      errors: [expect.stringContaining('notizen.json, Feld «(Datei)»: ist kein gültiges JSON')],
      warnings: [],
    });
  });
});

describe('loading the project and hiding drafts (F-906)', () => {
  it('offers a project whose content is released', () => {
    const loaded = loadProject(makeFiles(), RULES, false);
    expect(loaded).toEqual({ content: makeContent(), available: true, errors: [], warnings: [] });
  });

  it('returns the errors instead of content if a file is invalid, and never throws', () => {
    const files = makeFiles();
    delete files['phase-2.json'];
    expect(loadProject(files, RULES, true)).toEqual({
      content: null,
      available: false,
      errors: ['phase-2.json, Feld «(Datei)»: fehlt'],
      warnings: [],
    });
    expect(loadProject({}, RULES, true).content).toBeNull();
  });

  it('hides draft risks and draft situations unless drafts are switched on', () => {
    const content = makeContent();
    const drafted = {
      project: {
        ...content.project,
        risiken: content.project.risiken.map((r, i) =>
          i === 0 || i === 14 ? { ...r, status: 'entwurf' as const } : r,
        ),
      },
      phases: content.phases.map((p, n) =>
        n === 0
          ? {
              ...p,
              situationen: p.situationen.map((s, i) =>
                i === 0 ? { ...s, status: 'entwurf' as const } : s,
              ),
            }
          : p,
      ),
    };
    const hidden = selectPlayableProject(drafted, false, RULES);
    expect(hidden.content.project.risiken.map((r) => r.id)).not.toContain('R-01');
    expect(hidden.content.project.risiken).toHaveLength(17);
    expect(hidden.content.phases[0]?.situationen.map((s) => s.id)).toEqual(['P1-S02', 'P1-S03']);
    expect(hidden.available).toBe(true);
    const shown = selectPlayableProject(drafted, true, RULES);
    expect(shown).toEqual({ content: drafted, available: true });
  });

  it.each([
    ['real risks', (i: number) => i < 5, false],
    ['apparent risks', (i: number) => i >= 14 && i < 16, false],
  ])('does not offer a project with too few released %s', (_name, isDraft) => {
    const content = makeContent();
    const drafted = {
      ...content,
      project: {
        ...content.project,
        risiken: content.project.risiken.map((r, i) =>
          isDraft(i) ? { ...r, status: 'entwurf' as const } : r,
        ),
      },
    };
    expect(selectPlayableProject(drafted, false, RULES).available).toBe(false);
    expect(selectPlayableProject(drafted, true, RULES).available).toBe(true);
  });

  it('does not offer a project with a phase that cannot draw its situations', () => {
    const content = makeContent();
    const drafted = {
      ...content,
      phases: content.phases.map((p, n) =>
        n === 4
          ? {
              ...p,
              situationen: p.situationen.map((s, i) =>
                i < 2 ? { ...s, status: 'entwurf' as const } : s,
              ),
            }
          : p,
      ),
    };
    expect(selectPlayableProject(drafted, false, RULES).available).toBe(false);
  });

  it('offers what the repository ships only with drafts switched on, while it is all draft', () => {
    const files = Object.fromEntries(
      Object.entries(readProjectFiles()).map(([name, text]) => [name, JSON.parse(text) as unknown]),
    );
    expect(loadProject(files, RULES, true)).toMatchObject({ available: true, errors: [] });
    const allDraft = Object.values(files).every(
      (file) => !JSON.stringify(file).includes('"freigegeben"'),
    );
    expect(loadProject(files, RULES, false).available).toBe(!allDraft);
  });
});

describe('drafts inside the block of a game (P-64, F-906)', () => {
  interface Hints {
    hinweise: { id: string; status: 'entwurf' | 'freigegeben' }[];
  }
  const module: PhaseContentModule<Hints> = {
    id: 'erkundung',
    spielSchema: z.strictObject({
      hinweise: z.array(
        z.strictObject({ id: z.string(), status: z.enum(['entwurf', 'freigegeben']) }),
      ),
    }),
    checkRules: () => [],
    selectReleased: (spiel) => {
      const hinweise = spiel.hinweise.filter((h) => h.status === 'freigegeben');
      return { spiel: { hinweise }, available: hinweise.length >= 2 };
    },
  };
  const modules = [module as PhaseContentModule, ...PHASE_CONTENT.slice(1)];
  const withHints = (drafts: number) => {
    const content = makeContent();
    const hinweise = [1, 2, 3].map((n) => ({
      id: `H-${n}`,
      status: n <= drafts ? ('entwurf' as const) : ('freigegeben' as const),
    }));
    const phases = content.phases.map((p, i) => (i === 0 ? { ...p, spiel: { hinweise } } : p));
    return { ...content, phases };
  };

  it('lets the module of the phase remove its drafts from a published build', () => {
    const selected = selectPlayableProject(withHints(1), false, RULES, modules);
    expect(selected.available).toBe(true);
    expect(selected.content.phases[0]?.spiel).toEqual({
      hinweise: [
        { id: 'H-2', status: 'freigegeben' },
        { id: 'H-3', status: 'freigegeben' },
      ],
    });
    // Phases whose module has nothing to hide keep their block as it is.
    expect(selected.content.phases[1]?.spiel).toEqual({});
  });

  it('does not offer the project if a game has too little released content', () => {
    expect(selectPlayableProject(withHints(2), false, RULES, modules).available).toBe(false);
  });

  it('leaves the block alone while drafts are switched on', () => {
    const content = withHints(3);
    expect(selectPlayableProject(content, true, RULES, modules)).toEqual({
      content,
      available: true,
    });
  });

  it('applies the same when the files are loaded', () => {
    const files = makeFiles(withHints(2));
    expect(loadProject(files, RULES, false, modules)).toMatchObject({ available: false });
    expect(loadProject(files, RULES, true, modules)).toMatchObject({ available: true });
  });
});

describe('the report about the project (F-912, P-62)', () => {
  it('counts risks, drafts, authors, estimates and strategies', () => {
    const content = makeContent();
    const risiken = content.project.risiken.map((r, i) =>
      i < 2 ? { ...r, status: 'entwurf' as const, autor: 'CC' } : r,
    );
    const report = projectReport({ ...content, project: { ...content.project, risiken } });
    expect(report).toContain('## Projekt «Testprojekt» (ein Projekt, fünf Phasen)');
    expect(report).toContain('| Echte Risiken | 14 | 2 | 12 | 2 |');
    expect(report).toContain('| Scheinrisiken | 5 | 0 | 5 | 0 |');
    expect(report).toContain('| Phase 5: Situationen | 3 | 0 | 3 | 0 |');
    expect(report).toContain('Orte: Ort a, Ort b, Ort c, Ort d, Ort e.');
    expect(report).toContain('7 treffen die wahre Einstufung, 7 weichen ab.');
    expect(report).toContain(
      'Empfohlene Strategien: vermeiden 4, vermindern 4, uebertragen 3, akzeptieren 3.',
    );
    expect(report).toContain(
      'Theorie-Karten pro Phase: 2, 2, 2, 2, 2. Situationen pro Durchgang: 2, 2, 2, 2, 2.',
    );
  });
});
