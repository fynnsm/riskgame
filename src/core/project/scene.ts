import type { ProjectContent } from '../../content/project-schema.ts';
import { PHASE_COUNT } from '../../content/project-schema.ts';
import type { BuildingModel, FloorRecord } from '../lean.ts';
import { buildingModel } from '../lean.ts';
import type { LotModel, SceneModel } from '../scene.ts';
import type { Stars } from '../scoring.ts';
import type { PhaseRun } from './flow.ts';
import { phaseFloors, phaseStars } from './flow.ts';
import type { PhaseSite } from './phase.ts';
import type { ProjectSave } from './project.ts';
import { isFinished, projectStars } from './project.ts';

/** One floor of the tower and the phase that set it. */
interface SectionFloor {
  record: FloorRecord;
  section: number;
}

/**
 * P-72: the floors of the tower, lowest first. Every accepted phase has left its section;
 * the phase in play adds its floors on top. A phase that is repeated starts again above the
 * sections before it, because only accepted phases are kept (P-22).
 */
export function towerFloors(save: ProjectSave, run: PhaseRun | null): SectionFloor[] {
  const floors: SectionFloor[] = [];
  for (const result of save.results) {
    for (const record of result.floors) floors.push({ record, section: result.phaseNr });
  }
  if (run) for (const record of phaseFloors(run)) floors.push({ record, section: run.phaseNr });
  return floors;
}

function towerModel(content: ProjectContent, floors: readonly SectionFloor[]): BuildingModel {
  const model = buildingModel(
    content.project.gebaeude,
    floors.map((f) => f.record),
  );
  return {
    ...model,
    floors: model.floors.map((floor, i) => ({ ...floor, section: floors[i]?.section ?? 0 })),
  };
}

/** P-72: how the finished tower is celebrated: the average of the stars per phase, rounded. */
export function towerStars(save: ProjectSave): Stars {
  return averageStars(save.results.map((r) => r.stars));
}

function averageStars(stars: readonly number[]): Stars {
  if (stars.length === 0) return 0;
  const average = Math.round(stars.reduce((sum, s) => sum + s, 0) / stars.length);
  return Math.min(3, Math.max(0, average)) as Stars;
}

export interface ProjectSceneOptions {
  /** False while the start page is shown, also for a stored project. */
  entered: boolean;
}

/**
 * P-72: the picture of the project, in the same terms as the picture of the levels, so one
 * view draws both. The project has a single lot: its tower grows through all five phases
 * and shows by lean, damage and warning signs how the project stands.
 */
export function projectSceneModel(
  content: ProjectContent,
  save: ProjectSave | null,
  run: PhaseRun | null,
  options: ProjectSceneOptions,
  site: PhaseSite | null = null,
): SceneModel {
  const lot: LotModel = {
    levelId: content.project.id,
    nummer: 1,
    kind: content.project.gebaeude,
    status: 'open',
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
  if (!save) {
    return { mode: 'city', focus: null, lots: [lot], allCompleted: false, deciding: false };
  }
  if (isFinished(save)) {
    const done: LotModel = {
      ...lot,
      nummer: PHASE_COUNT,
      status: 'done',
      building: towerModel(content, towerFloors(save, null)),
      finished: true,
      stars: towerStars(save),
    };
    return {
      // The closing view belongs to the closing screen; the start page shows the city at rest.
      mode: options.entered ? 'finale' : 'city',
      focus: null,
      lots: [done],
      allCompleted: true,
      deciding: false,
      finaleStars: projectStars(save),
    };
  }
  const playing = options.entered && run !== null;
  const floors = towerFloors(save, playing ? run : null);
  // What a phase ended in shows once its evaluation is reached, as in a level.
  const ended = playing && run.stage === 'result';
  const last = save.phaseNr >= PHASE_COUNT;
  const roofed = ended && run.outcome === 'completed' && last;
  const active: LotModel = {
    ...lot,
    nummer: save.phaseNr,
    status: 'active',
    building: floors.length > 0 || playing ? towerModel(content, floors) : null,
    collapsed: ended && run.outcome === 'collapsed',
    rejected: ended && run.outcome === 'rejected',
    // The roof goes on with the last phase; until then the cranes stay for the next section.
    finished: roofed,
    construction: !ended || (run.outcome === 'completed' && !last),
    // The roof is celebrated with the stars of all five phases, the last one included.
    stars: roofed ? averageStars([...save.results.map((r) => r.stars), phaseStars(run)]) : 0,
    // P-75: the game in play is on the site; it leaves with the game.
    ...(playing && run.stage === 'game' && site
      ? {
          tour: site.tour ?? null,
          droneRound: site.droneRound ?? 0,
          slab: site.slab ?? null,
          plots: site.plots ?? null,
          threat: site.threat ?? null,
          signs: site.signs ?? null,
          annex: site.annex ?? null,
        }
      : {}),
  };
  return {
    mode: playing ? 'level' : 'city',
    focus: playing ? 0 : null,
    lots: [active],
    allCompleted: false,
    deciding: playing && (run.stage === 'situation' || run.stage === 'game'),
  };
}
