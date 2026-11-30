import type { ProjectContent } from '../../content/project-schema.ts';
import { PHASE_COUNT } from '../../content/project-schema.ts';
import type { Option } from '../../content/schema.ts';
import type { PhaseEnv, PhaseRun } from '../../core/project/flow.ts';
import { phaseOptions, phaseSite, phaseSituation } from '../../core/project/flow.ts';
import type { FlowEvent, PhaseGame, PhaseInput } from '../../core/project/phase.ts';
import { projectSceneModel, towerFloors } from '../../core/project/scene.ts';
import type { MarkerSpot, RenderStats, SceneView } from '../../core/scene.ts';
import type { Gauges } from '../../core/gauges.ts';
import { applyPoints, criticalGauges } from '../../core/gauges.ts';
import { GAUGE_KEYS } from '../../content/schema.ts';
import type { Sound } from '../../audio/sound.ts';
import { TUNING } from '../../render/tuning.ts';
import type { SettingsStore } from '../../storage/settings-store.ts';
import type { ProjectSave } from '../../core/project/project.ts';
import {
  isFinished,
  isSaveUsable,
  phaseEnv,
  phaseSteps,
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
import { button, clear, el, icon } from '../dom.ts';
import type { PhaseView, PhaseViewContext } from '../phases/view.ts';
import { errorScreen, previewGauges } from '../screens.ts';
import { T } from '../texts.ts';
import {
  briefingScreen,
  confirmProjectResetScreen,
  feedbackScreen,
  finalScreen,
  lateReportScreen,
  phaseBar,
  phaseResultScreen,
  projectDebug,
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
    | 'now'
    | 'timestamp'
    | 'userAgent'
    | 'viewport'
    | 'copyText'
    | 'reload'
    | 'nextSeed'
    | 'reducedMotion'
  >;
  build: { version: string; commit: string };
  /** 'none' in the simple mode (G-06), '3d' where the tower is drawn (P-72). */
  rendererName: string;
  /** Called once with the element the 3D canvas goes into. */
  createView(host: HTMLElement): SceneView;
  sound: Sound;
  settings: SettingsStore;
  startupNotices?: string[];
  showDraftLabels?: boolean;
  /** L-09: `?debug=1` shows what the picture costs. */
  debug?: boolean;
}

type Overlay = 'none' | 'register' | 'menu' | 'confirm-reset' | 'error';

/**
 * The project in five phases. It holds no rules: every step goes through `play` and
 * `proceed` in core, and the game of a phase is drawn by its own view. The tower behind the
 * text is drawn by the same view as the levels, from a model core derives (P-72); without
 * it everything stays playable as text (G-06).
 */
export function createProjectApp(options: ProjectAppOptions): App {
  const { root, content, games, views, store, logger, env, sound } = options;
  const playable = content !== null && options.available;

  let progress: Progress = emptyProgress();
  let run: PhaseRun | null = null;
  let phase: PhaseEnv | null = null;
  /** True once the player has left the start page of a stored project. */
  let entered = false;
  let overlay: Overlay = 'none';
  let notices: string[] = [...(options.startupNotices ?? [])];
  let lastActionAt = env.now();
  let view: SceneView | null = null;
  /** G-63: the text can be folded away so the tower is seen. */
  let sheet: 'open' | 'collapsed' = 'open';
  let sheetTimer = 0;

  /** True if there is a picture to look at; false in the simple mode. */
  const hasPicture = (): boolean => view !== null && options.rendererName !== 'none';

  const canvasHost = el('div', { class: 'canvas-host', attrs: { 'aria-hidden': 'true' } });
  const debugHost = el('div', { class: 'debug-host' });
  /**
   * P-76: one button per place of the game, laid over its pin in the picture. Pointer only:
   * the card of the game offers the same by keyboard, so these stay out of its way.
   */
  const markerHost = el('div', { class: 'tour-markers', attrs: { 'aria-hidden': 'true' } });
  const hudHost = el('div', { class: 'hud-host' });
  const phaseHost = el('div', { class: 'phase-host' });
  const panel = el('main', { class: 'panel' });
  const menuButton = button('', () => toggle('menu'), { class: 'btn-menu', testId: 'menu' });
  // On a narrow phone only the symbol is shown; the word stays for screen readers (A5).
  menuButton.append(
    el('span', { class: 'menu-symbol', text: T.menuSymbol, attrs: { 'aria-hidden': 'true' } }),
    el('span', { class: 'menu-word', text: T.menu }),
  );
  const registerButton = button('', () => toggle('register'), {
    class: 'btn-menu btn-mute',
    testId: 'register-open',
  });
  // A list as symbol; on a narrow phone the word is hidden to the eye only, as for the menu.
  registerButton.append(
    icon([{ d: 'M5 6h14' }, { d: 'M5 12h14' }, { d: 'M5 18h9' }], 'btn-icon'),
    el('span', { class: 'menu-word', text: T.project.register.open }),
  );
  const muteButton = button('', () => toggleMute(), { class: 'btn-menu btn-mute', testId: 'mute' });
  const sheetButton = button('', () => setSheet(sheet === 'open' ? 'collapsed' : 'open'), {
    class: 'btn-sheet',
    testId: 'sheet-toggle',
  });
  const topBar = el('div', { class: 'top-bar' }, [
    menuButton,
    muteButton,
    registerButton,
    phaseHost,
    hudHost,
  ]);

  /** F-802: always visible, and the choice is remembered. */
  function paintMute(): void {
    const muted = sound.isMuted();
    clear(muteButton);
    const shapes = [
      { d: 'M3 9v6h4l5 4V5L7 9H3z', filled: true },
      muted ? { d: 'M4 3l17 18' } : { d: 'M16 8.5a5 5 0 0 1 0 7' },
    ];
    muteButton.append(
      icon(shapes, 'btn-icon'),
      el('span', { class: 'menu-word', text: muted ? T.sound.off : T.sound.on }),
    );
    muteButton.setAttribute('aria-label', T.sound.label);
    muteButton.setAttribute('aria-pressed', String(muted));
    muteButton.dataset.muted = String(muted);
  }

  function toggleMute(): void {
    const muted = !sound.isMuted();
    sound.setMuted(muted);
    logger.info('sound.muted', { muted });
    if (!options.settings.save({ muted })) addNotice(T.notices.saveFailed);
    paintMute();
  }

  function setSheet(next: 'open' | 'collapsed'): void {
    window.clearTimeout(sheetTimer);
    sheet = next;
    root.dataset.sheet = sheet;
    sheetButton.textContent = sheet === 'open' ? T.sheet.collapse : T.sheet.expand;
    sheetButton.setAttribute('aria-expanded', String(sheet === 'open'));
    logger.info('sheet.toggled', { open: sheet === 'open' });
    // The camera frames the tower in what is free; wait for the layout to settle.
    window.setTimeout(updateInsets, 0);
    window.setTimeout(updateInsets, 260);
  }

  /** G-63: on a phone the text folds away by itself for a moment when the tower changes. */
  function glimpseTower(seconds: number): void {
    const tall = !window.matchMedia('(min-width: 900px) and (min-aspect-ratio: 5/4)').matches;
    if (!tall || !hasPicture() || env.reducedMotion || sheet === 'collapsed') return;
    setSheet('collapsed');
    sheetTimer = window.setTimeout(() => setSheet('open'), seconds * 1000);
  }

  /**
   * The canvas fills the window and the HTML floats above it. The view is told which part
   * is covered, so it frames the tower in what remains visible.
   */
  function updateInsets(): void {
    if (!view) return;
    const host = canvasHost.getBoundingClientRect();
    const card = panel.getBoundingClientRect();
    // D-07: the sheet is as tall as its text needs; the button to fold it sits on its edge.
    root.style.setProperty('--sheet-now', `${Math.max(0, host.bottom - card.top)}px`);
    const bar = topBar.getBoundingClientRect();
    const top = Math.max(0, bar.bottom - host.top);
    // K-06: on a phone the note of a game in the picture hangs right below the gauges.
    root.style.setProperty('--bar-now', `${top}px`);
    // A panel that leaves most of the width free sits at the side; otherwise it is the bottom sheet.
    const atSide = card.left - host.left > host.width * 0.35;
    view.setInsets(
      atSide
        ? { top, right: Math.max(0, host.right - card.left), bottom: 0, left: 0 }
        : { top, right: 0, bottom: Math.max(0, host.bottom - card.top), left: 0 },
    );
  }

  const noStats: RenderStats = {
    fps: null,
    fpsAverage: null,
    fpsMinimum: null,
    drawCalls: null,
    triangles: null,
    quality: null,
  };

  function renderDebug(): void {
    if (!options.debug) return;
    const floors = progress.project ? towerFloors(progress.project, entered ? run : null) : [];
    clear(debugHost);
    debugHost.append(projectDebug(view?.stats() ?? noStats, floors.length));
  }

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
      renderer: view ? options.rendererName : 'none',
      render: (() => {
        const stats = view?.stats() ?? noStats;
        return {
          fpsAverage: stats.fpsAverage,
          fpsMinimum: stats.fpsMinimum,
          quality: stats.quality,
        };
      })(),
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
    const before = run;
    const played = play(project, run, input, phase);
    run = played.run;
    setProject(played.save);
    logEvents(played.events);
    save();
    accompany(before, run);
    render();
  }

  /**
   * Sound and a look at the tower for what an input changed. Every sound goes with
   * something that is also shown (F-803).
   */
  function accompany(before: PhaseRun, after: PhaseRun): void {
    if (after.history.length > before.history.length) sound.play('choice');
    const floorSet =
      after.history.length > before.history.length ||
      (after.gameFloor !== null && before.gameFloor === null);
    if (floorSet) {
      sound.play('floor');
      if (criticalGauges(after.gauges).length > 0) sound.play('warning');
    }
    const ended = after.stage === 'result' && before.stage !== 'result';
    if (ended) {
      if (after.outcome === 'collapsed') sound.play('collapse');
      if (after.outcome === 'rejected') sound.play('stamp');
      if (after.outcome === 'completed') sound.play('success');
      // The last phase puts the roof on: the view celebrates as after a passed level.
      view?.setPresenting(after.outcome === 'completed' && after.phaseNr >= PHASE_COUNT);
    }
    if (ended) glimpseTower(TUNING.project.resultGlimpseSeconds);
    else if (floorSet) glimpseTower(TUNING.sequence.floorSetSeconds);
  }

  function leaveResult(): void {
    const project = progress.project;
    if (!project || !run) return;
    trackTime();
    const next = proceed(project, run);
    setProject(next.save);
    logEvents(next.events);
    save();
    view?.setPresenting(false);
    if (isFinished(next.save)) sound.play('plane');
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

  /** P-76: the game is drawn on the site and its places can be picked there. */
  function onSite(): boolean {
    return hasPicture() && run !== null && phase !== null && phaseSite(run, phase) !== null;
  }

  function gameView(): PhaseView {
    const found = views[(run as PhaseRun).phaseNr - 1];
    if (!found) throw new Error(`No view for phase ${(run as PhaseRun).phaseNr}`);
    return found;
  }

  function gameContext(): PhaseViewContext {
    const current = run as PhaseRun;
    const env_ = phase as PhaseEnv;
    return {
      project: env_.project,
      phase: env_.phase,
      draw: env_.draw,
      register: current.register,
      gauges: current.gauges,
      showDraftLabels: options.showDraftLabels ?? false,
      picture: onSite(),
    };
  }

  function gameScreen(): HTMLElement {
    return gameView().render((run as PhaseRun).game, gameContext(), send);
  }

  /** Where the view last said the pins are. It only reports again when they move. */
  let pinSpots: readonly MarkerSpot[] = [];

  /** P-76: puts the buttons over the pins, and takes them away while no game is on the site. */
  function placeMarkers(): void {
    const active = run !== null && run.stage === 'game' && overlay === 'none' && onSite();
    const shown = active ? pinSpots : [];
    const wanted = new Set(shown.map((spot) => spot.siteId));
    for (const marker of [...markerHost.children]) {
      if (!wanted.has((marker as HTMLElement).dataset.marker ?? '')) marker.remove();
    }
    for (const spot of shown) {
      let marker = [...markerHost.children].find(
        (node): node is HTMLElement =>
          node instanceof HTMLElement && node.dataset.marker === spot.siteId,
      );
      if (!marker) {
        // K-05: a label only carries words; everything else is a button to pick the place.
        marker = spot.label
          ? el('span', { class: 'site-label', attrs: { 'data-marker': spot.siteId } })
          : el('button', {
              class: 'tour-marker',
              attrs: { type: 'button', tabindex: '-1', 'data-marker': spot.siteId },
            });
        // «kind:id» names what kind of place it is; the style sheet sizes the button by it.
        if (spot.siteId.includes(':')) marker.dataset.kind = spot.siteId.split(':')[0] ?? '';
        if (!spot.label) marker.addEventListener('click', () => pickSpot(spot.siteId));
        markerHost.append(marker);
      }
      const game = (run as PhaseRun).game;
      const badge = gameView().spotBadge?.(spot.siteId, game, gameContext()) ?? '';
      if (spot.label) {
        marker.textContent = badge;
      } else {
        marker.title = gameView().spotName?.(spot.siteId, game, gameContext()) ?? '';
        // The badge lets taps through, so the button below it is what a finger hits.
        marker.replaceChildren(
          ...(badge ? [el('span', { class: 'marker-badge', text: badge })] : []),
        );
      }
      marker.dataset.state = gameView().spotState?.(spot.siteId, game, gameContext()) ?? '';
      marker.classList.toggle(
        'guide-target',
        gameView().spotGuide?.(spot.siteId, (run as PhaseRun).game, gameContext()) ?? false,
      );
      marker.style.left = `${spot.x}px`;
      marker.style.top = `${spot.y}px`;
    }
  }

  function pickSpot(spotId: string): void {
    if (!run || run.stage !== 'game' || overlay !== 'none') return;
    logger.info('project.site.picked', { phaseNr: run.phaseNr, spotId });
    // On a phone the sheet may be folded away; the card must be seen.
    if (sheet === 'collapsed') setSheet('open');
    gameView().pick?.(spotId, run.game, gameContext(), send);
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
        return briefingScreen(current, run.gauges, notices, next);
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
        return phaseResultScreen(
          current,
          run,
          run.phaseNr >= PHASE_COUNT,
          leaveResult,
          content?.phases[run.phaseNr] ?? null,
        );
    }
  }

  function render(): void {
    try {
      const screen = buildScreen();
      clear(panel);
      panel.append(screen);
      panel.scrollTop = 0;
      clear(hudHost);
      clear(phaseHost);
      const project = progress.project;
      const inPlay = project !== null && entered && overlay !== 'error';
      if (inPlay) {
        hudHost.append(
          projectHud(run?.gauges ?? project.checkpoint.gauges, run?.lastDelta ?? null),
        );
        const title = content?.phases[project.phaseNr - 1]?.titel ?? null;
        phaseHost.append(phaseBar(phaseSteps(project), title));
      }
      registerButton.hidden = !inPlay;
      registerButton.setAttribute('aria-pressed', String(overlay === 'register'));
      menuButton.hidden = overlay === 'error';
      root.dataset.mode = 'project';
      if (view && content) {
        const site = inPlay && run && phase ? phaseSite(run, phase) : null;
        view.render(projectSceneModel(content, project, run, { entered: inPlay }, site));
      }
      // P-76: with the game in the picture the card stays short, so the site is seen.
      root.dataset.site = String(overlay === 'none' && inPlay && run?.stage === 'game' && onSite());
      placeMarkers();
      updateInsets();
      renderDebug();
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
      clear(phaseHost);
      clear(panel);
      panel.append(errorScreen(report(), { copy: copyReport, reload: () => env.reload() }));
      menuButton.hidden = true;
      registerButton.hidden = true;
      // The report must be readable whatever the sheet was doing.
      window.clearTimeout(sheetTimer);
      root.dataset.sheet = 'open';
    } catch (inner) {
      // Last resort: even the error page failed. Leave a plain sentence rather than a white page.
      logger.error('app.fatal.render', errorData(inner));
      panel.textContent = `${T.error.heading}. ${T.error.lead}`;
    }
  }

  /**
   * K-11: while a button that names its cost has the focus or the pointer, the gauges show
   * what it would change. The cost comes from the page, so it is read like anything from
   * outside: only known gauges, only whole numbers.
   */
  // The pointer and the focus each point at a button of their own. Kept apart, so that the
  // pointer leaving one (or the page shifting under a resting pointer) does not take away
  // the preview of the button that holds the focus.
  const pointed: { focus: Element | null; pointer: Element | null } = {
    focus: null,
    pointer: null,
  };

  function setPointed(source: 'focus' | 'pointer', target: EventTarget | null): void {
    pointed[source] =
      target instanceof Element ? target.closest<HTMLButtonElement>('[data-preview]') : null;
    showPreview();
  }

  function showPreview(): void {
    const gauges = run?.gauges ?? null;
    if (!gauges) return;
    const node = [pointed.pointer, pointed.focus].find(
      (candidate): candidate is HTMLButtonElement =>
        candidate instanceof HTMLButtonElement && candidate.isConnected && !candidate.disabled,
    );
    if (!node) {
      previewGauges(hudHost, gauges, null);
      return;
    }
    let after: Gauges = gauges;
    for (const part of (node.dataset.preview ?? '').split(',')) {
      const [name, points] = part.split(':');
      const key = GAUGE_KEYS.find((k) => k === name);
      const value = Number(points);
      if (key && Number.isInteger(value)) after = applyPoints(after, key, value).gauges;
    }
    previewGauges(hudHost, gauges, after);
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
    // On a focused button, link or fold, Enter already does the right thing natively.
    if (event.key === 'Enter' && tag !== 'BUTTON' && tag !== 'A' && tag !== 'SUMMARY') {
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
      root.append(canvasHost, markerHost, topBar, panel, sheetButton, debugHost);
      root.dataset.sheet = sheet;
      sheetButton.textContent = T.sheet.collapse;
      sheetButton.setAttribute('aria-expanded', 'true');
      paintMute();
      // F-804: the first tap or key press is what allows the browser to make a sound at all.
      const unlock = (): void => {
        sound.unlock();
        sound.setAmbience(true);
        document.removeEventListener('pointerdown', unlock);
        document.removeEventListener('keydown', unlock);
      };
      document.addEventListener('pointerdown', unlock);
      document.addEventListener('keydown', unlock);
      restore();
      // Without content there is nothing to draw: the page then explains itself as text.
      if (content && options.rendererName !== 'none') {
        try {
          view = options.createView(canvasHost);
          view.onMarkers((spots) => {
            pinSpots = spots;
            placeMarkers();
          });
        } catch (cause) {
          // The project must stay playable without graphics (G-06, N-207).
          logger.error('render.init.failed', errorData(cause));
          addNotice(T.notices.noWebgl);
          view = null;
        }
      }
      root.dataset.renderer = view ? options.rendererName : 'none';
      window.addEventListener('resize', updateInsets);
      if (options.debug) {
        logger.info('debug.enabled');
        // The frame rate changes without any action of the player, so the overlay refreshes itself.
        window.setInterval(renderDebug, 500);
      }
      document.addEventListener('keydown', onKeyDown);
      panel.addEventListener('focusin', (event) => setPointed('focus', event.target));
      panel.addEventListener('pointerover', (event) => setPointed('pointer', event.target));
      panel.addEventListener('focusout', () => setPointed('focus', null));
      panel.addEventListener('pointerout', () => setPointed('pointer', null));
      logger.info('project.ready', {
        playable,
        errors: options.contentErrors.length,
        renderer: view ? options.rendererName : 'none',
      });
      render();
    },
    showFatal,
  };
}
