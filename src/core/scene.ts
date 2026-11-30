import type { BuildingKind, Level, TourPlace } from '../content/schema.ts';
import type { LevelRun } from './game.ts';
import type { BuildingModel } from './lean.ts';
import { buildingModel } from './lean.ts';
import type { Progress } from './progress.ts';
import { floorRecords, isUnlocked, levelProgress } from './progress.ts';
import type { Stars } from './scoring.ts';
import { starsFor } from './scoring.ts';
import { tourReview } from './tour.ts';
import type { MeasureMark, ThreatMark } from './events.ts';
import { measuresOf, threatOf } from './events.ts';

export type LotStatus = 'locked' | 'open' | 'active' | 'done';

/** One place of the site tour as the picture shows it (M-15). */
export interface TourMarker {
  siteId: string;
  ort: TourPlace;
  /** Whether the AI drone marked the place. */
  marked: boolean;
  /** Before the resolution a place only shows that it was judged, never how. */
  judged: boolean;
  /** Whether the judgement was right; null until the tour is resolved. */
  verdict: 'right' | 'wrong' | null;
  /** True for the place whose card is open. */
  selected: boolean;
  /**
   * P-75: where the place lies if it is not one of the fixed spots of the tour: an angle
   * round the building in radians and the inner (0) or outer (1) ring. `ort` then only
   * picks the prop.
   */
  at?: SiteSlot;
}

/** A position round the building, free of any unit of the picture (P-75). */
export interface SiteSlot {
  angle: number;
  ring: 0 | 1;
}

/** One crate on the slab (P-78). */
export interface SlabCrate {
  id: string;
  /** Column and row of its field, 0 to 2: the column counts from the left, the row from the front. */
  col: number;
  row: number;
  /** `open`: still where the AI put it. `placed`: decided. `checked`: knocked on, its place is true. */
  look: 'open' | 'placed' | 'checked';
  /** The crate the player is holding. */
  selected: boolean;
  /** Strapped down as one of the heaviest. */
  strapped: boolean;
  /** Shown once the slab is inspected; null before. */
  verdict: 'right' | 'near' | 'wrong' | null;
  /**
   * P-158: the field the crate stood on before the inspection moved it to where it belongs;
   * null if it did not move. The view lets it slide from there.
   */
  from: { col: number; row: number } | null;
}

/**
 * P-78: a slab of three by three fields on top of the building, with crates on it. Crates
 * that lie wrongly make it tilt. The view draws it; it knows nothing about what a crate is.
 */
export interface SlabModel {
  crates: SlabCrate[];
  /** Which way the slab tilts and how far, each from -1 to 1; x to the right, z to the front. */
  tilt: { x: number; z: number };
  /** 0 = at rest, up to 3: how much it trembles. */
  strain: number;
  /** False once nothing can be moved any more; the fields then offer no button. */
  movable: boolean;
}

/**
 * P-79: a building plot on the building, for one thing the player builds there. The view
 * spreads the plots over the floors; it knows nothing about what a plot stands for.
 */
export interface PlotSpot {
  id: string;
  /**
   * What stands on the plot. Null: nothing decided yet. `leer`: left empty on purpose.
   * The other three are the building parts of the measures (M-28).
   */
  part: 'leer' | MeasureMark['strategy'] | null;
  /** The plot being decided right now. */
  selected: boolean;
  /** What an event did here: the part held, it broke, or the event found nothing to hit. */
  outcome: 'held' | 'broken' | 'spared' | null;
  /** Whether the plot offers a button in the picture (P-76). */
  pickable: boolean;
}

/**
 * P-80: a sign on the building that something may be wrong there. The game names a fixed
 * slot for it; the view turns slots into floors and faces and knows nothing else about it.
 */
export interface SiteSign {
  id: string;
  /** 0 and up; two signs with the same slot would lie on top of each other. */
  slot: number;
  look: 'riss' | 'lampe' | 'sirene';
  /** 1 to 3: how long it has been showing, and so how large it is drawn. */
  size: number;
  /**
   * `open`: nobody has looked. `found`: something is wrong. `cleared`: nothing was.
   * `watched`: wrong and under watch. `fixed`: repaired. `broken`: it gave way.
   */
  state: 'open' | 'found' | 'cleared' | 'watched' | 'fixed' | 'broken';
  /** The sign waiting for a decision. */
  selected: boolean;
  /** Whether the sign has a button in the picture (P-76). */
  pickable: boolean;
}

/** One part of the annex (P-81). */
export interface AnnexPart {
  id: string;
  look: 'tuer' | 'rohr' | 'tafel' | 'fenster' | 'wand';
  /**
   * `open`: untouched. `knocked`: sounded with the hammer. Then what the inspection brought:
   * `solid` stands, `crumbled` was hollow and fell, `missed` is hollow and still stands,
   * `damaged` was sound and got hurt.
   */
  state: 'open' | 'knocked' | 'solid' | 'crumbled' | 'missed' | 'damaged';
  /** The part being inspected. */
  selected: boolean;
  /** Whether the part has a button in the picture (P-76). */
  pickable: boolean;
}

/** P-81: a small building in front of the tower, made of parts that are inspected one by one. */
export interface AnnexModel {
  parts: AnnexPart[];
}

/** Where a place of the tour lies on the canvas, in CSS pixels from its top left corner. */
export interface MarkerSpot {
  siteId: string;
  x: number;
  y: number;
  /** K-05: a place that only carries words, such as the name of an axis; nothing to pick. */
  label?: boolean;
}

export interface LotModel {
  levelId: string;
  /** Number of the level, 1 to 5; the view derives the time of day from it. */
  nummer: number;
  kind: BuildingKind;
  status: LotStatus;
  building: BuildingModel | null;
  collapsed: boolean;
  /** True while the level is still being played, i.e. while more floors will follow. */
  construction: boolean;
  /** True once the building has passed its inspection: it gets its roof and loses the cranes. */
  finished: boolean;
  /** True if the building stands but failed its inspection; the site is then taped off. */
  rejected: boolean;
  /** Stars of the finished building, 0 otherwise; decides how it is celebrated. */
  stars: Stars;
  /** The places of the site tour while it is walked or resolved; null at any other time. */
  tour: TourMarker[] | null;
  /**
   * P-75: how many rounds the drone has flown. The view flies one whenever the number
   * rises. Absent in the game of five levels, where the drone flies once as the tour begins.
   */
  droneRound?: number;
  /** P-78: the slab with crates on top of the building, while a game plays on it. */
  slab?: SlabModel | null;
  /** P-79: the building plots of the game in play. */
  plots?: PlotSpot[] | null;
  /** P-80: signs on the building, while a game watches it. */
  signs?: SiteSign[] | null;
  /** P-81: the annex in front of the building, while a game inspects it. */
  annex?: AnnexModel | null;
  /** M-28: the event that hangs over the site or has just been resolved; null otherwise. */
  threat: ThreatMark | null;
  /** M-28: the measures taken against events; they stay on the finished building. */
  measures: MeasureMark[];
}

/** What the 3D view should show. Declarative, so the renderer holds no game state. */
export interface SceneModel {
  /** 'finale' is the closing view after all levels; the interface decides when it is shown. */
  mode: 'city' | 'level' | 'finale';
  /** Index of the lot the camera follows in level mode. */
  focus: number | null;
  lots: LotModel[];
  /** True once every level has been completed; the city then shows its closing mood. */
  allCompleted: boolean;
  /** True while the player is reading a situation and choosing; nothing may distract then. */
  deciding: boolean;
  /**
   * P-72: stars the closing view celebrates, where they are not the sum over the lots: the
   * project has one tower for five phases. Absent in the game of five levels.
   */
  finaleStars?: number;
}

/** Pixels of the canvas hidden behind HTML panels, per side. */
export interface SceneInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** What a view can tell about its own performance. All null where it does not draw. */
export interface RenderStats {
  fps: number | null;
  fpsAverage: number | null;
  fpsMinimum: number | null;
  drawCalls: number | null;
  triangles: number | null;
  quality: number | null;
}

/** The contract between the HTML app and any renderer, including the one that draws nothing. */
export interface SceneView {
  render(model: SceneModel): void;
  /** Tells the view which part of the canvas is covered by HTML, so it can frame the scene beside it. */
  setInsets(insets: SceneInsets): void;
  /** Frame rate of the last 30 seconds and the cost of the last frame (L-05, L-09). */
  stats(): RenderStats;
  /** Lets the player turn the camera round the city (G-54); off turns it back. */
  setFreeCamera(free: boolean): void;
  /** Turns the free camera by the given angle in radians; for keys, as dragging is for the pointer. */
  orbit(radians: number): void;
  /** The current picture as a PNG data URL, or null where nothing is drawn (G-54). */
  capture(): string | null;
  /**
   * True while the short sequence after a level plays (B5): the view may move the camera
   * and celebrate. False ends all of that at once, e.g. when the player skips.
   */
  setPresenting(presenting: boolean): void;
  /**
   * Reports where the places of the tour lie on the canvas, whenever that changes, so the
   * interface can put its buttons there (M-15). An empty list means: no tour in the picture.
   */
  onMarkers(listener: ((spots: readonly MarkerSpot[]) => void) | null): void;
  dispose(): void;
}

export interface SceneLevel {
  level: Level;
  available: boolean;
}

export function sceneModel(
  levels: readonly SceneLevel[],
  progress: Progress,
  run: LevelRun | null,
  options: { finale?: boolean; openSite?: string | null } = {},
): SceneModel {
  const order = levels.map((l) => l.level.id);
  let focus: number | null = null;
  const lots = levels.map(({ level, available }, index): LotModel => {
    const kind = level.projekt.gebaeude;
    if (run && run.levelId === level.id) {
      focus = index;
      const ended = run.phase === 'result';
      const touring = run.phase === 'tour' || run.phase === 'tourResult';
      const resolved = run.phase === 'tourResult';
      const tour =
        touring && run.tour
          ? tourReview(run.tour, level).map((item): TourMarker => ({
              siteId: item.site.id,
              ort: item.site.ort,
              marked: item.site.drohne === 'markiert',
              judged: item.judged,
              verdict: resolved ? (item.correct ? 'right' : 'wrong') : null,
              selected: !resolved && item.site.id === (options.openSite ?? null),
            }))
          : null;
      return {
        levelId: level.id,
        nummer: level.nummer,
        kind,
        status: 'active',
        building: buildingModel(kind, floorRecords(run)),
        // What the level ended in only shows once the player has moved on from the last
        // feedback: the collapse, the roof or the tape belong to the result, not to the choice.
        collapsed: ended && run.outcome === 'collapsed',
        construction: !ended,
        finished: ended && run.outcome === 'completed',
        rejected: ended && run.outcome === 'rejected',
        stars: ended ? starsFor(run) : 0,
        tour,
        threat: threatOf(run.events, level, run.phase, run.history.length),
        // A measure belongs to a floor; once the building has fallen there is nothing to hold it.
        measures: ended && run.outcome === 'collapsed' ? [] : measuresOf(run.events),
      };
    }
    const lp = levelProgress(progress, level.id);
    if (lp.completed && lp.best) {
      return {
        levelId: level.id,
        nummer: level.nummer,
        kind,
        status: 'done',
        building: buildingModel(kind, lp.best.floors),
        collapsed: false,
        construction: false,
        finished: true,
        rejected: false,
        stars: lp.best.stars,
        tour: null,
        threat: null,
        measures: lp.best.measures,
      };
    }
    const open = available && isUnlocked(progress, order, level.id);
    return {
      levelId: level.id,
      nummer: level.nummer,
      kind,
      status: open ? 'open' : 'locked',
      building: null,
      collapsed: false,
      construction: false,
      finished: false,
      rejected: false,
      stars: 0,
      tour: null,
      threat: null,
      measures: [],
    };
  });
  const allCompleted = lots.length > 0 && lots.every((lot) => lot.status === 'done');
  let mode: SceneModel['mode'] = 'city';
  if (focus !== null) mode = 'level';
  else if (options.finale && allCompleted) mode = 'finale';
  return {
    mode,
    focus,
    lots,
    allCompleted,
    // An event is weighed as calmly as a situation is read (M-04).
    deciding: run?.phase === 'situation' || run?.phase === 'event',
  };
}
