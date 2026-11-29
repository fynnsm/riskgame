import type { ProjectContent } from '../../content/project-schema.ts';
import { PHASE_COUNT } from '../../content/project-schema.ts';
import type { Option } from '../../content/schema.ts';
import type { PhaseEnv, PhaseRun } from '../../core/project/flow.ts';
import { phaseOptions, phaseSituation } from '../../core/project/flow.ts';
import type { FlowEvent, PhaseGame, PhaseInput } from '../../core/project/phase.ts';
import type { ProjectSave } from '../../core/project/project.ts';
import {
  isFinished,
  isSaveUsable,
  phaseEnv,
  play,
  proceed,
  projectDraw,
  restorePhase,
  startProject,
  withoutInputs,
} from '../../core/project/project.ts';
import { lifecycle } from '../../core/project/register.ts';
import type { Progress } from '../../core/progress.ts';
import { addPlayTime, emptyProgress, withProject } from '../../core/progress.ts';
import type { Logger } from '../../logging/logger.ts';
import { errorData } from '../../logging/logger.ts';
import { buildErrorReport } from '../../logging/report.ts';
import type { ProgressStore } from '../../storage/progress-store.ts';
import type { App, AppEnvironment } from '../app.ts';
import { button, clear, el } from '../dom.ts';
import type { PhaseView } from '../phases/view.ts';
import { errorScreen } from '../screens.ts';
import { T } from '../texts.ts';
import {
  briefingScreen,
  confirmProjectResetScreen,
  feedbackScreen,
  finalScreen,
  lateReportScreen,
  phaseResultScreen,
  projectHud,
  projectMenuScreen,
  registerScreen,
  situationScreen,
  startScreen,
  theoryScreen,
  unavailableScreen,
} from './screens.ts';

/** Longer pauses between two actions do not count as active play time (F-108). */
const IDLE_CAP_MS = 120_000;

export interface ProjectAppOptions {
  root: HTMLElement;
  /** Null if the project files are invalid or missing. */
  content: ProjectContent | null;
  /** False if too little released content remains (F-906). */
  available: boolean;
  contentErrors: string[];
  games: readonly PhaseGame[];
  views: readonly PhaseView[];
  store: ProgressStore;
  logger: Logger;
  env: Pick<
    AppEnvironment,
    'now' | 'timestamp' | 'userAgent' | 'viewport' | 'copyText' | 'reload' | 'nextSeed'
  >;
  build: { version: string; commit: string };
  startupNotices?: string[];
  showDraftLabels?: boolean;
}

type Overlay = 'none' | 'register' | 'menu' | 'confirm-reset' | 'error';

/**
 * The project in five phases, as text (P-02, G-06). It holds no rules: every step goes
 * through `play` and `proceed` in core, and the game of a phase is drawn by its own view.
 */
export function createProjectApp(options: ProjectAppOptions): App {
  const { root, content, games, views, store, logger, env } = options;
  const playable = content !== null && options.available;

  let progress: Progress = emptyProgress();
  let run: PhaseRun | null = null;
  let phase: PhaseEnv | null = null;
  /** True once the player has left the start page of a stored project. */
  let entered = false;
  let overlay: Overlay = 'none';
  let notices: string[] = [...(options.startupNotices ?? [])];
  let lastActionAt = env.now();

  const hudHost = el('div', { class: 'hud-host' });
  const panel = el('main', { class: 'panel' });
  const menuButton = button(T.menu, () => toggle('menu'), { class: 'btn-menu', testId: 'menu' });
  const registerButton = button(T.project.register.open, () => toggle('register'), {
    class: 'btn-menu',
    testId: 'register-open',
  });
  const topBar = el('div', { class: 'top-bar' }, [menuButton, registerButton, hudHost]);

  function addNotice(message: string): void {
    if (!notices.includes(message)) notices.push(message);
  }

  function save(): void {
    if (!store.save(progress)) addNotice(T.notices.saveFailed);
  }

  function setProject(project: ProjectSave | null): void {
    progress = withProject(progress, project);
  }

  /** Counts the time since the last action as play time, but only while a phase is in play. */
  function trackTime(): void {
    const now = env.now();
    if (run) progress = addPlayTime(progress, Math.min(now - lastActionAt, IDLE_CAP_MS));
    lastActionAt = now;
  }

  function logEvents(events: readonly FlowEvent[]): void {
    for (const { event, data } of events) logger.info(event, data);
  }

  function report(): string {
    const project = progress.project;
    return buildErrorReport({
      version: options.build.version,
      commit: options.build.commit,
      time: env.timestamp(),
      userAgent: env.userAgent,
      viewport: env.viewport(),
      renderer: 'none',
      render: { fpsAverage: null, fpsMinimum: null, quality: null },
      playTimeMs: progress.playTimeMs,
      levels: Object.entries(progress.levels).map(([id, lp]) => ({
        id,
        completed: lp.completed,
        stars: lp.best?.stars ?? 0,
        attempts: lp.attempts,
      })),
      run: null,
      project: project
        ? {
            projectId: project.projectId,
            seed: project.seed,
            phaseNr: project.phaseNr,
            attempt: project.attempt,
            checkpoint: project.checkpoint,
            inputs: project.inputs,
            stage: run?.stage ?? (isFinished(project) ? 'finished' : 'none'),
            outcome: run?.outcome ?? 'none',
            gauges: { ...(run?.gauges ?? project.checkpoint.gauges) },
            stars: project.results.map((r) => r.stars),
          }
        : null,
      entries: logger.entries(),
    });
  }

  function copyReport(text: string, status: HTMLElement): void {
    logger.info('report.copy.requested');
    env.copyText(text).then(
      () => {
        logger.info('report.copy.ok');
        status.textContent = T.menuScreen.copied;
      },
      (cause: unknown) => {
        // No clipboard access (permissions, insecure context): the visible text field is the fallback.
        logger.warn('report.copy.failed', errorData(cause));
        status.textContent = T.menuScreen.copyFailed;
      },
    );
  }

  function toggle(target: 'menu' | 'register'): void {
    if (overlay === 'error') return;
    overlay = overlay === target ? 'none' : target;
    logger.info(`project.${target}.${overlay === target ? 'open' : 'close'}`);
    render();
  }

  /** Rebuilds the phase in play from the stored project; gives up what no longer fits (F-704). */
  function openPhase(): void {
    run = null;
    phase = null;
    const project = progress.project;
    if (!content || !project || isFinished(project)) return;
    let restored = restorePhase(content, games, project);
    if (!restored.ok && project.inputs.length > 0) {
      logger.warn('project.restore.failed', { phaseNr: project.phaseNr, reason: restored.reason });
      addNotice(T.project.notices.attemptDropped);
      setProject(withoutInputs(project));
      save();
      restored = restorePhase(content, games, withoutInputs(project));
    }
    if (!restored.ok) {
      logger.error('project.restore.dropped', {
        phaseNr: project.phaseNr,
        reason: restored.reason,
      });
      addNotice(T.project.notices.projectDropped);
      setProject(null);
      save();
      return;
    }
    run = restored.run;
    phase = phaseEnv(content, games, progress.project as ProjectSave);
  }

  function begin(): void {
    if (!content || !playable) return;
    trackTime();
    if (!progress.project) {
      const seed = env.nextSeed();
      setProject(startProject(content, seed));
      logger.info('project.start', { projectId: content.project.id, seed });
      save();
      openPhase();
    } else {
      logger.info('project.resume', {
        phaseNr: progress.project.phaseNr,
        stage: run?.stage ?? 'finished',
      });
    }
    entered = true;
    notices = [];
    render();
  }

  function send(input: PhaseInput): void {
    const project = progress.project;
    if (!project || !run || !phase || overlay !== 'none') return;
    trackTime();
    const played = play(project, run, input, phase);
    run = played.run;
    setProject(played.save);
    logEvents(played.events);
    save();
    render();
  }

  function leaveResult(): void {
    const project = progress.project;
    if (!project || !run) return;
    trackTime();
    const next = proceed(project, run);
    setProject(next.save);
    logEvents(next.events);
    save();
    openPhase();
    render();
  }

  function resetProject(): void {
    logger.info('project.reset');
    setProject(null);
    run = null;
    phase = null;
    entered = false;
    overlay = 'none';
    save();
    render();
  }

  function gameScreen(): HTMLElement {
    const current = run as PhaseRun;
    const env_ = phase as PhaseEnv;
    const view = views[current.phaseNr - 1];
    if (!view) throw new Error(`No view for phase ${current.phaseNr}`);
    return view.render(
      current.game,
      {
        project: env_.project,
        phase: env_.phase,
        draw: env_.draw,
        register: current.register,
        gauges: current.gauges,
        showDraftLabels: options.showDraftLabels ?? false,
      },
      send,
    );
  }

  function buildScreen(): HTMLElement {
    if (overlay === 'menu') {
      return projectMenuScreen(report(), options.build, {
        copy: copyReport,
        back: () => toggle('menu'),
        askReset: progress.project
          ? () => {
              overlay = 'confirm-reset';
              render();
            }
          : undefined,
      });
    }
    if (overlay === 'confirm-reset') {
      return confirmProjectResetScreen({
        yes: resetProject,
        no: () => {
          overlay = 'menu';
          render();
        },
      });
    }
    if (!content || !playable) return unavailableScreen(options.contentErrors);
    const project = progress.project;
    if (overlay === 'register') {
      return registerScreen(
        content.project,
        run?.register ?? project?.checkpoint.register ?? { entries: [] },
        () => toggle('register'),
      );
    }
    if (!project || !entered) return startScreen(content, notices, project !== null, begin);
    if (isFinished(project) || !run || !phase) {
      return finalScreen(
        content,
        project,
        lifecycle(content.project, projectDraw(content, project), project.checkpoint.register),
        progress.playTimeMs,
        { restart: resetProject },
      );
    }
    const current = phase.phase;
    const next = () => send({ type: 'continue' });
    switch (run.stage) {
      case 'briefing':
        return briefingScreen(current, notices, next);
      case 'lateReport':
        return lateReportScreen(content.project, current, run, {
          add: (riskId) => send({ type: 'lateAdd', riskId }),
          next,
        });
      case 'theory':
        return theoryScreen(current, run, { next, skip: () => send({ type: 'skipTheory' }) });
      case 'game':
        return gameScreen();
      case 'situation':
        return situationScreen(
          current,
          run,
          phaseSituation(run, current),
          phaseOptions(run, current),
          (option: Option) => send({ type: 'choose', optionId: option.id }),
          options.showDraftLabels ?? false,
        );
      case 'feedback':
        return feedbackScreen(current, run, next);
      case 'result':
        return phaseResultScreen(current, run, run.phaseNr >= PHASE_COUNT, leaveResult);
    }
  }

  function render(): void {
    try {
      const screen = buildScreen();
      clear(panel);
      panel.append(screen);
      panel.scrollTop = 0;
      clear(hudHost);
      const project = progress.project;
      const inPlay = project !== null && entered && overlay !== 'error';
      if (inPlay) {
        hudHost.append(
          projectHud(run?.gauges ?? project.checkpoint.gauges, run?.lastDelta ?? null),
        );
      }
      registerButton.hidden = !inPlay;
      registerButton.setAttribute('aria-pressed', String(overlay === 'register'));
      menuButton.hidden = overlay === 'error';
      root.dataset.mode = 'project';
      root.dataset.stage = overlay === 'none' && inPlay ? (run?.stage ?? 'final') : 'none';
      root.dataset.phase = project && inPlay ? String(project.phaseNr) : 'none';
      screen.querySelector<HTMLElement>('[data-focus]')?.focus({ preventScroll: true });
    } catch (cause) {
      showFatal(cause);
    }
  }

  function showFatal(cause: unknown): void {
    logger.error('app.fatal', errorData(cause));
    if (overlay === 'error') return;
    overlay = 'error';
    try {
      clear(hudHost);
      clear(panel);
      panel.append(errorScreen(report(), { copy: copyReport, reload: () => env.reload() }));
      menuButton.hidden = true;
      registerButton.hidden = true;
    } catch (inner) {
      // Last resort: even the error page failed. Leave a plain sentence rather than a white page.
      logger.error('app.fatal.render', errorData(inner));
      panel.textContent = `${T.error.heading}. ${T.error.lead}`;
    }
  }

  /** N-104: keys 1 to 4 choose an option, Enter triggers the primary button. */
  function onKeyDown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target as HTMLElement | null;
    const tag = target?.tagName ?? '';
    if (tag === 'TEXTAREA' || tag === 'INPUT') return;
    if (['1', '2', '3', '4'].includes(event.key)) {
      const option = panel.querySelector<HTMLButtonElement>(`button[data-key="${event.key}"]`);
      if (option) {
        event.preventDefault();
        option.click();
      }
      return;
    }
    // On a focused button or link, Enter already does the right thing natively.
    if (event.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A') {
      const primary = panel.querySelector<HTMLButtonElement>('button[data-primary]');
      if (primary) {
        event.preventDefault();
        primary.click();
      }
    }
  }

  function restore(): void {
    const outcome = store.load();
    progress = outcome.progress;
    if (outcome.status === 'invalid') addNotice(T.notices.invalid);
    if (outcome.status === 'outdated') addNotice(T.notices.outdated);
    if (outcome.status === 'migrated' && outcome.droppedRun) addNotice(T.notices.migrated);
    if (outcome.status === 'unavailable') addNotice(T.notices.unavailable);
    const project = progress.project;
    if (!project || !content || !playable) return;
    if (!isSaveUsable(content, project)) {
      logger.warn('project.load.stale', { projectId: project.projectId, phaseNr: project.phaseNr });
      addNotice(T.project.notices.projectDropped);
      setProject(null);
      save();
      return;
    }
    openPhase();
    if (progress.project) {
      logger.info('project.loaded', {
        phaseNr: progress.project.phaseNr,
        stage: run?.stage ?? 'finished',
        inputs: progress.project.inputs.length,
      });
    }
  }

  return {
    start(): void {
      clear(root);
      root.append(topBar, panel);
      // The project is text for now; the picture follows once the phases exist (P-02).
      root.dataset.renderer = 'none';
      restore();
      document.addEventListener('keydown', onKeyDown);
      logger.info('project.ready', { playable, errors: options.contentErrors.length });
      render();
    },
    showFatal,
  };
}
