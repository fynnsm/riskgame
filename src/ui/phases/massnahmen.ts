import type { MassnahmenSpiel } from '../../content/phases/massnahmen.ts';
import type { StrategyId } from '../../content/schema.ts';
import { GAUGE_KEYS, STRATEGY_IDS } from '../../content/schema.ts';
import { BALANCE } from '../../core/balance.ts';
import type { Gauges } from '../../core/gauges.ts';
import type {
  MassnahmenState,
  MeasureReview,
  PlanCost,
  SectionResult,
} from '../../core/phases/massnahmen.ts';
import {
  aiEstimate,
  launchProblem,
  planCost,
  planOf,
  planScore,
  reviewPlan,
  strategyCost,
} from '../../core/phases/massnahmen.ts';
import type { PhaseInput } from '../../core/project/phase.ts';
import { findEntry, findRisk } from '../../core/project/register.ts';
import { button, el } from '../dom.ts';
import { gameName, guide, guideTarget, help, withPreview } from './guide.ts';
import { heading, signed } from '../screens.ts';
import { T } from '../texts.ts';
import type { PhaseViewContext } from './view.ts';
import { definePhaseView } from './view.ts';
import './massnahmen.css';

/**
 * Phase 3, «Planen und Zeitraffer» (P-200 ff.), as text. Every screen is drawn from the state
 * the rules in core hold; costs, problems and verdicts are asked of core, never worked out here.
 */

const M = T.project.phases.massnahmen;
const P = T.project;
const SECTIONS = BALANCE.project.phases.massnahmen.sections;

type Ctx = PhaseViewContext<MassnahmenSpiel>;
type Send = (input: PhaseInput) => void;

/** The view context has what the rules call the phase context, except the seed they no longer need. */
const rules = (ctx: Ctx) => ({ project: ctx.project, phase: ctx.phase, draw: ctx.draw, seed: 0 });

function screen(stage: string, children: (HTMLElement | null)[]): HTMLElement {
  return el(
    'div',
    {
      class: 'screen phase-massnahmen',
      attrs: { 'data-screen': 'game', 'data-game': 'massnahmen', 'data-stage': stage },
    },
    children,
  );
}

const costText = (cost: PlanCost) => M.cost(cost.budget, cost.zeit);

/** «Budget −5, Zeit −11»: the gauges a risk touched, in their fixed order. */
function damageText(delta: Gauges): string {
  return GAUGE_KEYS.filter((key) => delta[key] !== 0)
    .map((key) => `${T.gauges[key]} ${signed(delta[key])}`)
    .join(', ');
}

function riskTitle(ctx: Ctx, riskId: string): string {
  return findRisk(ctx.project, riskId).titel;
}

/** K-04: a strategy is called by its name from M-21; on the site its building part is the icon. */
function strategyName(_ctx: Ctx, id: StrategyId): string {
  return P.strategies[id];
}

function draftBadge(ctx: Ctx, riskId: string): HTMLElement | null {
  if (!ctx.showDraftLabels || planOf(rules(ctx), riskId).status !== 'entwurf') return null;
  return el('span', {
    class: 'draft-badge',
    text: T.situation.draft,
    attrs: { 'data-testid': 'draft' },
  });
}

function ownRating(ctx: Ctx, riskId: string): HTMLElement {
  const rating = findEntry(ctx.register, riskId)?.bewertung;
  return el('p', {
    class: 'phase-massnahmen-rating',
    attrs: { 'data-testid': 'own-rating' },
    text: rating
      ? M.rated(P.levels[rating.wahrscheinlichkeit], P.levels[rating.auswirkung])
      : M.notRated,
  });
}

/** What the AI proposes for one risk: strategy, what it says that costs, and why (P-208). */
function aiProposal(ctx: Ctx, riskId: string, short = false): HTMLElement {
  const plan = planOf(rules(ctx), riskId);
  const ai = plan.aiVorschlag;
  return el(
    'div',
    { class: 'phase-massnahmen-ai', attrs: { 'data-testid': 'ai-proposal', 'data-risk': riskId } },
    [
      el('p', {}, [
        el('strong', {
          text: M.proposal.strategy(strategyName(ctx, ai.strategie)),
          attrs: { 'data-testid': 'ai-strategy', 'data-strategy': ai.strategie },
        }),
      ]),
      el('p', { text: plan.massnahmen[ai.strategie].text }),
      el('p', {
        class: 'small',
        attrs: { 'data-testid': 'ai-estimate' },
        text: M.proposal.estimate(costText(aiEstimate(rules(ctx), riskId))),
      }),
      short ? null : el('p', { class: 'small muted', text: ai.begruendung }),
    ],
  );
}

/** K-01: no strategy has been chosen yet, so the first move is still to come. */
const isFresh = (state: MassnahmenState): boolean => Object.keys(state.choices).length === 0;

/** K-02: the rules of planning in full. */
const helpTexts = (ctx: Ctx): string[] =>
  ctx.picture
    ? [M.site.proposalLead, M.site.parts, M.proposal.adoptHint, M.site.overviewLead]
    : [M.gameLead, M.proposal.lead, M.proposal.adoptHint, M.overview.lead];

function keyed(node: HTMLButtonElement, key: number): HTMLButtonElement {
  node.dataset.key = String(key);
  return node;
}

function proposalScreen(state: MassnahmenState, ctx: Ctx, send: Send): HTMLElement {
  return screen('vorschlag', [
    gameName('massnahmen'),
    heading(M.proposal.heading),
    guide(M.guide.proposal, M.guide.goal),
    el(
      'ol',
      { class: 'phase-massnahmen-list', attrs: { 'data-testid': 'ai-plan' } },
      state.top.map((riskId) =>
        el('li', { class: 'card' }, [
          el('h2', { text: riskTitle(ctx, riskId) }),
          draftBadge(ctx, riskId),
          aiProposal(ctx, riskId, ctx.picture),
        ]),
      ),
    ),
    el('div', { class: 'actions' }, [
      // K-14: the two ways on answer to 1 and 2, like every choice in the games.
      keyed(
        button(M.proposal.adopt, () => send({ type: 'adoptAi' }), { testId: 'adopt-ai' }),
        1,
      ),
      guideTarget(
        keyed(
          button(M.proposal.own, () => send({ type: 'ownPlan' }), {
            primary: true,
            testId: 'own-plan',
          }),
          2,
        ),
        true,
      ),
    ]),
    help(helpTexts(ctx)),
  ]);
}

function strategyButton(
  state: MassnahmenState,
  ctx: Ctx,
  riskId: string,
  id: StrategyId,
  key: number,
  send: Send,
): HTMLElement {
  const plan = planOf(rules(ctx), riskId);
  const chosen = state.choices[riskId]?.strategie === id;
  const cost = strategyCost(rules(ctx), riskId, id);
  const node = el(
    'button',
    {
      class: `btn option strategy${chosen ? ' phase-massnahmen-chosen' : ''}`,
      attrs: {
        type: 'button',
        'data-testid': `strategy-${id}`,
        'data-strategy': id,
        'data-key': String(key),
        'aria-pressed': chosen ? 'true' : 'false',
      },
    },
    [
      el('span', { class: 'option-key', text: String(key), attrs: { 'aria-hidden': 'true' } }),
      ctx.picture
        ? el('span', {
            class: 'phase-massnahmen-part',
            attrs: { 'data-part': id, 'aria-hidden': 'true' },
          })
        : null,
      el('span', { class: 'strategy-body' }, [
        el('strong', {
          class: 'strategy-name',
          text: chosen ? `${strategyName(ctx, id)} (${M.risk.chosen})` : strategyName(ctx, id),
        }),
        el('span', { class: 'option-text', text: plan.massnahmen[id].text }),
        // M-21: cost and effect are on the table before the choice.
        el('span', {
          class: 'strategy-cost',
          attrs: { 'data-testid': 'strategy-cost' },
          text: M.costs(costText(cost)),
        }),
        el('span', { class: 'strategy-effect', text: M.effect[id] }),
      ]),
    ],
  );
  node.addEventListener('click', () => send({ type: 'plan', riskId, strategie: id }));
  // K-11: the gauges show what the measure will cost once the plan is paid.
  return withPreview(node, { budget: -cost.budget, zeit: -cost.zeit });
}

function wording(ctx: Ctx, riskId: string): HTMLElement {
  const risk = findRisk(ctx.project, riskId);
  if (risk.art === 'schein') return el('p', { text: risk.beschreibung });
  const line = (label: string, text: string) =>
    el('p', {}, [el('strong', { text: `${label}: ` }), el('span', { text })]);
  return el('div', { class: 'phase-massnahmen-wording' }, [
    line(M.wording.ursache, risk.ursache),
    line(M.wording.ereignis, risk.ereignis),
    line(M.wording.folge, risk.folge),
  ]);
}

/** P-215: what is left of budget and time once the plan so far is paid, as two bars. */
function reserveBars(state: MassnahmenState, ctx: Ctx): HTMLElement {
  const cost = planCost(state, rules(ctx));
  const bar = (key: 'budget' | 'zeit') => {
    const left = Math.max(BALANCE.gauge.min, state.available[key] - cost[key]);
    const fill = el('span', { class: 'phase-massnahmen-reserve-fill' });
    // Set as a property: the content security policy allows no style attribute.
    fill.style.width = `${(left / BALANCE.gauge.max) * 100}%`;
    return el('div', { class: 'phase-massnahmen-reserve-row' }, [
      el('span', { text: T.gauges[key] }),
      el('span', { class: 'phase-massnahmen-reserve-track', attrs: { 'aria-hidden': 'true' } }, [
        fill,
      ]),
      el('strong', {
        text: String(left),
        attrs: { 'data-testid': `reserve-${key}`, 'data-value': String(left) },
      }),
    ]);
  };
  return el('div', { class: 'phase-massnahmen-reserve', attrs: { 'data-testid': 'reserve' } }, [
    el('p', { class: 'small', text: M.site.reserve }),
    bar('budget'),
    bar('zeit'),
  ]);
}

/** P-215: beside the picture the risk is one sentence, four parts and the reserve. */
function plotCard(state: MassnahmenState, ctx: Ctx, send: Send): HTMLElement {
  const riskId = state.top[state.cursor] ?? '';
  const risk = findRisk(ctx.project, riskId);
  return screen('risiko', [
    el('p', {
      class: 'eyebrow',
      text: M.risk.progress(state.cursor + 1, state.top.length),
      attrs: { 'data-testid': 'risk-progress' },
    }),
    heading(risk.titel),
    draftBadge(ctx, riskId),
    el('p', { text: risk.art === 'schein' ? risk.beschreibung : risk.ereignis }),
    isFresh(state) ? guide(M.guide.risk, M.guide.goal) : null,
    reserveBars(state, ctx),
    el('h2', { text: M.risk.question, attrs: { 'data-options-heading': 'true' } }),
    guideTarget(
      el(
        'div',
        { class: 'options', attrs: { 'data-testid': 'strategies' } },
        STRATEGY_IDS.map((id, i) => strategyButton(state, ctx, riskId, id, i + 1, send)),
      ),
      isFresh(state),
    ),
    el('details', { class: 'phase-massnahmen-fold', attrs: { 'data-testid': 'massnahmen-fold' } }, [
      el('summary', { text: M.site.more }),
      el('div', { attrs: { 'data-testid': 'risk', 'data-risk': riskId } }, [
        wording(ctx, riskId),
        ownRating(ctx, riskId),
      ]),
      aiProposal(ctx, riskId),
    ]),
    help(helpTexts(ctx)),
  ]);
}

function riskScreen(state: MassnahmenState, ctx: Ctx, send: Send): HTMLElement {
  if (ctx.picture) return plotCard(state, ctx, send);
  const riskId = state.top[state.cursor] ?? '';
  return screen('risiko', [
    el('p', {
      class: 'eyebrow',
      text: M.risk.progress(state.cursor + 1, state.top.length),
      attrs: { 'data-testid': 'risk-progress' },
    }),
    heading(riskTitle(ctx, riskId)),
    draftBadge(ctx, riskId),
    el('div', { attrs: { 'data-testid': 'risk', 'data-risk': riskId } }, [
      wording(ctx, riskId),
      ownRating(ctx, riskId),
    ]),
    el('h2', { text: M.risk.aiHeading }),
    aiProposal(ctx, riskId),
    isFresh(state) ? guide(M.guide.risk, M.guide.goal) : null,
    el('h2', { text: M.risk.question, attrs: { 'data-options-heading': 'true' } }),
    guideTarget(
      el(
        'div',
        { class: 'options', attrs: { 'data-testid': 'strategies' } },
        // M-21: always the same four, in the same order.
        STRATEGY_IDS.map((id, i) => strategyButton(state, ctx, riskId, id, i + 1, send)),
      ),
      isFresh(state),
    ),
    el('p', {
      class: 'small muted',
      attrs: { 'data-testid': 'planned' },
      text: `${M.risk.planned(costText(planCost(state, rules(ctx))))}. ${M.risk.available(
        state.available.budget,
        state.available.zeit,
      )}.`,
    }),
    help(helpTexts(ctx)),
  ]);
}

function overviewScreen(state: MassnahmenState, ctx: Ctx, send: Send): HTMLElement {
  const cost = planCost(state, rules(ctx));
  const problem = launchProblem(state, rules(ctx));
  return screen('uebersicht', [
    gameName('massnahmen'),
    heading(M.overview.heading),
    el('p', {
      text:
        state.top.length === 0
          ? M.overview.empty
          : ctx.picture
            ? M.site.overviewLead
            : M.overview.lead,
    }),
    state.top.length > 0
      ? el(
          'ol',
          { class: 'phase-massnahmen-list', attrs: { 'data-testid': 'plan' } },
          state.top.map((riskId) => {
            const choice = state.choices[riskId];
            if (!choice) return null;
            const change = button(M.overview.change, () => send({ type: 'revise', riskId }), {
              testId: `revise-${riskId}`,
            });
            change.setAttribute('aria-label', M.overview.changeLabel(riskTitle(ctx, riskId)));
            return el(
              'li',
              {
                class: 'card',
                attrs: {
                  'data-risk': riskId,
                  'data-strategy': choice.strategie,
                  'data-from-ai': String(choice.vonAi),
                },
              },
              [
                el('h2', { text: riskTitle(ctx, riskId) }),
                el('p', {}, [
                  el('strong', { text: `${strategyName(ctx, choice.strategie)}: ` }),
                  el('span', {
                    text: planOf(rules(ctx), riskId).massnahmen[choice.strategie].text,
                  }),
                ]),
                el('p', {
                  class: 'small',
                  text: M.costs(costText(strategyCost(rules(ctx), riskId, choice.strategie))),
                }),
                choice.vonAi
                  ? el('p', {
                      class: 'small phase-massnahmen-flag',
                      text: M.overview.fromAi,
                      attrs: { 'data-testid': 'from-ai' },
                    })
                  : null,
                change,
              ],
            );
          }),
        )
      : null,
    el('p', {
      attrs: {
        'data-testid': 'plan-total',
        'data-budget': String(cost.budget),
        'data-zeit': String(cost.zeit),
      },
      text: M.overview.total(costText(cost)),
    }),
    el('p', {
      attrs: { 'data-testid': 'plan-reserve' },
      text: M.overview.reserve(
        state.available.budget - cost.budget,
        state.available.zeit - cost.zeit,
      ),
    }),
    problem
      ? el('p', {
          class: 'notice',
          attrs: { 'data-testid': 'plan-problem', role: 'alert' },
          text: M.overview.tooDear(T.gauges[problem]),
        })
      : null,
    el('div', { class: 'actions' }, [
      withPreview(
        button(M.overview.launch, () => send({ type: 'launch' }), {
          primary: true,
          testId: 'launch',
          disabled: problem !== null,
        }),
        { budget: -cost.budget, zeit: -cost.zeit },
      ),
    ]),
    help(helpTexts(ctx)),
  ]);
}

function sectionText(ctx: Ctx, result: SectionResult): string {
  if (result.riskId === null) return M.lapse.quiet;
  const title = riskTitle(ctx, result.riskId);
  if (result.strategie === 'vermeiden') return M.lapse.avoided(title);
  const damage = damageText(result.delta);
  const full = damageText(result.full);
  const strategy = result.strategie ? P.strategies[result.strategie] : '';
  let outcome: string;
  if (!result.inRegister) outcome = M.lapse.notInRegister(damage);
  else if (result.strategie === null) outcome = M.lapse.noMeasure(damage);
  else if (result.strategie === 'akzeptieren') outcome = M.lapse.accepted(damage);
  else if (damage === '') outcome = M.lapse.absorbed(strategy, full);
  else if (damage === full) outcome = M.lapse.noRelief(strategy, damage);
  else outcome = M.lapse.softened(strategy, damage, full);
  return `${M.lapse.occurs(title)} ${outcome}`;
}

function timeline(ctx: Ctx, log: readonly SectionResult[], fresh: boolean): HTMLElement {
  return el(
    'ol',
    { class: 'phase-massnahmen-timeline', attrs: { 'data-testid': 'timeline' } },
    log.map((result, index) =>
      el(
        'li',
        {
          class:
            `phase-massnahmen-section${result.riskId ? ' phase-massnahmen-struck' : ''}` +
            (fresh && index === log.length - 1 ? ' phase-massnahmen-fresh' : ''),
          attrs: {
            'data-section': String(result.section),
            'data-risk': result.riskId ?? '',
            'data-strategy': result.strategie ?? '',
          },
        },
        [
          el('strong', { text: `${M.lapse.section(result.section)}: ` }),
          el('span', { text: sectionText(ctx, result) }),
        ],
      ),
    ),
  );
}

/** P-215: beside the picture a wave is one sentence; the waves before it are folded away. */
function stormCard(state: MassnahmenState, ctx: Ctx, send: Send): HTMLElement {
  const last = state.log[state.log.length - 1];
  return screen('zeitraffer', [
    gameName('massnahmen'),
    heading(last ? M.lapse.heading(state.section, SECTIONS) : M.lapse.ready),
    el('p', {
      attrs: {
        'aria-live': 'polite',
        'data-testid': 'wave',
        'data-section': String(state.section),
        'data-risk': last?.riskId ?? '',
      },
      text: last
        ? sectionText(ctx, last)
        : M.site.readyLead(costText(state.paid ?? { budget: 0, zeit: 0 }), SECTIONS),
    }),
    last
      ? el('details', { class: 'phase-massnahmen-fold' }, [
          el('summary', { text: M.site.earlier }),
          timeline(ctx, state.log, false),
        ])
      : null,
    el('div', { class: 'actions' }, [
      button(M.lapse.next, () => send({ type: 'advance' }), { primary: true, testId: 'next' }),
    ]),
  ]);
}

function lapseScreen(state: MassnahmenState, ctx: Ctx, send: Send): HTMLElement {
  if (ctx.picture) return stormCard(state, ctx, send);
  const started = state.section > 0;
  return screen('zeitraffer', [
    gameName('massnahmen'),
    heading(started ? M.lapse.heading(state.section, SECTIONS) : M.lapse.ready),
    started
      ? null
      : el('p', {
          text: M.lapse.readyLead(costText(state.paid ?? { budget: 0, zeit: 0 }), SECTIONS),
        }),
    // Announced to screen readers as it grows; the newest section is the last line.
    el('div', { attrs: { 'aria-live': 'polite' } }, [timeline(ctx, state.log, true)]),
    el('div', { class: 'actions' }, [
      button(M.lapse.next, () => send({ type: 'advance' }), { primary: true, testId: 'next' }),
    ]),
  ]);
}

function verdictClass(review: MeasureReview): string {
  if (['gut', 'pech', 'schein-gut'].includes(review.verdict)) return 'rating-gut';
  return review.verdict === 'vorsorge' || review.verdict === 'schein-teuer'
    ? 'rating-riskant'
    : 'rating-vertretbar';
}

function reviewItem(ctx: Ctx, review: MeasureReview): HTMLElement {
  const risk = findRisk(ctx.project, review.riskId);
  const plan = planOf(rules(ctx), review.riskId);
  return el(
    'li',
    {
      class: 'card',
      attrs: {
        'data-risk': review.riskId,
        'data-verdict': review.verdict,
        'data-points': String(review.points),
      },
    },
    [
      el('h3', { text: risk.titel }),
      el('p', {}, [
        el('span', {
          class: `rating ${verdictClass(review)}`,
          text: M.review.verdict[review.verdict],
          attrs: { 'data-testid': 'verdict' },
        }),
      ]),
      el('p', { text: M.review.chosen(P.strategies[review.strategie]) }),
      review.empfohlen && review.empfohlen !== review.strategie
        ? el('p', {
            attrs: { 'data-testid': 'recommended' },
            text: M.review.recommended(P.strategies[review.empfohlen]),
          })
        : null,
      risk.art === 'schein'
        ? el('p', {}, [
            el('strong', { text: `${M.review.apparent} ` }),
            el('span', { text: risk.erklaerung }),
          ])
        : null,
      el('p', { text: plan.erklaerung }),
      review.vonAi
        ? el('p', {
            class: 'notice',
            attrs: { 'data-testid': 'unchecked' },
            text: M.review.unchecked,
          })
        : null,
      review.aiCostOff
        ? el('p', {
            class: 'small',
            attrs: { 'data-testid': 'ai-cost-off' },
            text: M.review.aiCost(
              costText(review.aiCostOff.estimated),
              costText(review.aiCostOff.actual),
            ),
          })
        : null,
    ],
  );
}

function reviewScreen(state: MassnahmenState, ctx: Ctx, send: Send): HTMLElement {
  const reviews = reviewPlan(state, rules(ctx));
  const { points, max } = planScore(state, rules(ctx));
  return screen('bilanz', [
    gameName('massnahmen'),
    heading(M.review.heading),
    el('p', { text: M.review.lead }),
    el('h2', { text: M.review.timeline }),
    timeline(ctx, state.log, false),
    el('h2', { text: M.review.measures }),
    reviews.length > 0
      ? el(
          'ol',
          { class: 'phase-massnahmen-list', attrs: { 'data-testid': 'review' } },
          reviews.map((review) => reviewItem(ctx, review)),
        )
      : el('p', { text: M.review.none }),
    el('p', {
      attrs: {
        'data-testid': 'plan-points',
        'data-points': String(points),
        'data-max': String(max),
      },
      text: M.review.points(points, max),
    }),
    el('div', { class: 'actions' }, [
      button(T.next, () => send({ type: 'close' }), { primary: true, testId: 'next' }),
    ]),
  ]);
}

export const massnahmenView = definePhaseView<MassnahmenState, MassnahmenSpiel>({
  id: 'massnahmen',
  render(state, ctx, send) {
    switch (state.stage) {
      case 'vorschlag':
        return proposalScreen(state, ctx, send);
      case 'risiko':
        return riskScreen(state, ctx, send);
      case 'uebersicht':
        return overviewScreen(state, ctx, send);
      case 'zeitraffer':
        return lapseScreen(state, ctx, send);
      default:
        return reviewScreen(state, ctx, send);
    }
  },
  // P-215: in the overview a plot in the picture reopens the choice for its risk.
  pick(spotId, state, _ctx, send) {
    const riskId = spotId.startsWith('plot:') ? spotId.slice('plot:'.length) : '';
    if (state.stage === 'uebersicht' && state.top.includes(riskId)) {
      send({ type: 'revise', riskId });
    }
  },
  spotName(spotId, _state, ctx) {
    const risk = ctx.project.risiken.find((r) => `plot:${r.id}` === spotId);
    return risk ? M.overview.changeLabel(risk.titel) : '';
  },
});
