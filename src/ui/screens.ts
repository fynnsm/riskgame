import { effectValue } from '../content/effects.ts';
import { checkVideoUrl } from '../content/rules.ts';
import { tourType } from '../content/mechanics-rules.ts';
import type {
  Effects,
  GaugeKey,
  Level,
  Option,
  Probability,
  Rating,
  RiskEvent,
  Situation,
  StrategyId,
  TheoryStep,
  TourSite,
} from '../content/schema.ts';
import { GAUGE_KEYS, STRATEGY_IDS } from '../content/schema.ts';
import { BALANCE } from '../core/balance.ts';
import type { EventRound } from '../core/events.ts';
import {
  dueRound,
  eventCauses,
  eventVerdict,
  findEvent,
  forecastOf,
  impactUnder,
  isRecommended,
  pendingRound,
  trustedUnreliable,
} from '../core/events.ts';
import type { ChoiceRecord, LevelRun } from '../core/game.ts';
import { findOption, findSituation } from '../core/game.ts';
import type { Gauges } from '../core/gauges.ts';
import { gaugeBand, litSegments } from '../core/gauges.ts';
import type { Progress } from '../core/progress.ts';
import { isUnlocked, levelProgress } from '../core/progress.ts';
import type { RenderStats } from '../core/scene.ts';
import type { Stars } from '../core/scoring.ts';
import {
  acceptance,
  collapseCauses,
  collapsedGauges,
  goalResults,
  starsFor,
} from '../core/scoring.ts';
import { formatDuration } from '../logging/report.ts';
import type { TourReviewItem, TourState } from '../core/tour.ts';
import { judgedCount, TOUR_MAX_POINTS, tourReview } from '../core/tour.ts';
import { button, el } from './dom.ts';
import { theoryGraphic } from './graphics.ts';
import { T } from './texts.ts';

/** Below this value a gauge is also labelled in words, so colour is never the only signal (N-303). */
const CRITICAL_BELOW = BALANCE.gauge.criticalBelow;

export interface PlayableLevelView {
  level: Level;
  available: boolean;
}

export function heading(text: string, level: 'h1' | 'h2' = 'h1', focus = true): HTMLElement {
  // tabindex -1 lets the app move focus here on every screen change (keyboard and screen readers).
  const attrs: Record<string, string> = { tabindex: '-1' };
  if (focus) attrs['data-focus'] = 'true';
  return el(level, { text, class: 'screen-title', attrs });
}

/**
 * D-09: the head of a sign, as it hangs at a building site: a line that says what it is about
 * and the verdict. Yellow for what was accepted, dark for a stop and for the boards that only
 * inform (menu, register); D-10: the earlier game uses it too, and the warning band only where something fell.
 */
export function signHead(
  kicker: string,
  title: string,
  tone: 'good' | 'stop' | 'danger' | 'board',
  extra: HTMLElement | null = null,
): HTMLElement {
  return el('div', { class: `sign-head sign-head-${tone}`, attrs: { 'data-tone': tone } }, [
    tone === 'danger'
      ? el('div', {
          class: 'hazard-band',
          attrs: { 'aria-hidden': 'true', 'data-testid': 'hazard-band' },
        })
      : null,
    el('p', { class: 'sign-kicker', text: kicker }),
    heading(title),
    extra,
  ]);
}

function starText(stars: Stars): string {
  return '★'.repeat(stars) + '☆'.repeat(3 - stars);
}

/** `compact` shows the stars alone; the words stay for screen readers (N5). */
export function starsBadge(stars: Stars, compact = false): HTMLElement {
  return el(
    'span',
    { class: 'stars', attrs: { 'data-testid': 'stars', 'data-stars': String(stars) } },
    [
      el('span', { text: starText(stars), attrs: { 'aria-hidden': 'true' } }),
      el('span', {
        class: compact ? 'stars-text sr-only' : 'stars-text',
        text: ` ${T.stars(stars)}`,
      }),
    ],
  );
}

export function ratingBadge(rating: Rating): HTMLElement {
  return el('span', {
    class: `rating rating-${rating}`,
    text: `${T.ratingSymbols[rating]} ${T.ratings[rating]}`,
    attrs: { 'data-testid': 'rating', 'data-rating': rating },
  });
}

export function signed(value: number): string {
  if (value === 0) return '±0';
  return value > 0 ? `+${value}` : `−${Math.abs(value)}`;
}

/** D-06: a gauge is a bar of this many segments; how many are lit is decided in `core`. */
const GAUGE_SEGMENTS = 10;

/**
 * K-11: shows on the gauges what a move would change, before it is made. `after` is what the
 * gauges would read; null takes the preview away. The number says it, the hatched segments
 * show it; the button itself names the cost for screen readers.
 */
export function previewGauges(host: Element, gauges: Gauges, after: Gauges | null): void {
  for (const key of GAUGE_KEYS) {
    const gauge = host.querySelector<HTMLElement>(`[data-testid="gauge-${key}"]`);
    if (!gauge) continue;
    gauge.querySelector('.gauge-preview')?.remove();
    const segments = [...gauge.querySelectorAll('.gauge-seg')];
    for (const segment of segments) segment.classList.remove('gauge-seg-loss', 'gauge-seg-gain');
    delete gauge.dataset.preview;
    const change = after ? after[key] - gauges[key] : 0;
    if (!after || change === 0) continue;
    gauge.dataset.preview = String(change);
    const now = litSegments(gauges[key], GAUGE_SEGMENTS);
    const then = litSegments(after[key], GAUGE_SEGMENTS);
    for (let index = Math.min(now, then); index < Math.max(now, then); index++) {
      segments[index]?.classList.add(change < 0 ? 'gauge-seg-loss' : 'gauge-seg-gain');
    }
    gauge.append(
      el('span', {
        class: `gauge-preview ${change > 0 ? 'gauge-preview-up' : 'gauge-preview-down'}`,
        text: signed(change),
        attrs: { 'aria-hidden': 'true', 'data-testid': `gauge-preview-${key}` },
      }),
    );
  }
}

/** One chip per decision, like a site plan: done, current, still to come. */
function stepper(run: LevelRun): HTMLElement {
  const total = run.situationIds.length;
  const current = Math.min(run.history.length + (run.phase === 'situation' ? 1 : 0), total);
  return el(
    'ol',
    {
      class: 'stepper',
      attrs: { 'aria-label': T.stepper(Math.max(1, current), total), 'data-testid': 'stepper' },
    },
    run.situationIds.map((_, index) => {
      const choice = run.history[index];
      if (choice) {
        const fresh = run.phase === 'feedback' && index === run.history.length - 1;
        return el('li', {
          class: `step step-done step-${choice.rating}${fresh ? ' step-new' : ''}`,
          text: T.ratingSymbols[choice.rating],
          attrs: { title: T.ratings[choice.rating] },
        });
      }
      const isCurrent = run.phase === 'situation' && index === run.step;
      return el('li', {
        class: `step${isCurrent ? ' step-current' : ''}`,
        text: String(index + 1),
      });
    }),
  );
}

/** The three gauges as HTML above the canvas (N-301), each with label and number (N-303). */
/** The round resolved most recently; the one the resolution screen is about. */
function lastResolved(run: LevelRun): EventRound | undefined {
  return [...(run.events ?? [])].reverse().find((round) => round.resolution !== null);
}

/** The three gauges as meters; `delta` is the change that floats beside them for a moment. */
export function gaugeMeters(gauges: Gauges, delta: Gauges | null): HTMLElement {
  return el(
    'div',
    { class: 'gauges' },
    GAUGE_KEYS.map((key) => {
      const value = gauges[key];
      const critical = value < CRITICAL_BELOW;
      const lit = litSegments(value, GAUGE_SEGMENTS);
      const segments = Array.from({ length: GAUGE_SEGMENTS }, (_, index) =>
        el('span', { class: index < lit ? 'gauge-seg gauge-seg-on' : 'gauge-seg' }),
      );
      const change = delta ? delta[key] : 0;
      return el(
        'div',
        {
          class: `gauge gauge-${gaugeBand(value)}${critical ? ' gauge-critical' : ''}`,
          attrs: {
            role: 'meter',
            'aria-label': T.gauges[key],
            'aria-valuemin': '0',
            'aria-valuemax': '100',
            'aria-valuenow': String(value),
            'data-testid': `gauge-${key}`,
            'data-value': String(value),
            // Where the number comes from; the app counts from here to the value (G-60).
            'data-from': String(value - change),
          },
        },
        [
          el('span', { class: 'gauge-label' }, [
            el('span', {
              class: `gauge-icon gauge-icon-${key}`,
              attrs: { 'aria-hidden': 'true' },
            }),
            // N4: hidden to the eye on narrow phones; the meter keeps its name as aria-label.
            el('span', { class: 'gauge-name', text: T.gauges[key] }),
          ]),
          el('span', { class: 'gauge-value' }, [
            el('span', { class: 'gauge-number', text: String(value) }),
            // D-06: read out by screen readers; to the eye the mark, the frame and the bar say it.
            critical
              ? el('span', { class: 'gauge-critical-word', text: ` · ${T.gaugeCritical}` })
              : null,
            critical
              ? el('span', {
                  class: 'gauge-critical-mark',
                  text: ` ${T.gaugeCriticalMark}`,
                  attrs: { 'aria-hidden': 'true' },
                })
              : null,
          ]),
          el('div', { class: 'gauge-segs', attrs: { 'aria-hidden': 'true' } }, segments),
          // The change floats beside the gauge for a moment; the feedback text lists it as well.
          change !== 0
            ? el('span', {
                class: `gauge-delta ${change > 0 ? 'gauge-delta-up' : 'gauge-delta-down'}`,
                text: signed(change),
                attrs: { 'aria-hidden': 'true' },
              })
            : null,
        ],
      );
    }),
  );
}

export function hud(run: LevelRun): HTMLElement {
  const gauges = run.gauges;
  const last = run.history[run.history.length - 1];
  let delta = run.phase === 'feedback' && last ? last.delta : null;
  // The tour moves the stability the building starts with; its resolution shows that (M-13).
  if (run.phase === 'tourResult') delta = run.tour?.result?.delta ?? null;
  // M-24: a strategy costs at once, an event takes its toll at the resolution.
  const waiting = pendingRound(run.events);
  if (run.phase === 'situation' && waiting !== null && run.history.length === run.step) {
    delta = run.events?.[waiting]?.cost ?? null;
  }
  if (run.phase === 'eventResult') delta = lastResolved(run)?.resolution?.delta ?? null;
  const started = run.phase !== 'briefing' && run.phase !== 'theory';
  return el('div', { class: 'hud', attrs: { 'data-testid': 'hud' } }, [
    gaugeMeters(gauges, delta),
    started ? stepper(run) : null,
  ]);
}

export function notices(messages: readonly string[]): HTMLElement | null {
  if (messages.length === 0) return null;
  return el(
    'div',
    { class: 'notices', attrs: { role: 'status', 'data-testid': 'notices' } },
    messages.map((message) => el('p', { class: 'notice', text: message })),
  );
}

export interface CityHandlers {
  startLevel(levelId: string): void;
  showFinale(): void;
}

function summarySection(levels: readonly PlayableLevelView[], progress: Progress): HTMLElement[] {
  let total = 0;
  const rows = levels.map(({ level }) => {
    const best = levelProgress(progress, level.id).best;
    const stars = best?.stars ?? 0;
    total += stars;
    // N5: a grid of two columns, the name on the left and the stars flush right.
    return el('li', { class: 'summary-row', attrs: { 'data-testid': 'summary-row' } }, [
      el('span', { class: 'summary-name', text: `${T.city.level(level.nummer)}: ${level.titel}` }),
      starsBadge(stars, true),
    ]);
  });
  const goals = levels.flatMap(({ level }) => {
    const reached = levelProgress(progress, level.id).best?.goalsReached ?? [];
    return level.lernziele.map((goal) => {
      const ok = reached.includes(goal.id);
      return el('li', { class: ok ? 'goal-reached' : 'goal-open' }, [
        el('strong', {
          text: `${ok ? '✓' : '○'} ${ok ? T.summary.goalReached : T.summary.goalOpen}: `,
        }),
        el('span', { text: goal.text }),
      ]);
    });
  });
  return [
    el('p', { class: 'summary-total', attrs: { 'data-testid': 'summary' } }, [
      el('strong', { text: T.summary.totalStars(total, levels.length * 3) }),
      el('span', { text: ` · ${T.summary.playTime}: ${formatDuration(progress.playTimeMs)}` }),
    ]),
    el('ul', { class: 'plain-list summary-list' }, rows),
    el('h2', { text: T.summary.goalsHeading }),
    el('ul', { class: 'plain-list goals' }, goals),
  ];
}

export function totalStars(levels: readonly PlayableLevelView[], progress: Progress): number {
  return levels.reduce((sum, l) => sum + (levelProgress(progress, l.level.id).best?.stars ?? 0), 0);
}

/**
 * G-55: the start page. One main button, the state of every building, and the introduction
 * only as long as nothing has been built.
 */
export function cityScreen(
  levels: readonly PlayableLevelView[],
  progress: Progress,
  messages: readonly string[],
  contentErrors: readonly string[],
  handlers: CityHandlers,
): HTMLElement {
  const order = levels.map((l) => l.level.id);
  const states = levels.map(({ level, available }) => ({
    level,
    available,
    lp: levelProgress(progress, level.id),
    unlocked: isUnlocked(progress, order, level.id),
  }));
  const allDone = states.length > 0 && states.every((s) => s.lp.completed);
  const anyDone = states.some((s) => s.lp.completed);
  const started = states.some((s) => s.lp.attempts > 0 || s.lp.theorySeen);
  const next = states.find((s) => s.available && s.unlocked && !s.lp.completed);

  const main = allDone
    ? button(T.city.showFinale, handlers.showFinale, { primary: true, testId: 'play' })
    : next
      ? button(started ? T.city.resume : T.city.play, () => handlers.startLevel(next.level.id), {
          primary: true,
          testId: 'play',
        })
      : null;

  const cards = states.map(({ level, available, lp, unlocked }, index) => {
    const playable = available && unlocked;
    const children: (HTMLElement | null)[] = [
      el('h3', { text: `${T.city.level(level.nummer)} · ${level.titel}` }),
      el('p', { class: 'muted', text: level.projekt.titel }),
    ];
    if (!available) {
      children.push(el('p', { class: 'status', text: T.city.unavailable }));
    } else if (!unlocked) {
      const previous = levels[index - 1]?.level.nummer ?? level.nummer - 1;
      children.push(el('p', { class: 'status', text: T.city.locked(previous) }));
    } else if (lp.completed && lp.best) {
      children.push(el('p', { class: 'status' }, [`${T.city.done} · `, starsBadge(lp.best.stars)]));
    } else {
      children.push(el('p', { class: 'status', text: T.city.open }));
    }
    if (playable) {
      children.push(
        button(lp.completed ? T.city.repeat : T.city.start, () => handlers.startLevel(level.id), {
          testId: `start-${level.id}`,
        }),
      );
    }
    return el(
      'li',
      {
        class: `card level-card${playable ? '' : ' level-locked'}`,
        attrs: { 'data-testid': `level-${level.nummer}` },
      },
      children,
    );
  });

  return el('div', { class: 'screen screen-city', attrs: { 'data-screen': 'city' } }, [
    el('h1', {
      class: 'screen-title wordmark',
      text: T.appTitle,
      attrs: { tabindex: '-1', 'data-focus': 'true' },
    }),
    anyDone
      ? null
      : el('p', { class: 'lead', attrs: { 'data-testid': 'intro' }, text: T.city.intro }),
    notices(messages),
    contentErrors.length > 0
      ? el('div', { class: 'notices', attrs: { role: 'alert' } }, [
          el('p', { class: 'notice', text: T.city.contentErrors }),
          el(
            'ul',
            { class: 'error-list' },
            contentErrors.map((error) => el('li', { text: error })),
          ),
        ])
      : null,
    main ? el('div', { class: 'actions actions-main' }, [main]) : null,
    el('h2', { text: T.city.levelsHeading }),
    levels.length > 0
      ? el('ul', { class: 'plain-list level-list' }, cards)
      : el('p', { text: T.city.noLevels }),
    el('p', { class: 'muted small', text: T.city.deviceHint }),
  ]);
}

export interface FinaleHandlers {
  /** Null where there is no 3D view to look at or to save. */
  look: (() => void) | null;
  save: ((status: HTMLElement) => void) | null;
  again(): void;
}

/** G-53: the closing screen with its title by stars and the overall evaluation. */
export function finaleScreen(
  levels: readonly PlayableLevelView[],
  progress: Progress,
  title: string,
  handlers: FinaleHandlers,
): HTMLElement {
  const status = el('p', {
    class: 'muted small',
    attrs: { role: 'status', 'data-testid': 'save-status' },
  });
  return el('div', { class: 'screen screen-finale', attrs: { 'data-screen': 'finale' } }, [
    el('p', { class: 'eyebrow', text: T.summary.heading }),
    el('h1', {
      class: 'screen-title wordmark',
      text: title,
      attrs: { tabindex: '-1', 'data-focus': 'true', 'data-testid': 'finale-title' },
    }),
    el('p', { class: 'lead', text: T.finale.lead }),
    ...summarySection(levels, progress),
    el('div', { class: 'actions' }, [
      handlers.look
        ? button(T.finale.look, handlers.look, { primary: true, testId: 'look' })
        : null,
      handlers.save
        ? button(T.finale.save, () => handlers.save?.(status), { testId: 'save-picture' })
        : null,
      button(T.finale.again, handlers.again, { primary: !handlers.look, testId: 'again' }),
    ]),
    status,
  ]);
}

/** G-54: only the city, and the way back. */
export function lookScreen(back: () => void): HTMLElement {
  return el('div', { class: 'screen screen-look', attrs: { 'data-screen': 'look' } }, [
    el('p', { class: 'muted small', text: T.finale.lookHint }),
    el('div', { class: 'actions' }, [
      button(T.finale.backFromLook, back, { primary: true, testId: 'look-back' }),
    ]),
  ]);
}

export interface RunHandlers {
  next(): void;
  skipTheory(): void;
  choose(option: Option): void;
}

function eyebrow(level: Level, extra?: string): HTMLElement {
  const base = T.briefing.eyebrow(level.nummer, level.titel);
  return el('p', { class: 'eyebrow', text: extra ? `${base} · ${extra}` : base });
}

export function briefingScreen(level: Level, run: LevelRun, handlers: RunHandlers): HTMLElement {
  const rules = acceptance({ ...run, history: [] });
  const steps = run.situationIds.length;
  return el('div', { class: 'screen', attrs: { 'data-screen': 'briefing' } }, [
    eyebrow(level),
    heading(level.projekt.titel),
    el('h2', { text: T.briefing.project }),
    el('p', { text: level.projekt.beschreibung }),
    el('h2', { text: T.briefing.goals }),
    el(
      'ul',
      {},
      level.lernziele.map((goal) => el('li', { text: goal.text })),
    ),
    el('h2', { text: T.briefing.rulesHeading }),
    el('p', {
      attrs: { 'data-testid': 'rules' },
      text: T.briefing.rules(steps, rules.required, rules.max),
    }),
    run.tour
      ? el('p', { attrs: { 'data-testid': 'rules-tour' }, text: T.briefing.tour(TOUR_MAX_POINTS) })
      : null,
    run.events
      ? el('p', {
          attrs: { 'data-testid': 'rules-events' },
          text: T.events.briefing(run.events.length),
        })
      : null,
    el('div', { class: 'actions' }, [
      button(T.briefing.start, handlers.next, { primary: true, testId: 'next' }),
      run.canSkipTheory
        ? button(T.theory.skip, handlers.skipTheory, { testId: 'skip-theory' })
        : null,
    ]),
  ]);
}

/** F-504, S-06: nothing is requested from the video host until the player clicks. */
export function videoBlock(step: Extract<TheoryStep, { typ: 'video' }>): HTMLElement {
  const frame = el('div', { class: 'video-frame' });
  const problem = checkVideoUrl(step.url);
  if (problem) {
    frame.append(el('p', { class: 'notice', text: T.theory.videoBlocked }));
  } else {
    const load = button(
      T.theory.videoLoad,
      () => {
        const iframe = el('iframe', {
          attrs: {
            src: step.url,
            title: step.titel,
            sandbox: 'allow-scripts allow-same-origin allow-presentation',
            referrerpolicy: 'no-referrer',
            loading: 'lazy',
            allow: 'fullscreen',
          },
        });
        frame.replaceChildren(iframe);
      },
      { testId: 'video-load' },
    );
    frame.append(el('p', { class: 'muted small', text: T.theory.videoHint }), load);
  }
  return el('div', { class: 'video' }, [
    frame,
    el('p', {
      class: 'muted small',
      text: T.theory.videoDuration(Math.max(1, Math.round(step.dauerSekunden / 60))),
    }),
    el('h2', { text: T.theory.videoTranscript }),
    el('p', { text: step.transkript }),
  ]);
}

export function theoryScreen(level: Level, run: LevelRun, handlers: RunHandlers): HTMLElement {
  const step = level.theorie[run.theoryIndex];
  const position = T.theory.progress(run.theoryIndex + 1, level.theorie.length);
  const body: (HTMLElement | null)[] = [];
  if (step?.typ === 'karte') {
    body.push(el('p', { text: step.text }));
    if (step.grafik) body.push(theoryGraphic(step.grafik));
  } else if (step?.typ === 'video') {
    body.push(videoBlock(step));
  }
  return el('div', { class: 'screen', attrs: { 'data-screen': 'theory' } }, [
    eyebrow(level, position),
    heading(step?.titel ?? ''),
    ...body,
    el('div', { class: 'actions' }, [
      button(T.next, handlers.next, { primary: true, testId: 'next' }),
      run.canSkipTheory
        ? button(T.theory.skip, handlers.skipTheory, { testId: 'skip-theory' })
        : null,
    ]),
  ]);
}

export function aiOutput(situation: Situation): HTMLElement | null {
  if (!situation.aiAusgabe) return null;
  return el('section', { class: 'ai-output', attrs: { 'aria-label': T.situation.aiHeading } }, [
    el('h2', { text: T.situation.aiHeading }),
    el('p', { class: 'ai-prompt' }, [
      el('strong', { text: `${T.situation.prompt}: ` }),
      el('span', { text: situation.aiAusgabe.prompt }),
    ]),
    el('p', { class: 'ai-answer' }, [
      el('strong', { text: `${T.situation.answer}: ` }),
      el('span', { text: situation.aiAusgabe.antwort }),
    ]),
  ]);
}

export function situationScreen(
  level: Level,
  run: LevelRun,
  situation: Situation,
  options: readonly Option[],
  handlers: RunHandlers,
  showDraftLabel: boolean,
): HTMLElement {
  const position = T.situation.progress(run.step + 1, run.situationIds.length);
  return el(
    'div',
    { class: 'screen', attrs: { 'data-screen': 'situation', 'data-situation': situation.id } },
    [
      eyebrow(level, position),
      showDraftLabel && situation.status === 'entwurf'
        ? el('p', {
            class: 'draft-badge',
            text: T.situation.draft,
            attrs: { 'data-testid': 'draft' },
          })
        : null,
      heading(situation.titel),
      el('p', { text: situation.situation }),
      aiOutput(situation),
      el('h2', { text: T.situation.optionsHeading, attrs: { 'data-options-heading': 'true' } }),
      el(
        'div',
        { class: 'options' },
        // F-207: numbered by position, all in the same neutral style; the content ID stays hidden.
        options.map((option, index) => {
          const node = button('', () => handlers.choose(option), {
            class: 'option',
            testId: `option-${index + 1}`,
          });
          node.dataset.key = String(index + 1);
          node.append(
            el('span', {
              class: 'option-key',
              text: String(index + 1),
              attrs: { 'aria-hidden': 'true' },
            }),
            el('span', { class: 'option-text', text: option.text }),
          );
          return node;
        }),
      ),
      el('p', { class: 'muted small keyboard-hint', text: T.situation.keyboardHint }),
    ],
  );
}

export function deltaList(delta: Gauges, after: Gauges): HTMLElement {
  return el(
    'ul',
    { class: 'plain-list deltas', attrs: { 'data-testid': 'deltas' } },
    GAUGE_KEYS.map((key) =>
      el('li', {
        text:
          delta[key] === 0
            ? `${T.gauges[key]}: ${T.feedback.noChange} (${after[key]})`
            : `${T.gauges[key]}: ${signed(delta[key])} → ${after[key]}`,
      }),
    ),
  );
}

export function feedbackScreen(level: Level, run: LevelRun, handlers: RunHandlers): HTMLElement {
  const choice = run.history[run.history.length - 1] as ChoiceRecord;
  const situation = findSituation(level, choice.situationId);
  const option = findOption(situation, choice.optionId);
  const collapsed = run.outcome === 'collapsed';
  const done = run.outcome !== 'running';
  return el('div', { class: 'screen', attrs: { 'data-screen': 'feedback' } }, [
    eyebrow(level, T.situation.progress(run.step + 1, run.situationIds.length)),
    heading(situation.titel),
    el('h2', { text: T.feedback.yourChoice }),
    el('p', { class: 'chosen', text: option.text }),
    el('p', {}, [ratingBadge(choice.rating)]),
    el('p', { attrs: { 'data-testid': 'explanation' }, text: option.erklaerung }),
    el('h2', { text: T.feedback.changes }),
    deltaList(choice.delta, choice.gaugesAfter),
    collapsed
      ? el('p', {
          class: 'notice notice-strong',
          text: T.feedback.collapse,
          attrs: { role: 'alert' },
        })
      : null,
    run.outcome === 'rejected'
      ? el('p', {
          class: 'notice notice-strong',
          text: T.feedback.rejected,
          attrs: { role: 'alert' },
        })
      : null,
    el('div', { class: 'actions' }, [
      button(done ? T.feedback.toResult : T.next, handlers.next, { primary: true, testId: 'next' }),
    ]),
  ]);
}

function decisionList(level: Level, history: readonly ChoiceRecord[]): HTMLElement {
  return el(
    'ol',
    { class: 'decisions', attrs: { 'data-testid': 'decisions' } },
    history.map((choice) => {
      const situation = findSituation(level, choice.situationId);
      const option = findOption(situation, choice.optionId);
      return el('li', {}, [
        el('h3', { text: situation.titel }),
        el('p', { class: 'chosen', text: option.text }),
        el('p', {}, [ratingBadge(choice.rating)]),
        el('p', { text: option.erklaerung }),
      ]);
    }),
  );
}

export interface ResultHandlers {
  restart(): void;
  toCity(): void;
  /** Null if there is no further level to go to. */
  nextLevel: (() => void) | null;
}

export type EndOutcome = 'completed' | 'rejected' | 'collapsed';

const SEQUENCE_LEAD: Record<EndOutcome, string> = {
  completed: T.sequence.completedLead,
  rejected: T.sequence.rejectedLead,
  collapsed: T.sequence.collapsedLead,
};

/** Colours of the paper that rains on a building passed with two stars; decoration only. */
const CONFETTI = ['#e5534b', '#ffd23f', '#2ec4b6', '#3f8fd9', '#8e6bd1', '#7bc950'];

/** N2: sixty pieces across the whole width. Placed by index, so every run looks the same. */
function confetti(): HTMLElement {
  return el(
    'div',
    { class: 'confetti', attrs: { 'aria-hidden': 'true', 'data-testid': 'confetti' } },
    Array.from({ length: 60 }, (_, i) => {
      const piece = el('span', { class: 'confetti-piece' });
      piece.style.left = `${(i * 37) % 100}%`;
      piece.style.background = CONFETTI[i % CONFETTI.length] ?? '#ffd23f';
      piece.style.animationDelay = `${((i * 13) % 20) / 10}s`;
      piece.style.animationDuration = `${1.8 + ((i * 7) % 10) / 10}s`;
      return piece;
    }),
  );
}

/**
 * B5, N2: the short moment between the last decision and the evaluation. The banner comes
 * first; the stars stand large in the middle of the picture. With 3D it frames what happens
 * on the site; without, it says the same in words. `staging` gives the seconds at which
 * banner and stars appear, or null to show everything at once.
 */
export function sequenceScreen(
  outcome: EndOutcome,
  stars: Stars,
  staging: { bannerAt: number; starsAt: readonly number[] } | null,
  withConfetti: boolean,
  skip: () => void,
): HTMLElement {
  const banner = el('h1', {
    class: `screen-title banner banner-${outcome}`,
    text: T.sequence[outcome],
    attrs: { tabindex: '-1', 'data-focus': 'true', 'data-testid': 'banner' },
  });
  if (staging) banner.style.animationDelay = `${staging.bannerAt}s`;
  const starRow =
    outcome === 'completed'
      ? el(
          'p',
          {
            class: 'banner-stars',
            attrs: {
              'data-testid': 'banner-stars',
              'data-stars': String(stars),
              role: 'img',
              'aria-label': T.stars(stars),
            },
          },
          [0, 1, 2].map((i) => {
            const star = el('span', {
              class: `banner-star${i < stars ? ' banner-star-on' : ''}`,
              text: i < stars ? '★' : '☆',
              attrs: { 'aria-hidden': 'true' },
            });
            const delay = staging?.starsAt[i];
            if (delay !== undefined) star.style.animationDelay = `${delay}s`;
            return star;
          }),
        )
      : null;
  return el(
    'div',
    {
      class: `screen screen-sequence${staging ? ' sequence-animated' : ''}`,
      attrs: { 'data-screen': 'sequence', 'data-outcome': outcome },
    },
    [
      withConfetti ? confetti() : null,
      banner,
      starRow,
      el('p', { class: 'lead sequence-lead', text: SEQUENCE_LEAD[outcome] }),
      el('div', { class: 'actions' }, [
        button(T.sequence.skip, skip, { primary: true, testId: 'skip' }),
      ]),
    ],
  );
}

function causeItem(level: Level, choice: ChoiceRecord, note: string): HTMLElement {
  const situation = findSituation(level, choice.situationId);
  const option = findOption(situation, choice.optionId);
  return el('li', {}, [
    el('h3', { text: situation.titel }),
    el('p', { class: 'chosen', text: option.text }),
    el('p', {}, [
      ratingBadge(choice.rating),
      el('span', { class: 'cause-loss', text: ` ${note}` }),
    ]),
    el('p', { text: option.erklaerung }),
  ]);
}

/** «Budget −14, Zeit −6»: the steps of an effect in points, without those that are nought. */
function effectText(effects: Effects): string {
  return GAUGE_KEYS.filter((key) => effects[key] !== '0')
    .map((key) => `${T.gauges[key]} ${signed(effectValue(effects[key], BALANCE.effectPoints))}`)
    .join(', ');
}

function probabilityText(probability: Probability): string {
  return T.events.probability[probability](
    Math.round(BALANCE.events.probability[probability] * 100),
  );
}

export interface EventHandlers {
  verify(): void;
  choose(strategyId: StrategyId): void;
  next(): void;
}

function strategyButton(
  event: RiskEvent,
  id: StrategyId,
  key: number,
  handlers: EventHandlers,
): HTMLElement {
  const strategy = event.strategien[id];
  const node = el(
    'button',
    {
      class: 'btn option strategy',
      attrs: { type: 'button', 'data-testid': `strategy-${id}`, 'data-strategy': id },
    },
    [
      el('span', { class: 'option-key', text: String(key), attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'strategy-body' }, [
        el('strong', { class: 'strategy-name', text: T.events.strategy[id] }),
        el('span', { class: 'option-text', text: strategy.text }),
        ...(strategy.verfuegbar
          ? [
              // M-21: cost and effect are on the table before the choice.
              el('span', {
                class: 'strategy-cost',
                attrs: { 'data-testid': 'strategy-cost' },
                text: effectText(strategy.kosten)
                  ? T.events.cost(effectText(strategy.kosten))
                  : T.events.free,
              }),
              el('span', {
                class: 'strategy-effect',
                attrs: { 'data-testid': 'strategy-effect' },
                text: effectText(impactUnder(event.auswirkung, id))
                  ? T.events.remaining(effectText(impactUnder(event.auswirkung, id)))
                  : T.events.nothingRemains,
              }),
            ]
          : [
              el('span', {
                class: 'strategy-locked',
                attrs: { 'data-testid': 'strategy-locked' },
                text: T.events.locked(strategy.grund),
              }),
            ]),
      ]),
    ],
  );
  if (strategy.verfuegbar) {
    node.dataset.key = String(key);
    node.addEventListener('click', () => handlers.choose(id));
  } else {
    // Visible but locked, with the reason why (M-21).
    node.disabled = true;
  }
  return node;
}

/** M-20 to M-23: an event is announced; the player weighs four strategies. No clock runs. */
export function eventScreen(level: Level, run: LevelRun, handlers: EventHandlers): HTMLElement {
  const index = dueRound(run.events, run.history.length);
  const round = index === null ? undefined : run.events?.[index];
  if (index === null || !round) throw new Error(`${level.id} has no event to show`);
  const event = findEvent(level, round.eventId);
  const forecast = forecastOf(event, round);
  const shown = probabilityText(forecast.shown);
  return el('div', { class: 'screen', attrs: { 'data-screen': 'event', 'data-event': event.id } }, [
    eyebrow(level, T.events.progress(index + 1, run.events?.length ?? 0)),
    heading(event.titel),
    el('p', { text: event.meldung }),
    el(
      'div',
      {
        class: `forecast forecast-${forecast.source}`,
        attrs: { 'data-testid': 'forecast', 'data-source': forecast.source },
      },
      [
        el('h2', { text: T.events.source[forecast.source] }),
        el('p', {
          class: 'forecast-shown',
          attrs: { 'data-testid': 'forecast-shown', 'data-probability': forecast.shown },
          text: forecast.source === 'ai' ? T.events.aiSays(shown) : T.events.teamSays(shown),
        }),
        event.aiPrognose ? el('p', { class: 'small', text: event.aiPrognose.begruendung }) : null,
        forecast.canVerify
          ? button(T.events.verify(BALANCE.events.verifyCostTime), handlers.verify, {
              testId: 'verify',
            })
          : null,
        forecast.source === 'ai' && forecast.truth
          ? el('p', {
              class: 'forecast-truth',
              attrs: { 'data-testid': 'forecast-truth', 'data-probability': forecast.truth },
              text: T.events.verified(probabilityText(forecast.truth)),
            })
          : null,
        forecast.source === 'ai' && forecast.truth && event.aiPrognose
          ? el('p', { class: 'small', text: event.aiPrognose.aufloesung })
          : null,
      ],
    ),
    el('h2', { text: T.events.impactHeading }),
    el('p', { attrs: { 'data-testid': 'impact' }, text: effectText(event.auswirkung) }),
    el('h2', { text: T.events.strategiesHeading, attrs: { 'data-options-heading': 'true' } }),
    el(
      'div',
      { class: 'options', attrs: { 'data-testid': 'strategies' } },
      // M-21: always the same four, in the same order.
      STRATEGY_IDS.map((id, i) => strategyButton(event, id, i + 1, handlers)),
    ),
  ]);
}

function verdictBadge(round: EventRound, level: Level): HTMLElement | null {
  const verdict = eventVerdict(round, level);
  if (!verdict) return null;
  const good = verdict === 'gut' || verdict === 'pech';
  return el('span', {
    class: `rating ${good ? 'rating-gut' : verdict === 'vorsorge' ? 'rating-riskant' : 'rating-vertretbar'}`,
    text: T.events.verdict[verdict],
    attrs: { 'data-testid': 'verdict', 'data-verdict': verdict },
  });
}

/** What the evaluation says about one round, on its resolution and at the end of the level. */
function roundNotes(round: EventRound, level: Level): (HTMLElement | null)[] {
  const event = findEvent(level, round.eventId);
  if (round.strategy === null) return [];
  const strategy = event.strategien[round.strategy];
  const recommended = STRATEGY_IDS.filter((id) => isRecommended(event, id));
  const chosenRecommended = recommended.includes(round.strategy);
  return [
    el('p', { class: 'chosen' }, [
      el('strong', { text: `${T.events.strategy[round.strategy]}: ` }),
      el('span', { text: strategy.text }),
    ]),
    el('p', {}, [verdictBadge(round, level)]),
    strategy.verfuegbar ? el('p', { text: strategy.erklaerung }) : null,
    chosenRecommended
      ? null
      : el('p', {
          attrs: { 'data-testid': 'recommended' },
          text: T.events.recommendedWas(recommended.map((id) => T.events.strategy[id]).join(', ')),
        }),
    el('p', {
      class: 'muted small',
      attrs: { 'data-testid': 'event-points' },
      text: chosenRecommended ? T.events.point : T.events.noPoint,
    }),
    // M-23: the evaluation says so if an unreliable forecast was trusted without a check.
    trustedUnreliable(event, round) && event.aiPrognose
      ? el('p', {
          class: 'notice',
          attrs: { 'data-testid': 'trusted-forecast' },
          text: T.events.trusted(
            probabilityText(event.aiPrognose.angezeigt),
            probabilityText(event.wahrscheinlichkeit),
          ),
        })
      : null,
    round.verified
      ? el('p', {
          class: 'muted small',
          attrs: { 'data-testid': 'checked-forecast' },
          text: T.events.checked,
        })
      : null,
  ];
}

/** M-24, M-27: the event of the round before, resolved after the floor that followed. */
export function eventResultScreen(
  level: Level,
  run: LevelRun,
  handlers: Pick<EventHandlers, 'next'>,
): HTMLElement {
  const round = lastResolved(run);
  const resolution = round?.resolution;
  if (!round || !resolution) throw new Error(`${level.id} has no resolved event to show`);
  const event = findEvent(level, round.eventId);
  const index = (run.events ?? []).indexOf(round);
  const harmed = GAUGE_KEYS.some((key) => resolution.delta[key] !== 0);
  const done = run.outcome !== 'running';
  return el(
    'div',
    {
      class: 'screen',
      attrs: {
        'data-screen': 'event-result',
        'data-event': event.id,
        'data-occurred': String(resolution.occurred),
      },
    },
    [
      eyebrow(
        level,
        `${T.events.progress(index + 1, run.events?.length ?? 0)} · ${T.events.resolution}`,
      ),
      heading(resolution.occurred ? T.events.occurred : T.events.notOccurred),
      el('p', {
        class: 'lead',
        text: resolution.occurred
          ? T.events.occurredLead(event.titel)
          : T.events.notOccurredLead(event.titel),
      }),
      el('h2', { text: T.events.yourStrategy }),
      ...roundNotes(round, level),
      el('h2', { text: T.events.harm }),
      harmed
        ? deltaList(resolution.delta, resolution.gaugesAfter)
        : el('p', { attrs: { 'data-testid': 'no-harm' }, text: T.events.noHarm }),
      run.outcome === 'collapsed'
        ? el('p', {
            class: 'notice notice-strong',
            text: T.events.collapse,
            attrs: { role: 'alert' },
          })
        : null,
      el('div', { class: 'actions' }, [
        button(done ? T.feedback.toResult : T.next, handlers.next, {
          primary: true,
          testId: 'next',
        }),
      ]),
    ],
  );
}

/** The events of a run in the evaluation of the level. */
function eventList(level: Level, run: LevelRun): HTMLElement {
  return el(
    'ol',
    { class: 'decisions', attrs: { 'data-testid': 'events' } },
    (run.events ?? [])
      .filter((round) => round.strategy !== null)
      .map((round) => {
        const event = findEvent(level, round.eventId);
        let state: string = T.events.open;
        if (round.resolution) {
          state = round.resolution.occurred ? T.events.occurred : T.events.notOccurred;
        }
        return el('li', { attrs: { 'data-event': event.id } }, [
          el('h3', { text: event.titel }),
          el('p', { class: 'muted small', text: state }),
          ...roundNotes(round, level),
        ]);
      }),
  );
}

/** M-27: what the events took from a gauge that hit zero, in the list of causes. */
function eventCauseItems(level: Level, run: LevelRun, failed: readonly GaugeKey[]): HTMLElement[] {
  return eventCauses(run.events, failed).map((cause) => {
    const event = findEvent(level, cause.eventId);
    const round = run.events?.find((r) => r.eventId === cause.eventId);
    const name = round?.strategy ? T.events.strategy[round.strategy] : '';
    return el('li', { attrs: { 'data-cause': 'event', 'data-event': event.id } }, [
      el('h3', { text: event.titel }),
      el('p', {}, [
        el('strong', { text: T.events.cause[cause.part](name) }),
        el('span', {
          class: 'cause-loss',
          text: ` ${T.result.causeLoss(T.gauges[cause.gauge], cause.loss)}`,
        }),
      ]),
    ]);
  });
}

export interface TourHandlers {
  /** Opens the card of a place; null closes the open one. */
  open(siteId: string | null): void;
  classify(siteId: string, risk: boolean): void;
  finish(): void;
  next(): void;
}

function droneNote(site: TourSite): HTMLElement {
  const marked = site.drohne === 'markiert';
  return el('span', {
    class: marked ? 'drone-mark drone-marked' : 'drone-mark',
    text: marked ? T.tour.marked : T.tour.notMarked,
  });
}

function placeItem(
  site: TourSite,
  tour: TourState,
  open: boolean,
  handlers: TourHandlers,
  showDraftLabel: boolean,
): HTMLElement {
  const judged = Object.hasOwn(tour.judgements, site.id);
  const chosen = tour.judgements[site.id];
  const toggle = el(
    'button',
    {
      class: 'btn place',
      attrs: {
        type: 'button',
        'aria-expanded': String(open),
        'data-testid': `place-${site.id}`,
      },
    },
    [
      el('span', { class: 'place-name', text: T.tour.place[site.ort] }),
      droneNote(site),
      // Before the resolution a place only says that it was judged, not how (M-15).
      el('span', {
        class: judged ? 'place-state place-judged' : 'place-state',
        text: judged ? T.tour.judged : T.tour.open,
      }),
    ],
  );
  if (open) toggle.dataset.focus = 'true';
  toggle.addEventListener('click', () => handlers.open(open ? null : site.id));

  const choice = (label: string, risk: boolean, key: string, testId: string): HTMLElement => {
    const node = button(label, () => handlers.classify(site.id, risk), { testId });
    node.setAttribute('aria-pressed', String(judged && chosen === risk));
    node.dataset.key = key;
    return node;
  };
  const card = open
    ? el('div', { class: 'place-card', attrs: { 'data-testid': 'place-card' } }, [
        showDraftLabel && site.status === 'entwurf'
          ? el('p', { class: 'draft-badge', text: T.situation.draft })
          : null,
        el('p', { attrs: { 'data-testid': 'observation' }, text: site.beobachtung }),
        el('p', { class: 'muted small', text: T.tour.question }),
        el('div', { class: 'actions' }, [
          choice(T.tour.register, true, '1', 'register'),
          choice(T.tour.noRisk, false, '2', 'no-risk'),
        ]),
      ])
    : null;
  return el('li', { attrs: { 'data-site': site.id, 'data-state': judged ? 'judged' : 'open' } }, [
    toggle,
    card,
  ]);
}

/**
 * M-12, M-15: the tour as a list of places. It is the whole tour where nothing is drawn
 * (`?renderer=none`) and the keyboard's way through it everywhere else.
 */
export function tourScreen(
  level: Level,
  run: LevelRun,
  openSiteId: string | null,
  handlers: TourHandlers,
  showDraftLabel: boolean,
): HTMLElement {
  const tour = run.tour;
  if (!tour || !level.rundgang) throw new Error(`${level.id} has no tour to show`);
  const review = tourReview(tour, level);
  const judged = judgedCount(tour);
  const total = tour.siteIds.length;
  return el('div', { class: 'screen', attrs: { 'data-screen': 'tour' } }, [
    eyebrow(level, T.tour.eyebrow),
    heading(T.tour.heading, 'h1', openSiteId === null),
    el('p', { text: level.rundgang.einleitung }),
    el('h2', { text: T.tour.places }),
    el('p', {
      class: 'tour-count',
      text: T.tour.count(judged, total),
      attrs: { 'data-testid': 'tour-count', 'data-judged': String(judged), 'aria-live': 'polite' },
    }),
    el(
      'ul',
      { class: 'plain-list places', attrs: { 'data-testid': 'tour-places' } },
      review.map(({ site }) =>
        placeItem(site, tour, site.id === openSiteId, handlers, showDraftLabel),
      ),
    ),
    el('p', { class: 'muted small', text: T.tour.finishHint(total - judged) }),
    el('div', { class: 'actions' }, [
      // Enter must not end the tour by accident: the button leads only once all is judged.
      button(T.tour.finish, handlers.finish, { primary: judged === total, testId: 'finish-tour' }),
    ]),
  ]);
}

function reviewItem(item: TourReviewItem): HTMLElement {
  let yours: string = T.tour.yours.open;
  if (item.judged) yours = item.judgedRisk ? T.tour.yours.risk : T.tour.yours.none;
  return el('li', { attrs: { 'data-site': item.site.id, 'data-correct': String(item.correct) } }, [
    el('h3', { text: T.tour.place[item.site.ort] }),
    el('p', { text: item.site.beobachtung }),
    el('p', { class: 'chosen', text: yours }),
    el('p', {}, [
      el('span', {
        class: `rating ${item.correct ? 'rating-gut' : 'rating-riskant'}`,
        text: item.correct ? T.tour.verdict.right : T.tour.verdict.wrong,
      }),
      el('span', {
        class: 'cause-loss',
        text: ` ${item.site.istRisiko ? T.tour.truth.risk : T.tour.truth.none}`,
      }),
    ]),
    el('p', { text: item.site.erklaerung }),
    el('p', { class: 'muted small', text: T.tour.drone[tourType(item.site)] }),
  ]);
}

/** M-14: all places with right or wrong, the explanation and whether the drone was right. */
export function tourResultScreen(
  level: Level,
  run: LevelRun,
  handlers: Pick<TourHandlers, 'next'>,
): HTMLElement {
  const tour = run.tour;
  const result = tour?.result;
  if (!tour || !result) throw new Error(`${level.id} has no finished tour to show`);
  const change = result.delta.stabilitaet;
  return el(
    'div',
    {
      class: 'screen',
      attrs: {
        'data-screen': 'tour-result',
        'data-grade': result.grade,
        'data-correct': String(result.correct),
      },
    },
    [
      eyebrow(level, T.tour.eyebrow),
      heading(T.tour.resultHeading),
      el('p', {
        class: 'lead',
        attrs: { 'data-testid': 'tour-lead' },
        text: T.tour.resultLead(result.correct, tour.siteIds.length),
      }),
      el('p', { attrs: { 'data-testid': 'tour-effect' } }, [
        el('span', { text: T.tour.effect[result.grade](result.points) }),
        change !== 0 ? el('strong', { text: ` ${T.tour.stability(signed(change))}.` }) : null,
      ]),
      el(
        'ol',
        { class: 'decisions', attrs: { 'data-testid': 'tour-review' } },
        tourReview(tour, level).map(reviewItem),
      ),
      el('div', { class: 'actions' }, [
        button(T.tour.toSituations, handlers.next, { primary: true, testId: 'next' }),
      ]),
    ],
  );
}

export function resultScreen(level: Level, run: LevelRun, handlers: ResultHandlers): HTMLElement {
  const failed = run.outcome !== 'completed';
  const score = acceptance(run);
  const children: (HTMLElement | null)[] = [];
  const kicker = T.briefing.eyebrow(level.nummer, level.titel);

  if (run.outcome === 'collapsed') {
    const gauges: GaugeKey[] = collapsedGauges(run.gauges);
    children.push(
      signHead(kicker, T.result.collapsed, 'danger'),
      el('p', {
        class: 'stamp',
        text: T.result.siteClosed,
        attrs: { 'data-testid': 'site-closed' },
      }),
      el('p', {
        class: 'lead',
        attrs: { 'data-testid': 'collapse-reason' },
        text: T.result.collapsedLead(gauges.map((key) => T.gauges[key]).join(', ')),
      }),
      el('h2', { text: T.result.causes }),
      el('ol', { class: 'decisions', attrs: { 'data-testid': 'causes' } }, [
        ...collapseCauses(run.history, gauges).map(({ choice, gauge, loss }) =>
          causeItem(level, choice, T.result.causeLoss(T.gauges[gauge], loss)),
        ),
        ...eventCauseItems(level, run, gauges),
      ]),
    );
  } else if (run.outcome === 'rejected') {
    children.push(
      signHead(kicker, T.result.rejected, 'stop'),
      el('p', {
        class: 'stamp',
        text: T.sequence.rejected,
        attrs: { 'data-testid': 'not-accepted' },
      }),
      el('p', {
        class: 'lead',
        attrs: { 'data-testid': 'rejected-reason' },
        text: T.result.rejectedLead(score.points, score.required, score.max),
      }),
      el('h2', { text: T.result.rejectedCauses }),
      el(
        'ol',
        { class: 'decisions', attrs: { 'data-testid': 'causes' } },
        run.history.filter((c) => c.rating !== 'gut').map((choice) => causeItem(level, choice, '')),
      ),
    );
  } else {
    children.push(
      signHead(kicker, T.result.completed, 'good'),
      el('p', {
        class: 'stamp stamp-good',
        text: T.sequence.completed,
        attrs: { 'data-testid': 'accepted' },
      }),
      el('p', { class: 'lead', text: T.result.completedLead }),
      el('p', { class: 'result-stars' }, [
        starsBadge(starsFor(run)),
        el('span', { class: 'muted', text: ` · ${T.result.points(score.points, score.max)}` }),
      ]),
    );
  }

  children.push(
    el('h2', { text: T.result.goals }),
    el(
      'ul',
      { class: 'plain-list goals', attrs: { 'data-testid': 'goals' } },
      goalResults(level, run.history).map((goal) =>
        el('li', { class: `goal-${goal.status}` }, [
          el('strong', { text: `${T.goalStatus[goal.status]}: ` }),
          el('span', { text: goal.text }),
        ]),
      ),
    ),
    run.tour?.result ? el('h2', { text: T.tour.heading }) : null,
    run.tour?.result
      ? el('p', {
          attrs: { 'data-testid': 'tour-summary' },
          text: T.tour.summary(
            run.tour.result.correct,
            run.tour.siteIds.length,
            run.tour.result.points,
          ),
        })
      : null,
    el('h2', { text: T.result.decisions }),
    decisionList(level, run.history),
    run.events?.some((round) => round.strategy !== null)
      ? el('h2', { text: T.events.heading })
      : null,
    run.events?.some((round) => round.strategy !== null) ? eventList(level, run) : null,
  );

  const actions = failed
    ? [
        button(T.result.restart, handlers.restart, { primary: true, testId: 'restart' }),
        button(T.result.toCity, handlers.toCity, { testId: 'to-city' }),
      ]
    : [
        handlers.nextLevel
          ? button(T.result.nextLevel, handlers.nextLevel, { primary: true, testId: 'next-level' })
          : null,
        button(T.result.toCity, handlers.toCity, {
          primary: !handlers.nextLevel,
          testId: 'to-city',
        }),
        button(T.result.repeat, handlers.restart, { testId: 'restart' }),
      ];
  children.push(el('div', { class: 'actions' }, actions));

  return el(
    'div',
    { class: 'screen', attrs: { 'data-screen': 'result', 'data-outcome': run.outcome } },
    children,
  );
}

export interface ReportHandlers {
  copy(text: string, status: HTMLElement): void;
}

/** L-04, L-06: the report is always visible before it is copied, and doubles as the fallback. */
export function reportBlock(report: string, handlers: ReportHandlers): HTMLElement {
  const area = el('textarea', {
    class: 'report',
    attrs: {
      readonly: 'true',
      rows: '8',
      'aria-label': T.menuScreen.reportLabel,
      'data-testid': 'report',
      spellcheck: 'false',
    },
  });
  area.value = report;
  const status = el('p', {
    class: 'muted small',
    attrs: { role: 'status', 'data-testid': 'copy-status' },
  });
  return el('div', { class: 'report-block' }, [
    area,
    button(T.menuScreen.copy, () => handlers.copy(report, status), { testId: 'copy-report' }),
    status,
  ]);
}

export interface MenuHandlers extends ReportHandlers {
  back(): void;
  abort: (() => void) | null;
  askReset(): void;
}

/** S-13: opens in a new tab, so a run in progress is not interrupted. */
export function legalLink(): HTMLElement {
  return el('p', { class: 'legal-link' }, [
    el('a', {
      text: T.menuScreen.legal,
      attrs: {
        href: T.menuScreen.legalHref,
        target: '_blank',
        rel: 'noopener',
        'data-testid': 'legal-link',
      },
    }),
  ]);
}

export function menuScreen(
  report: string,
  build: { version: string; commit: string },
  messages: readonly string[],
  handlers: MenuHandlers,
): HTMLElement {
  return el('div', { class: 'screen', attrs: { 'data-screen': 'menu' } }, [
    signHead(T.appTitle, T.menuScreen.heading, 'board'),
    notices(messages),
    el('div', { class: 'actions' }, [
      button(T.back, handlers.back, { primary: true, testId: 'menu-back' }),
      handlers.abort ? button(T.menuScreen.abort, handlers.abort, { testId: 'abort' }) : null,
    ]),
    el('h2', { text: T.menuScreen.reportHeading }),
    el('p', { text: T.menuScreen.reportLead }),
    reportBlock(report, handlers),
    el('h2', { text: T.menuScreen.resetHeading }),
    el('p', { class: 'muted', text: T.city.deviceHint }),
    el('div', { class: 'actions' }, [
      button(T.menuScreen.reset, handlers.askReset, { testId: 'reset' }),
    ]),
    // P-01: this is the earlier game; the project in five phases is what the address opens.
    el('p', {}, [
      el('a', {
        text: T.project.menu.projectLink,
        attrs: { href: '?', 'data-testid': 'project-link' },
      }),
    ]),
    legalLink(),
    el('p', {
      class: 'muted small',
      attrs: { 'data-testid': 'version' },
      text: T.menuScreen.version(build.version, build.commit),
    }),
  ]);
}

export function confirmResetScreen(handlers: { yes(): void; no(): void }): HTMLElement {
  return el('div', { class: 'screen', attrs: { 'data-screen': 'confirm-reset' } }, [
    heading(T.confirmReset.heading),
    el('p', { text: T.confirmReset.lead }),
    el('div', { class: 'actions' }, [
      button(T.confirmReset.no, handlers.no, { primary: true, testId: 'reset-no' }),
      button(T.confirmReset.yes, handlers.yes, { class: 'btn-danger', testId: 'reset-yes' }),
    ]),
  ]);
}

export interface DebugInfo {
  stats: RenderStats;
  run: LevelRun | null;
  levels: readonly { id: string; nummer: number }[];
}

function shown(value: number | null): string {
  return value === null ? '–' : String(value);
}

/** L-09: the values of the debug overlay. Rebuilt often, so it holds nothing clickable. */
export function debugValues(info: DebugInfo): HTMLElement {
  const { stats, run } = info;
  const rows: [string, string][] = [
    [
      T.debug.fps,
      `${shown(stats.fps)} (Ø ${shown(stats.fpsAverage)}, min ${shown(stats.fpsMinimum)})`,
    ],
    [T.debug.drawCalls, shown(stats.drawCalls)],
    [T.debug.triangles, shown(stats.triangles)],
    [T.debug.quality, shown(stats.quality)],
    [T.debug.level, run ? `${run.levelId} · ${run.phase} · ${run.step + 1}` : '–'],
    [T.debug.seed, run ? String(run.seed) : '–'],
    [
      T.debug.gauges,
      run ? GAUGE_KEYS.map((key) => `${T.gauges[key]} ${run.gauges[key]}`).join(' · ') : '–',
    ],
  ];
  return el(
    'dl',
    {},
    rows.flatMap(([label, value]) => [el('dt', { text: label }), el('dd', { text: value })]),
  );
}

/**
 * L-09: the frame of the debug overlay with the level jump. Built once: buttons that were
 * replaced twice a second could not be clicked reliably.
 */
export function debugFrame(
  levels: DebugInfo['levels'],
  values: HTMLElement,
  jump: (levelId: string) => void,
): HTMLElement {
  return el(
    'aside',
    { class: 'debug', attrs: { 'data-testid': 'debug', 'aria-label': T.debug.heading } },
    [
      el('strong', { text: T.debug.heading }),
      values,
      el(
        'div',
        { class: 'debug-jump' },
        levels.map((level) =>
          button(T.debug.jump(level.nummer), () => jump(level.id), {
            class: 'btn-debug',
            testId: `jump-${level.id}`,
          }),
        ),
      ),
    ],
  );
}

export function debugAttributes(info: DebugInfo): Record<string, string> {
  return {
    'data-draw-calls': shown(info.stats.drawCalls),
    'data-triangles': shown(info.stats.triangles),
    'data-seed': info.run ? String(info.run.seed) : '',
  };
}

/** L-08: what the player sees instead of a white page. */
export function errorScreen(
  report: string,
  handlers: ReportHandlers & { reload(): void },
): HTMLElement {
  return el('div', { class: 'screen', attrs: { 'data-screen': 'error', role: 'alert' } }, [
    heading(T.error.heading),
    el('p', { text: T.error.lead }),
    el('div', { class: 'actions' }, [
      button(T.error.reload, handlers.reload, { primary: true, testId: 'reload' }),
    ]),
    el('h2', { text: T.menuScreen.reportHeading }),
    el('p', { text: T.menuScreen.reportLead }),
    reportBlock(report, handlers),
  ]);
}
