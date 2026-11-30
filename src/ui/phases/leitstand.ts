import type { LeitstandSpiel } from '../../content/phases/leitstand.ts';
import { BALANCE } from '../../core/balance.ts';
import type {
  LeitstandAction,
  LeitstandReport,
  LeitstandState,
} from '../../core/phases/leitstand.ts';
import {
  escalationCost,
  findingLabel,
  judgeDecision,
  LEITSTAND_ACTIONS,
  leitstandPoints,
  weeksShowing,
} from '../../core/phases/leitstand.ts';
import type { PhaseInput } from '../../core/project/phase.ts';
import { findEntry } from '../../core/project/register.ts';
import { button, el } from '../dom.ts';
import { guide, guideTarget, help, withPreview } from './guide.ts';
import { heading, signed } from '../screens.ts';
import { GAUGE_KEYS } from '../../content/schema.ts';
import { T } from '../texts.ts';
import type { PhaseViewContext } from './view.ts';
import { definePhaseView } from './view.ts';
import './leitstand.css';

const L = T.project.phases.leitstand;
const B = BALANCE.project.phases.leitstand;

type Ctx = PhaseViewContext<LeitstandSpiel>;
type Send = (input: PhaseInput) => void;

const FEEDBACK_KEYS = ['fehlalarm', 'frueh', 'schwelle', 'akut'] as const;

interface ReportContent {
  meldung: string;
  befund: string;
  draft: boolean;
  /** The title of the risk behind a deviation; null for a false alarm. */
  riskTitle: string | null;
  riskId: string | null;
}

function contentOf(report: LeitstandReport, ctx: Ctx): ReportContent {
  const { abweichungen, fehlalarme } = ctx.phase.spiel;
  if (report.kind === 'abweichung') {
    const deviation = abweichungen.find((d) => d.id === report.sourceId);
    const signal = deviation?.signale[report.stage - 1];
    const risk = ctx.project.risiken.find((r) => r.id === deviation?.risiko);
    return {
      meldung: signal?.meldung ?? '',
      befund: signal?.befund ?? '',
      draft: deviation?.status === 'entwurf',
      riskTitle: risk?.titel ?? null,
      riskId: risk?.id ?? null,
    };
  }
  const alarm = fehlalarme.find((a) => a.id === report.sourceId);
  return {
    meldung: alarm?.meldung ?? '',
    befund: alarm?.befund ?? '',
    draft: alarm?.status === 'entwurf',
    riskTitle: null,
    riskId: null,
  };
}

/** K-01: nothing has been checked yet in the first week, so the first move is still to come. */
const isFresh = (state: LeitstandState): boolean =>
  state.step === 'woche' && state.week === 1 && state.reports.every((r) => !r.revealed);

/** «Budget −3, Zeit −2»: the gauges a cost touches, in their fixed order. */
function costText(delta: Partial<Record<(typeof GAUGE_KEYS)[number], number>>): string {
  const parts = GAUGE_KEYS.filter((key) => (delta[key] ?? 0) !== 0).map(
    (key) => `${T.gauges[key]} ${signed(delta[key] ?? 0)}`,
  );
  return parts.join(', ') || L.explain.noCost;
}

/** K-09: what a decision does and costs for this report, in one line. */
function actionLine(
  action: LeitstandAction,
  report: LeitstandReport,
  state: LeitstandState,
  ctx: Ctx,
): string {
  if (action === 'nichts') return L.explain.nichts;
  if (action === 'beobachten') return L.explain.beobachten(Math.abs(B.watchCost.zeit));
  return L.explain.eskalieren(costText(escalationCost(state, report, { ...ctx, seed: 0 })));
}

function actionLabel(action: LeitstandAction): string {
  if (action === 'beobachten') return L.actions.beobachten(Math.abs(B.watchCost.zeit));
  return L.actions[action];
}

function reportCard(
  report: LeitstandReport,
  index: number,
  state: LeitstandState,
  ctx: Ctx,
  send: Send,
  /** The report whose decision buttons answer to the keys 1 to 3; null if none is pending. */
  pendingId: string | null,
): HTMLElement {
  const content = contentOf(report, ctx);
  const n = index + 1;
  const card = el(
    'li',
    {
      class: 'phase-leitstand-report',
      attrs: {
        'data-testid': `report-${n}`,
        'data-report': report.id,
        'data-source': report.quelle,
        'data-revealed': String(report.revealed),
      },
    },
    [
      el('p', {
        class: 'phase-leitstand-source',
        // P-267: in the picture the sign carries the same number.
        text: ctx.picture ? L.site.numbered(n, L.sources[report.quelle]) : L.sources[report.quelle],
      }),
      ctx.showDraftLabels && content.draft
        ? el('p', { class: 'draft-badge', text: L.draft, attrs: { 'data-testid': 'draft' } })
        : null,
      // K-10: a report that comes from a watch says since when.
      report.free && report.watchedSince !== null
        ? el('p', {
            class: 'phase-leitstand-tag phase-leitstand-tag-watch',
            text: L.watchedSince(report.watchedSince),
            attrs: { 'data-testid': `watched-${n}`, 'data-since': String(report.watchedSince) },
          })
        : null,
      el('p', { class: 'phase-leitstand-text', text: content.meldung }),
      // P-265: what keeps showing at the same place is no coincidence.
      weeksShowing(report) > 1
        ? el('p', {
            class: 'phase-leitstand-note',
            text: L.site.again(weeksShowing(report)),
            attrs: { 'data-testid': `again-${n}`, 'data-weeks': String(weeksShowing(report)) },
          })
        : null,
    ],
  );

  const label = findingLabel(report);
  if (!report.revealed) {
    const check = button(L.check, () => send({ type: 'check', reportId: report.id }), {
      testId: `check-${n}`,
      disabled: state.checksLeft <= 0,
    });
    check.setAttribute('aria-label', `${L.check}: ${content.meldung}`);
    // The keys 1 to 4 check a report, unless a decision is pending: then they decide.
    if (pendingId === null && state.checksLeft > 0) check.dataset.key = String(n);
    guideTarget(check, isFresh(state) && index === 0);
    card.append(el('div', { class: 'actions' }, [check]));
    return card;
  }

  card.append(
    el('div', { class: 'phase-leitstand-finding', attrs: { 'data-testid': `finding-${n}` } }, [
      el('p', { class: 'phase-leitstand-label', text: L.finding }),
      // K-08: the finding in the terms of the rule: below the threshold watch, above escalate.
      label
        ? el('p', {
            class: `phase-leitstand-tag phase-leitstand-tag-${label}`,
            text: L.labels[label],
            attrs: { 'data-testid': `label-${n}`, 'data-label': label },
          })
        : null,
      report.free ? el('p', { class: 'phase-leitstand-note', text: L.watchedBefore }) : null,
      el('p', { text: content.befund }),
      content.riskTitle ? el('p', { text: L.concerns(content.riskTitle) }) : null,
      content.riskTitle &&
      content.riskId &&
      findEntry(ctx.register, content.riskId)?.origin === 'ueberwachung'
        ? el('p', {
            class: 'phase-leitstand-note',
            text: L.newEntry(content.riskTitle),
            attrs: { 'data-testid': `new-entry-${n}` },
          })
        : null,
    ]),
  );

  if (!report.decision) {
    card.append(
      el(
        'div',
        { class: 'actions phase-leitstand-decisions' },
        LEITSTAND_ACTIONS.map((action, i) => {
          const node = button(
            actionLabel(action),
            () => send({ type: 'decide', reportId: report.id, action }),
            { testId: `decide-${n}-${action}` },
          );
          if (pendingId === report.id) node.dataset.key = String(i + 1);
          // K-11: the gauges show the cost of the decision under the finger.
          if (action === 'beobachten') withPreview(node, B.watchCost);
          if (action === 'eskalieren') {
            withPreview(node, escalationCost(state, report, { ...ctx, seed: 0 }));
          }
          // K-09: what the button does and costs stands right below it.
          return el('div', { class: 'phase-leitstand-choice' }, [
            node,
            el('p', {
              class: 'small phase-leitstand-explain',
              text: actionLine(action, report, state, ctx),
              attrs: { 'data-testid': `explain-${action}-${n}` },
            }),
          ]);
        }),
      ),
    );
    return card;
  }

  const rating = judgeDecision(report.stage, report.decision);
  const key = FEEDBACK_KEYS[report.stage] ?? 'akut';
  card.append(
    el(
      'div',
      {
        class: 'phase-leitstand-feedback',
        attrs: { 'data-testid': `feedback-${n}`, 'data-rating': rating },
      },
      [
        el('p', { class: 'phase-leitstand-label', text: L.decided[report.decision] }),
        el('p', { text: L.feedback[key][report.decision] }),
      ],
    ),
  );
  return card;
}

function riskTitle(ctx: Ctx, riskId: string): string {
  return ctx.project.risiken.find((r) => r.id === riskId)?.titel ?? riskId;
}

function occurredNotice(state: LeitstandState, ctx: Ctx): HTMLElement | null {
  if (state.occurred.length === 0) return null;
  return el('div', { class: 'notice', attrs: { 'data-testid': 'occurred', role: 'status' } }, [
    el('p', { class: 'phase-leitstand-label', text: L.occurredHeading }),
    el(
      'ul',
      {},
      state.cases
        .filter((c) => state.occurred.includes(c.id))
        .map((c) => el('li', { text: L.occurred(riskTitle(ctx, c.riskId)) })),
    ),
  ]);
}

function weekScreen(state: LeitstandState, ctx: Ctx, send: Send): HTMLElement {
  const pending = state.reports.find((r) => r.revealed && !r.decision) ?? null;
  const last = state.week >= B.weeks;
  return el(
    'div',
    {
      class: 'screen phase-leitstand',
      attrs: {
        'data-screen': 'game',
        'data-game': 'leitstand',
        'data-step': 'woche',
        'data-week': String(state.week),
      },
    },
    [
      el('p', { class: 'eyebrow', text: T.project.game.heading }),
      heading(L.weekTitle(state.week, B.weeks)),
      isFresh(state) ? guide(ctx.picture ? L.guide.site : L.guide.list, L.guide.goal) : null,
      occurredNotice(state, ctx),
      el('p', {
        class: 'phase-leitstand-checks',
        text: L.checksLeft(state.checksLeft),
        attrs: { 'data-testid': 'checks-left', 'data-count': String(state.checksLeft) },
      }),
      el('h2', { text: L.reportsHeading }),
      el(
        'ol',
        { class: 'phase-leitstand-reports', attrs: { 'data-testid': 'reports' } },
        state.reports.map((report, i) =>
          reportCard(report, i, state, ctx, send, pending?.id ?? null),
        ),
      ),
      pending
        ? el('p', {
            class: 'phase-leitstand-note',
            text: L.decideFirst,
            attrs: { 'data-testid': 'decide-first' },
          })
        : null,
      el('div', { class: 'actions' }, [
        button(last ? L.lastWeek : L.endWeek, () => send({ type: 'endWeek' }), {
          primary: true,
          testId: 'next',
          disabled: pending !== null,
        }),
      ]),
      help(ctx.picture ? [L.site.lead, L.weekLead] : [L.gameLead, L.weekLead]),
    ],
  );
}

function summaryScreen(state: LeitstandState, ctx: Ctx, send: Send): HTMLElement {
  const max = state.cases.length * B.points.rechtzeitig;
  const points = leitstandPoints(state);
  return el(
    'div',
    {
      class: 'screen phase-leitstand',
      attrs: { 'data-screen': 'game', 'data-game': 'leitstand', 'data-step': 'bilanz' },
    },
    [
      el('p', { class: 'eyebrow', text: T.project.game.heading }),
      heading(L.summaryTitle),
      el('p', { text: state.cases.length > 0 ? L.summaryLead : L.noCases }),
      occurredNotice(state, ctx),
      el(
        'ul',
        { class: 'phase-leitstand-summary', attrs: { 'data-testid': 'summary' } },
        state.cases.map((c) =>
          el('li', { attrs: { 'data-case': c.id, 'data-outcome': c.outcome } }, [
            el('strong', { text: riskTitle(ctx, c.riskId) }),
            el('span', {
              text: `: ${L.outcomes[c.outcome]}, ${L.outcomePoints(B.points[c.outcome], B.points.rechtzeitig)}`,
            }),
            c.silent ? el('p', { class: 'phase-leitstand-note', text: L.silent }) : null,
          ]),
        ),
      ),
      el('p', {
        text: L.falseEscalations(state.falseEscalations),
        attrs: {
          'data-testid': 'false-escalations',
          'data-count': String(state.falseEscalations),
        },
      }),
      el('p', {
        class: 'phase-leitstand-label',
        text: L.summaryPoints(points, max),
        attrs: {
          'data-testid': 'leitstand-points',
          'data-points': String(points),
          'data-max': String(max),
        },
      }),
      el('div', { class: 'actions' }, [
        button(T.next, () => send({ type: 'close' }), { primary: true, testId: 'next' }),
      ]),
    ],
  );
}

/** Phase 4: the control room as text (P-263). It draws the state and sends inputs, no more. */
export const leitstandView = definePhaseView<LeitstandState, LeitstandSpiel>({
  id: 'leitstand',
  render: (state, ctx, send) =>
    state.step === 'woche' ? weekScreen(state, ctx, send) : summaryScreen(state, ctx, send),
  // P-267: a sign in the picture sends an inspector to its report, while one is free.
  pick(spotId, state, _ctx, send) {
    const report = state.reports.find((r) => `sign:${r.id}` === spotId);
    if (state.step === 'woche' && report && !report.revealed && state.checksLeft > 0) {
      send({ type: 'check', reportId: report.id });
    }
  },
  spotName(spotId, state, ctx) {
    const report = state.reports.find((r) => `sign:${r.id}` === spotId);
    return report ? `${L.check}: ${contentOf(report, ctx).meldung}` : '';
  },
  spotGuide(spotId, state) {
    const first = state.reports[0];
    return isFresh(state) && first !== undefined && spotId === `sign:${first.id}`;
  },
  spotBadge(spotId, state) {
    const index = state.reports.findIndex((r) => `sign:${r.id}` === spotId);
    return index < 0 ? '' : String(index + 1);
  },
});
