import { z } from 'zod';
import {
  BUILDING_KINDS,
  cardSchema,
  effectsSchema,
  PROBABILITIES,
  PROCESS_STEPS,
  SCHEMA_VERSION,
  situationSchema,
  STATUSES,
  STRATEGY_IDS,
  text,
  videoSchema,
} from './schema.ts';

/** The five phases of the project, in order. The id names the files of a phase everywhere. */
export const PHASE_IDS = [
  'erkundung',
  'matrix',
  'massnahmen',
  'leitstand',
  'untersuchung',
] as const;
export const PHASE_COUNT = PHASE_IDS.length;

export const PROJECT_FILE = 'projekt.json';
export const phaseFileName = (nummer: number): string => `phase-${nummer}.json`;

export const PROJECT_MAX_LENGTH = {
  titel: 80,
  beschreibung: 400,
  ortName: 40,
  ortBeschreibung: 200,
  risikoTitel: 60,
  ursache: 160,
  ereignis: 160,
  folge: 160,
  scheinBeschreibung: 240,
  scheinErklaerung: 300,
  begruendung: 200,
  einleitung: 400,
  lernzielText: 160,
  quelle: 200,
  autor: 10,
} as const;

const L = PROJECT_MAX_LENGTH;
const levelOfThree = z.enum(PROBABILITIES);

const placeSchema = z.strictObject({
  id: z.string(),
  name: text(L.ortName),
  beschreibung: text(L.ortBeschreibung),
});

/** What the AI says about a risk. It may differ from what is true. */
const estimateSchema = z.strictObject({
  wahrscheinlichkeit: levelOfThree,
  auswirkung: levelOfThree,
  begruendung: text(L.begruendung),
});

const realRiskSchema = z.strictObject({
  art: z.literal('echt'),
  id: z.string(),
  titel: text(L.risikoTitel),
  ort: z.string(),
  /** The clean wording of a risk has three parts: cause, event, consequence. */
  ursache: text(L.ursache),
  ereignis: text(L.ereignis),
  folge: text(L.folge),
  wahrscheinlichkeit: levelOfThree,
  auswirkung: levelOfThree,
  aiSchaetzung: estimateSchema,
  /** What the risk does to the gauges if it happens and nothing was done about it. */
  schaden: effectsSchema,
  empfohleneStrategie: z.enum(STRATEGY_IDS),
  quelle: text(L.quelle).optional(),
  autor: text(L.autor),
  status: z.enum(STATUSES),
});

/** Looks like a risk and is none: a problem that already exists, a certainty, or an invention. */
const apparentRiskSchema = z.strictObject({
  art: z.literal('schein'),
  id: z.string(),
  titel: text(L.risikoTitel),
  ort: z.string(),
  beschreibung: text(L.scheinBeschreibung),
  erklaerung: text(L.scheinErklaerung),
  aiSchaetzung: estimateSchema,
  quelle: text(L.quelle).optional(),
  autor: text(L.autor),
  status: z.enum(STATUSES),
});

export const projectSchema = z.strictObject({
  schemaVersion: z.literal(SCHEMA_VERSION),
  id: z.string(),
  titel: text(L.titel),
  beschreibung: text(L.beschreibung),
  /** The building that stands for the project in the picture. */
  gebaeude: z.enum(BUILDING_KINDS),
  orte: z.array(placeSchema),
  risiken: z.array(z.discriminatedUnion('art', [realRiskSchema, apparentRiskSchema])),
});

/**
 * One phase file. `spiel` holds what only the game of this phase needs; its schema comes
 * from the module of the phase (src/content/phases), so the five can change independently.
 */
export function phaseSchema<G extends z.ZodType>(spiel: G) {
  return z.strictObject({
    schemaVersion: z.literal(SCHEMA_VERSION),
    id: z.string(),
    nummer: z.number().int().min(1).max(PHASE_COUNT),
    titel: text(L.titel),
    prozessschritt: z.enum(PROCESS_STEPS),
    einleitung: text(L.einleitung),
    lernziele: z.array(z.strictObject({ id: z.string(), text: text(L.lernzielText) })),
    theorie: z.array(z.discriminatedUnion('typ', [cardSchema, videoSchema])),
    situationenProDurchgang: z.number().int().min(0),
    situationen: z.array(situationSchema),
    spiel,
  });
}

export type PhaseId = (typeof PHASE_IDS)[number];
export type RiskLevel = (typeof PROBABILITIES)[number];
export type Project = z.infer<typeof projectSchema>;
export type Place = Project['orte'][number];
export type Risk = Project['risiken'][number];
export type RealRisk = Extract<Risk, { art: 'echt' }>;
export type ApparentRisk = Extract<Risk, { art: 'schein' }>;
export type AiEstimate = RealRisk['aiSchaetzung'];
/** A phase file; `G` is the content of its game, known to the module of the phase only. */
export type PhaseContent<G = unknown> = Omit<
  z.infer<ReturnType<typeof phaseSchema<z.ZodUnknown>>>,
  'spiel'
> & {
  spiel: G;
};

/** Everything the project mode plays: the frame with its risks, and the five phases in order. */
export interface ProjectContent {
  project: Project;
  phases: PhaseContent[];
}

export function phaseIdOf(nummer: number): PhaseId {
  const id = PHASE_IDS[nummer - 1];
  if (id === undefined) throw new RangeError(`There is no phase ${nummer}`);
  return id;
}
