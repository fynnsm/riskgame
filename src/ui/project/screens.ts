import type { PhaseContent, Project, ProjectContent } from '../../content/project-schema.ts';
import type { Option, Situation } from '../../content/schema.ts';
import { GAUGE_KEYS } from '../../content/schema.ts';
import { BALANCE } from '../../core/balance.ts';
import type { ChoiceRecord } from '../../core/game.ts';
import type { Gauges } from '../../core/gauges.ts';
import type { PhaseRun } from '../../core/project/flow.ts';
import { phaseScore, phaseStars } from '../../core/project/flow.ts';
import type { PhaseStep, ProjectSave } from '../../core/project/project.ts';
import { projectStars } from '../../core/project/project.ts';
import type { Lifecycle, Register, RegisterEntry } from '../../core/project/register.ts';
import type { RenderStats } from '../../core/scene.ts';
import { rankedEntries } from '../../core/project/register.ts';
import { collapsedGauges } from '../../core/scoring.ts';
import { formatDuration } from '../../logging/report.ts';
import { button, el } from '../dom.ts';
import { theoryGraphic } from '../graphics.ts';
import type { ReportHandlers } from '../screens.ts';
import {
  aiOutput,
  deltaList,
  gaugeMeters,
  heading,
  legalLink,
  notices,
  ratingBadge,
  reportBlock,
  starsBadge,
  videoBlock,
} from '../screens.ts';
import { T } from '../texts.ts';

const P = T.project;

/**
 * The small line above a title: the phase and the step within it. Without a step there is
 * nothing to add to the title and the phase bar (D-06), so there is no line.
 */
function eyebrow(phase: PhaseContent, step?: string): HTMLElement | null {
  return step ? el('p', { class: 'eyebrow', text: P.eyebrow(phase.titel, step) }) : null;
}

function screen(name: string, children: (Node | null)[], attrs: Record<string, string> = {}) {
  return el('div', { class: 'screen', attrs: { 'data-screen': name, ...attrs } }, children);
}

/** The gauges of the project, shown above every screen once a project runs. */
export function projectHud(gauges: Gauges, delta: Gauges | null): HTMLElement {
  return el('div', { class: 'hud', attrs: { 'data-testid': 'hud' } }, [gaugeMeters(gauges, delta)]);
}

/**
 * D-06: where the project stands, as one line and five steps. The line says everything; the
 * steps repeat it for the eye, so they are hidden from screen readers.
 */
export function phaseBar(steps: readonly PhaseStep[], title: string | null): HTMLElement {
  const current = steps.indexOf('now') + 1;
  const line =
    current > 0
      ? [
          el('span', { text: P.phaseBar.position(current, steps.length) }),
          title ? el('span', { class: 'phase-bar-title', text: P.phaseBar.title(title) }) : null,
        ]
      : [el('span', { text: P.phaseBar.finished })];
  return el(
    'div',
    {
      class: 'phase-bar',
      attrs: { 'data-testid': 'phase-bar', 'data-current': String(current) },
    },
    [
      el('p', { class: 'phase-bar-text' }, line),
      el(
        'div',
        { class: 'phase-steps', attrs: { 'aria-hidden': 'true' } },
        steps.map((step) => el('span', { class: `phase-step phase-step-${step}` })),
      ),
    ],
  );
}

/** L-09: what the picture of the project costs, for `?debug=1` and for the tests of the 3D view. */
export function projectDebug(stats: RenderStats, floors: number): HTMLElement {
  const shown = (value: number | null) => (value === null ? '' : String(Math.round(value)));
  return el(
    'aside',
    {
      class: 'debug',
      attrs: {
        'data-testid': 'debug',
        'aria-label': T.debug.heading,
        'data-draw-calls': shown(stats.drawCalls),
        'data-triangles': shown(stats.triangles),
        'data-quality': shown(stats.quality),
        'data-floors': String(floors),
      },
    },
    [
      el('strong', { text: T.debug.heading }),
      el('p', {
        text: `${shown(stats.fps)} fps · ${shown(stats.drawCalls)} calls · ${shown(stats.triangles)} tris · ${floors} floors`,
      }),
    ],
  );
}

/** P-01: the way to the earlier game of five levels. A plain link: it is another page of the same site. */
function classicLink(): HTMLElement {
  return el('p', {}, [
    el('a', {
      text: P.menu.classicLink,
      attrs: { href: '?klassik=1', 'data-testid': 'classic-link' },
    }),
  ]);
}

export function unavailableScreen(errors: readonly string[]): HTMLElement {
  return screen('project-unavailable', [
    heading(P.unavailable.heading),
    el('p', { text: P.unavailable.lead }),
    errors.length > 0
      ? el(
          'ul',
          { class: 'error-list', attrs: { 'data-testid': 'content-errors' } },
          errors.map((message) => el('li', { text: message })),
        )
      : null,
    classicLink(),
  ]);
}

export function startScreen(
  content: ProjectContent,
  messages: readonly string[],
  resumable: boolean,
  begin: () => void,
): HTMLElement {
  // D-08: a signboard as it stands in front of a building site, and a card with the way in.
  const fact = (name: string, value: string): HTMLElement[] => [
    el('dt', { text: name }),
    el('dd', { text: value }),
  ];
  return screen('project-start', [
    el('div', { class: 'signboard', attrs: { 'data-testid': 'signboard' } }, [
      el('p', { class: 'signboard-name', text: T.appTitle }),
      el('div', { class: 'signboard-body' }, [
        heading(content.project.titel),
        el('dl', { class: 'signboard-facts' }, [
          ...fact(P.start.facts.lead, P.start.facts.you),
          ...fact(P.start.facts.course, P.start.facts.phases(content.phases.length)),
        ]),
      ]),
    ]),
    el('div', { class: 'signboard-posts', attrs: { 'aria-hidden': 'true' } }, [
      el('span'),
      el('span'),
    ]),
    el('div', { class: 'start-card', attrs: { 'data-testid': 'start-card' } }, [
      notices(messages),
      el('p', { class: 'lead', text: P.start.short }),
      el('div', { class: 'actions actions-main' }, [
        button(resumable ? P.start.resume : P.start.begin, begin, {
          primary: true,
          testId: 'project-begin',
        }),
      ]),
      el('details', { class: 'start-more', attrs: { 'data-testid': 'start-more' } }, [
        el('summary', { text: P.start.more }),
        el('p', { text: content.project.beschreibung }),
        el('p', { text: P.start.lead }),
        el('p', { class: 'muted small', text: T.city.deviceHint }),
      ]),
      el('h2', { text: P.start.phasesHeading }),
      el(
        'ol',
        { class: 'phase-list', attrs: { 'data-testid': 'phase-list' } },
        content.phases.map((phase) => el('li', { text: phase.titel })),
      ),
      el('p', {
        class: 'muted small',
        text: P.start.tower,
        attrs: { 'data-testid': 'tower-hint' },
      }),
    ]),
  ]);
}

export function briefingScreen(
  phase: PhaseContent,
  messages: readonly string[],
  next: () => void,
): HTMLElement {
  const { tranche } = BALANCE.project;
  const percent = Math.round(BALANCE.acceptance.minScoreRatio * 100);
  return screen('briefing', [
    eyebrow(phase),
    heading(phase.titel),
    notices(messages),
    el('p', { class: 'lead', text: phase.einleitung }),
    el('h2', { text: P.briefing.goals }),
    el(
      'ul',
      {},
      phase.lernziele.map((goal) => el('li', { text: goal.text })),
    ),
    el('p', {
      class: 'muted',
      text: phase.nummer > 1 ? P.briefing.tranche(tranche.budget, tranche.zeit) : P.briefing.gauges,
      attrs: { 'data-testid': 'briefing-gauges' },
    }),
    el('p', { class: 'muted', text: P.briefing.acceptance(percent) }),
    el('div', { class: 'actions' }, [
      button(P.briefing.begin, next, { primary: true, testId: 'next' }),
    ]),
  ]);
}

function riskTitle(project: Project, riskId: string): string {
  return project.risiken.find((r) => r.id === riskId)?.titel ?? riskId;
}

export interface LateHandlers {
  add(riskId: string): void;
  next(): void;
}

/** P-23: the team reports risks that are missing; each can be taken up for some time. */
export function lateReportScreen(
  project: Project,
  phase: PhaseContent,
  run: PhaseRun,
  handlers: LateHandlers,
): HTMLElement {
  const cost = BALANCE.project.lateReport.costTime;
  return screen('late-report', [
    eyebrow(phase),
    heading(P.late.heading),
    el('p', { text: P.late.lead }),
    el(
      'ul',
      { class: 'plain-list', attrs: { 'data-testid': 'late-risks' } },
      run.lateOffered.map((riskId, index) => {
        const risk = project.risiken.find((r) => r.id === riskId);
        const place = project.orte.find((o) => o.id === risk?.ort);
        const added = run.lateAdded.includes(riskId);
        return el('li', { class: 'card', attrs: { 'data-risk': riskId } }, [
          el('h2', { text: riskTitle(project, riskId) }),
          risk?.art === 'echt' ? el('p', { text: risk.ereignis }) : null,
          place ? el('p', { class: 'muted small', text: P.late.where(place.name) }) : null,
          added
            ? el('p', {
                class: 'status',
                text: P.late.added,
                attrs: { 'data-testid': 'late-added' },
              })
            : button(P.late.add(cost), () => handlers.add(riskId), {
                testId: `late-add-${index + 1}`,
              }),
        ]);
      }),
    ),
    el('div', { class: 'actions' }, [
      button(T.next, handlers.next, { primary: true, testId: 'next' }),
    ]),
  ]);
}

export interface TheoryHandlers {
  next(): void;
  skip(): void;
}

export function theoryScreen(
  phase: PhaseContent,
  run: PhaseRun,
  handlers: TheoryHandlers,
): HTMLElement {
  const step = phase.theorie[run.theoryIndex];
  const position = T.theory.progress(run.theoryIndex + 1, phase.theorie.length);
  const body: (HTMLElement | null)[] = [];
  if (step?.typ === 'karte') {
    body.push(el('p', { text: step.text }));
    if (step.grafik) body.push(theoryGraphic(step.grafik));
  } else if (step?.typ === 'video') {
    body.push(videoBlock(step));
  }
  return screen('theory', [
    eyebrow(phase, position),
    heading(step?.titel ?? ''),
    ...body,
    el('div', { class: 'actions' }, [
      button(T.next, handlers.next, { primary: true, testId: 'next' }),
      run.canSkipTheory ? button(T.theory.skip, handlers.skip, { testId: 'skip-theory' }) : null,
    ]),
  ]);
}

export function situationScreen(
  phase: PhaseContent,
  run: PhaseRun,
  situation: Situation,
  options: readonly Option[],
  choose: (option: Option) => void,
  showDraftLabel: boolean,
): HTMLElement {
  const position = T.situation.progress(run.step + 1, run.situationIds.length);
  return screen(
    'situation',
    [
      eyebrow(phase, position),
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
      el('h2', { text: T.situation.optionsHeading }),
      el(
        'div',
        { class: 'options' },
        // F-207: numbered by position, all in the same neutral style; the content ID stays hidden.
        options.map((option, index) => {
          const node = button('', () => choose(option), {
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
    { 'data-situation': situation.id },
  );
}

function findChoice(phase: PhaseContent, choice: ChoiceRecord) {
  const situation = phase.situationen.find((s) => s.id === choice.situationId);
  const option = situation?.optionen.find((o) => o.id === choice.optionId);
  return { situation, option };
}

export function feedbackScreen(phase: PhaseContent, run: PhaseRun, next: () => void): HTMLElement {
  const choice = run.history[run.history.length - 1] as ChoiceRecord;
  const { situation, option } = findChoice(phase, choice);
  const done = run.outcome !== 'running';
  return screen('feedback', [
    eyebrow(phase, T.situation.progress(run.step + 1, run.situationIds.length)),
    heading(situation?.titel ?? ''),
    el('h2', { text: T.feedback.yourChoice }),
    el('p', { class: 'chosen', text: option?.text ?? '' }),
    el('p', {}, [ratingBadge(choice.rating)]),
    el('p', { attrs: { 'data-testid': 'explanation' }, text: option?.erklaerung ?? '' }),
    el('h2', { text: T.feedback.changes }),
    deltaList(choice.delta, choice.gaugesAfter),
    el('div', { class: 'actions' }, [
      button(done ? T.feedback.toResult : T.next, next, { primary: true, testId: 'next' }),
    ]),
  ]);
}

function gaugeList(gauges: Gauges): HTMLElement {
  return el(
    'ul',
    { class: 'plain-list', attrs: { 'data-testid': 'final-gauges' } },
    GAUGE_KEYS.map((key) => el('li', { text: `${T.gauges[key]}: ${gauges[key]}` })),
  );
}

/**
 * D-09: the head of a sign, as it hangs at a building site: a line that says what it is about
 * and the verdict. Yellow for what was accepted, dark for a stop and for the boards that only
 * inform (menu, register), and the warning band only where something fell.
 */
function signHead(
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

/** The evaluation of a phase (P-24): accepted, rejected or collapsed, and what comes next. */
export function phaseResultScreen(
  phase: PhaseContent,
  run: PhaseRun,
  isLast: boolean,
  proceed: () => void,
  /** The phase that follows; null after the last one. */
  nextPhase: PhaseContent | null = null,
): HTMLElement {
  const score = phaseScore(run);
  const outcome = run.outcome;
  let title: string = P.result.completed;
  let lead: string = P.result.completedLead;
  let action: string = isLast ? P.result.toEnd : P.result.next;
  if (outcome === 'collapsed') {
    title = P.result.collapsed;
    lead = P.result.collapsedLead(
      collapsedGauges(run.gauges)
        .map((key) => T.gauges[key])
        .join(', '),
    );
    action = P.result.retry;
  } else if (outcome === 'rejected') {
    title = P.result.rejected;
    lead = P.result.rejectedLead(score.points, score.required, score.max);
    action = P.result.retry;
  }
  return screen(
    'phase-result',
    [
      signHead(
        P.final.phase(phase.nummer, phase.titel),
        title,
        outcome === 'completed' ? 'good' : outcome === 'collapsed' ? 'danger' : 'stop',
      ),
      outcome === 'completed'
        ? el('p', { class: 'result-stars' }, [starsBadge(phaseStars(run))])
        : null,
      el('p', { class: 'lead', text: lead, attrs: { 'data-testid': 'result-lead' } }),
      el('p', {
        text: P.result.points(score.points, score.max),
        attrs: { 'data-testid': 'points' },
      }),
      outcome === 'completed' && nextPhase
        ? el('p', { class: 'next-up', attrs: { 'data-testid': 'next-up' } }, [
            el('span', { class: 'next-up-label', text: P.result.nextUp }),
            el('strong', { text: P.final.phase(nextPhase.nummer, nextPhase.titel) }),
          ])
        : null,
      el('div', { class: 'actions' }, [button(action, proceed, { primary: true, testId: 'next' })]),
      el('h2', { text: P.result.finalGauges }),
      gaugeList(run.gauges),
      run.history.length > 0 ? el('h2', { text: P.result.decisions }) : null,
      run.history.length > 0
        ? el(
            'ol',
            { class: 'decisions' },
            run.history.map((choice) => {
              const { situation, option } = findChoice(phase, choice);
              return el('li', {}, [
                el('h3', { text: situation?.titel ?? choice.situationId }),
                el('p', {}, [ratingBadge(choice.rating)]),
                el('p', { class: 'chosen', text: option?.text ?? '' }),
                el('p', { text: option?.erklaerung ?? '' }),
              ]);
            }),
          )
        : null,
    ],
    { 'data-outcome': outcome },
  );
}

function ratingText(entry: RegisterEntry): string {
  if (!entry.bewertung) return P.register.notRated;
  const { wahrscheinlichkeit, auswirkung, geprueft } = entry.bewertung;
  const rating = P.register.rating(P.levels[wahrscheinlichkeit], P.levels[auswirkung]);
  return `${rating} (${geprueft ? P.register.checked : P.register.unchecked})`;
}

/** P-11: the register as the player has filled it. It never reveals what is true about a risk. */
export function registerScreen(
  project: Project,
  register: Register,
  close: () => void,
): HTMLElement {
  const entries = rankedEntries(register);
  // The label is what a phone shows in place of the column heading (project.css).
  const cell = (label: string, text: string) => el('td', { text, attrs: { 'data-label': label } });
  return screen('register', [
    signHead(project.titel, P.register.heading, 'board'),
    el('p', {
      class: 'muted',
      text: entries.length === 0 ? P.register.empty : P.register.count(entries.length),
      attrs: { 'data-testid': 'register-count', 'data-count': String(entries.length) },
    }),
    entries.length > 0
      ? el(
          'table',
          { class: 'register project-register', attrs: { 'data-testid': 'register-table' } },
          [
            el('thead', {}, [
              el(
                'tr',
                {},
                [
                  P.register.columns.risk,
                  P.register.columns.rating,
                  P.register.columns.measure,
                  P.register.columns.status,
                ].map((text) => el('th', { text, attrs: { scope: 'col' } })),
              ),
            ]),
            el(
              'tbody',
              {},
              entries.map((entry) =>
                el('tr', { attrs: { 'data-risk': entry.riskId } }, [
                  el('th', { attrs: { scope: 'row' } }, [
                    riskTitle(project, entry.riskId),
                    el('br'),
                    el('span', {
                      class: 'muted small',
                      text: entry.top
                        ? `${P.origin[entry.origin]} · ${P.register.top}`
                        : P.origin[entry.origin],
                    }),
                  ]),
                  cell(P.register.columns.rating, ratingText(entry)),
                  cell(
                    P.register.columns.measure,
                    entry.massnahme ? P.strategies[entry.massnahme] : P.register.noMeasure,
                  ),
                  cell(P.register.columns.status, P.status[entry.status]),
                ]),
              ),
            ),
          ],
        )
      : null,
    el('div', { class: 'actions' }, [
      button(P.register.close, close, { primary: true, testId: 'register-close' }),
    ]),
  ]);
}

export interface FinalHandlers {
  restart(): void;
}

/** P-40: the end of the project. What became of every risk is the evaluation. */
export function finalScreen(
  content: ProjectContent,
  save: ProjectSave,
  life: Lifecycle,
  playTimeMs: number,
  handlers: FinalHandlers,
): HTMLElement {
  const { project, phases } = content;
  const maxStars = phases.length * 3;
  return screen('project-final', [
    signHead(
      project.titel,
      P.final.heading,
      'good',
      el('p', { class: 'protocol-stamp', text: P.final.stamp, attrs: { 'data-testid': 'stamp' } }),
    ),
    el('p', { class: 'lead', text: P.final.lead }),
    el('p', {
      class: 'result-stars',
      text: P.final.stars(projectStars(save), maxStars),
      attrs: { 'data-testid': 'project-stars', 'data-stars': String(projectStars(save)) },
    }),
    el('p', { class: 'muted', text: `${P.final.playTime}: ${formatDuration(playTimeMs)}` }),
    el('h2', { text: P.final.phases }),
    el(
      'ul',
      { class: 'plain-list', attrs: { 'data-testid': 'phase-results' } },
      save.results.map((result) =>
        el('li', {}, [
          el('span', {
            text: `${P.final.phase(result.phaseNr, phases[result.phaseNr - 1]?.titel ?? '')} · ${P.result.points(result.points, result.max)} · ${P.final.attempts(result.attempts)} `,
          }),
          starsBadge(result.stars, true),
        ]),
      ),
    ),
    el('h2', { text: P.final.lifecycle }),
    el(
      'ul',
      { class: 'plain-list decisions', attrs: { 'data-testid': 'lifecycle' } },
      life.risks.map((risk) =>
        el('li', { attrs: { 'data-risk': risk.riskId, 'data-finding': risk.finding } }, [
          el('h3', { text: riskTitle(project, risk.riskId) }),
          el('p', {
            text: [
              P.life.finding[risk.finding],
              P.life.rating[risk.rating],
              P.life.measure[risk.measure],
              P.status[risk.status],
              risk.aiUngeprueft ? P.register.unchecked : null,
            ]
              .filter((part) => part !== null)
              .join(' · '),
          }),
        ]),
      ),
    ),
    life.falseEntries.length > 0 ? el('h2', { text: P.final.falseEntries }) : null,
    life.falseEntries.length > 0
      ? el(
          'ul',
          { attrs: { 'data-testid': 'false-entries' } },
          life.falseEntries.map((riskId) => {
            const risk = project.risiken.find((r) => r.id === riskId);
            return el('li', {
              text:
                risk?.art === 'schein'
                  ? `${risk.titel}: ${risk.erklaerung}`
                  : riskTitle(project, riskId),
            });
          }),
        )
      : null,
    el('p', { class: 'muted', text: P.final.dismissed(life.dismissed.length) }),
    el('div', { class: 'actions' }, [
      button(P.final.restart, handlers.restart, { testId: 'project-restart' }),
    ]),
  ]);
}

export interface ProjectMenuHandlers extends ReportHandlers {
  back(): void;
  /** Absent while no project is stored. */
  askReset?: () => void;
}

export function projectMenuScreen(
  report: string,
  build: { version: string; commit: string },
  handlers: ProjectMenuHandlers,
): HTMLElement {
  return screen('menu', [
    signHead(T.appTitle, T.menuScreen.heading, 'board'),
    el('div', { class: 'actions' }, [
      button(T.back, handlers.back, { primary: true, testId: 'menu-back' }),
    ]),
    el('h2', { text: T.menuScreen.reportHeading }),
    el('p', { text: T.menuScreen.reportLead }),
    reportBlock(report, handlers),
    handlers.askReset ? el('h2', { text: P.menu.resetHeading }) : null,
    handlers.askReset ? el('p', { class: 'muted', text: P.menu.resetLead }) : null,
    handlers.askReset
      ? el('div', { class: 'actions' }, [
          button(P.menu.reset, handlers.askReset, { testId: 'project-reset' }),
        ])
      : null,
    el('h2', { text: P.menu.classicHeading }),
    el('p', { class: 'muted', text: P.menu.classicLead }),
    classicLink(),
    legalLink(),
    el('p', {
      class: 'muted small',
      attrs: { 'data-testid': 'version' },
      text: T.menuScreen.version(build.version, build.commit),
    }),
  ]);
}

export function confirmProjectResetScreen(handlers: { yes(): void; no(): void }): HTMLElement {
  return screen('confirm-reset', [
    heading(P.menu.confirmHeading),
    el('p', { text: P.menu.resetLead }),
    el('div', { class: 'actions' }, [
      button(P.menu.confirmNo, handlers.no, { primary: true, testId: 'reset-no' }),
      button(P.menu.confirmYes, handlers.yes, { class: 'btn-danger', testId: 'reset-yes' }),
    ]),
  ]);
}
