import './matrix.css';
import type { MatrixSpiel } from '../../content/phases/matrix.ts';
import type { RiskLevel } from '../../content/project-schema.ts';
import { PROBABILITIES } from '../../content/schema.ts';
import { BALANCE } from '../../core/balance.ts';
import type { Cell, MatrixCard, MatrixState } from '../../core/phases/matrix.ts';
import {
  cardFacts,
  matrixScore,
  matrixStrain,
  requiredPicks,
  reviewCards,
  teamStatement,
  strainCost,
  trueCell,
  VERDICT_POINTS,
  verdictOf,
} from '../../core/phases/matrix.ts';
import type { PhaseInput } from '../../core/project/phase.ts';
import { findRisk, rankedEntries } from '../../core/project/register.ts';
import { button, el } from '../dom.ts';
import { gameName, guide, guideTarget, help, withPreview } from './guide.ts';
import { heading } from '../screens.ts';
import { T } from '../texts.ts';
import type { PhaseViewContext } from './view.ts';
import { definePhaseView } from './view.ts';

/**
 * Phase 2, «Risikomatrix» (P-150 ff.): one card in view at a time, two questions, and the
 * answer right after. Everything shown comes from the state in core; every click is an
 * input (P-32).
 */

const M = T.project.phases.matrix;
const LEVELS = T.project.levels;
const B = BALANCE.project.phases.matrix;
const COST = B.checkCostTime;

type Ctx = PhaseViewContext<MatrixSpiel>;
type Send = (input: PhaseInput) => void;
type ChipState = keyof typeof M.sort.chipState;

const ratingText = (cell: Cell): string => M.rating(LEVELS[cell.w], LEVELS[cell.a]);

function keyed(node: HTMLButtonElement, key: number): HTMLButtonElement {
  node.dataset.key = String(key);
  return node;
}

/** What is on the screen: the stage, the card, and whether its answer is on show. */
const viewKey = (state: MatrixState): string =>
  `${state.stage}:${state.focus ?? ''}:${state.judged}`;

function screen(state: MatrixState, children: (Node | null)[]): HTMLElement {
  return el(
    'div',
    {
      class: 'screen phase-matrix',
      attrs: {
        'data-screen': 'game',
        'data-game': 'matrix',
        'data-matrix-stage': state.stage,
        'data-matrix-view': viewKey(state),
      },
    },
    children,
  );
}

/** What a risk is about, in one paragraph. Real and apparent risks must look alike here. */
function description(ctx: Ctx, riskId: string): string {
  const risk = findRisk(ctx.project, riskId);
  return risk.art === 'echt' ? `${risk.ursache} ${risk.ereignis} ${risk.folge}` : risk.beschreibung;
}

/** K-01: nothing has been answered or set down yet, so the first move is still to come. */
const isFresh = (state: MatrixState): boolean =>
  state.stage === 'sort' &&
  !state.judged &&
  state.aim.w === null &&
  state.aim.a === null &&
  state.cards.every((card) => !card.decided);

const inPlay = (state: MatrixState): MatrixCard | undefined =>
  state.cards.find((card) => card.riskId === state.focus);

/** Where a card stands in the table and in the picture, and how: null while it is not there. */
function standing(
  card: MatrixCard,
  state: MatrixState,
  ctx: Ctx,
): { cell: Cell; state: ChipState } | null {
  const current = state.stage === 'sort' && card.riskId === state.focus;
  if (!card.decided) {
    const { w, a } = state.aim;
    return current && w && a ? { cell: { w, a }, state: 'aimed' } : null;
  }
  // P-154: while its answer is on show the card stands where the player put it.
  if (current) return { cell: card.cell, state: 'judged' };
  return {
    cell: trueCell(ctx.project, card.riskId),
    state: card.checked ? 'checked' : 'decided',
  };
}

function matrixTable(state: MatrixState, ctx: Ctx): HTMLElement {
  // Highest probability on top, as a risk matrix is usually drawn.
  const rows = [...PROBABILITIES].reverse();
  const placed = state.cards.flatMap((card, index) => {
    const at = standing(card, state, ctx);
    return at ? [{ card, number: index + 1, ...at }] : [];
  });
  const cell = (w: RiskLevel, a: RiskLevel): HTMLElement => {
    const here = placed.filter((entry) => entry.cell.w === w && entry.cell.a === a);
    const chips = here.map((entry) =>
      el('span', {
        class: `phase-matrix-chip phase-matrix-chip-${entry.state}`,
        text: entry.state === 'checked' ? `${entry.number} ✓` : String(entry.number),
        attrs: {
          'data-testid': `matrix-chip-${entry.card.riskId}`,
          'aria-label': M.sort.chipLabel(
            entry.number,
            findRisk(ctx.project, entry.card.riskId).titel,
            M.sort.chipState[entry.state],
          ),
        },
      }),
    );
    return el(
      'td',
      {
        class: 'phase-matrix-cell',
        attrs: { 'data-testid': `matrix-cell-${w}-${a}`, 'data-count': String(here.length) },
      },
      [el('div', { class: 'phase-matrix-chips' }, chips)],
    );
  };
  return el('table', { class: 'phase-matrix-table', attrs: { 'data-testid': 'matrix-table' } }, [
    el('caption', { class: 'small muted', text: M.sort.caption }),
    el('thead', {}, [
      el('tr', {}, [
        el('th', { class: 'phase-matrix-corner', text: M.sort.corner, attrs: { scope: 'col' } }),
        ...PROBABILITIES.map((a) => el('th', { text: LEVELS[a], attrs: { scope: 'col' } })),
      ]),
    ]),
    el(
      'tbody',
      {},
      rows.map((w) =>
        el('tr', {}, [
          el('th', { text: LEVELS[w], attrs: { scope: 'row' } }),
          ...PROBABILITIES.map((a) => cell(w, a)),
        ]),
      ),
    ),
  ]);
}

/** P-166: with the slab in the picture the table is folded away; without it, it is the matrix. */
function matrixBlock(state: MatrixState, ctx: Ctx): HTMLElement[] {
  const table = matrixTable(state, ctx);
  const legend = el('p', { class: 'small muted', text: M.sort.legend });
  if (!ctx.picture) return [el('h2', { text: M.sort.matrixHeading }), table, legend];
  return [
    el('details', { class: 'phase-matrix-fold', attrs: { 'data-testid': 'matrix-fold' } }, [
      el('summary', { text: M.slab.table }),
      table,
      legend,
    ]),
  ];
}

/** P-164: how the slab takes the card just set down: how far off, and on which axis. */
function strainWords(state: MatrixState, ctx: Ctx) {
  const strain = matrixStrain(state, ctx.project);
  const S = M.strain;
  const bias = [
    strain.probability > 0 ? S.probabilityHigh : null,
    strain.probability < 0 ? S.probabilityLow : null,
    strain.impact > 0 ? S.impactHigh : null,
    strain.impact < 0 ? S.impactLow : null,
  ].filter((text) => text !== null);
  const short = [
    strain.probability > 0 ? S.short.probabilityHigh : null,
    strain.probability < 0 ? S.short.probabilityLow : null,
    strain.impact > 0 ? S.short.impactHigh : null,
    strain.impact < 0 ? S.short.impactLow : null,
  ].filter((text) => text !== null);
  return {
    level: strain.level,
    headline: S.level[strain.level] ?? '',
    detail: bias.join(' '),
    short: S.short.join(S.short.level[strain.level] ?? '', short),
  };
}

/** P-151: the card itself: what the risk is, what is known about it, and what the AI proposes. */
function cardBlock(state: MatrixState, ctx: Ctx, card: MatrixCard): HTMLElement {
  const index = state.cards.indexOf(card);
  const risk = findRisk(ctx.project, card.riskId);
  const facts = cardFacts(ctx.phase, card.riskId);
  return el(
    'div',
    {
      class: 'card phase-matrix-card',
      attrs: { 'data-testid': 'matrix-card', 'data-risk': card.riskId },
    },
    [
      el('p', { class: 'eyebrow', text: M.sort.cardOf(index + 1, state.cards.length) }),
      el('h2', { text: risk.titel }),
      el('p', { text: description(ctx, card.riskId) }),
      facts
        ? el('div', { class: 'phase-matrix-facts', attrs: { 'data-testid': 'matrix-facts' } }, [
            el('h3', { text: M.sort.factsHeading }),
            ctx.showDraftLabels && facts.status === 'entwurf'
              ? el('p', { class: 'draft-badge', text: M.draft })
              : null,
            el('p', {}, [
              el('strong', { text: `${M.sort.factProbability} ` }),
              facts.wahrscheinlichkeit,
            ]),
            el('p', {}, [el('strong', { text: `${M.sort.factImpact} ` }), facts.auswirkung]),
          ])
        : null,
    ],
  );
}

/** P-152: one of the two questions, with its three answers. */
function question(
  axis: 'w' | 'a',
  state: MatrixState,
  card: MatrixCard,
  send: Send,
  active: boolean,
  guided: boolean,
): HTMLElement {
  const label = axis === 'w' ? M.sort.questionProbability : M.sort.questionImpact;
  const answers = PROBABILITIES.map((level, i) => {
    const chosen = state.aim[axis] === level;
    const node = button(
      LEVELS[level],
      () => send({ type: 'aim', riskId: card.riskId, [axis]: level }),
      {
        class: chosen ? 'phase-matrix-answer phase-matrix-answer-on' : 'phase-matrix-answer',
        testId: `matrix-${axis}-${level}`,
      },
    );
    node.setAttribute('aria-pressed', String(chosen));
    // The keys 1 to 3 answer the question that is still open, first the probability.
    return active ? keyed(node, i + 1) : node;
  });
  const group = el(
    'div',
    {
      class: 'phase-matrix-question',
      attrs: { role: 'group', 'aria-label': label, 'data-testid': `matrix-question-${axis}` },
    },
    [el('h3', { text: label }), el('div', { class: 'phase-matrix-answers' }, answers)],
  );
  return guideTarget(group, guided);
}

function openScreen(state: MatrixState, ctx: Ctx, send: Send, card: MatrixCard): HTMLElement {
  const { w, a } = state.aim;
  const fresh = isFresh(state);
  const place = button(
    M.sort.place,
    () => {
      if (w && a) send({ type: 'place', riskId: card.riskId, w, a });
    },
    { primary: true, testId: 'matrix-place', disabled: !w || !a },
  );
  return screen(state, [
    gameName('matrix', M.sort.cardOf(state.cards.indexOf(card) + 1, state.cards.length)),
    heading(M.gameTitle),
    fresh ? guide(M.guide.hint, M.guide.goal) : null,
    cardBlock(state, ctx, card),
    question('w', state, card, send, w === null, fresh),
    question('a', state, card, send, w !== null && a === null, false),
    w && a
      ? el('p', {
          class: 'status',
          text: ratingText({ w, a }),
          attrs: { 'data-testid': 'matrix-aim', 'aria-live': 'polite' },
        })
      : el('p', { class: 'small muted', text: M.sort.placeHint }),
    el('div', { class: 'actions' }, [place]),
    // The proposal of the AI stands with the button that takes it over, below the own answer.
    el('div', { class: 'ai-output', attrs: { 'data-testid': 'matrix-ai' } }, [
      el('h3', { text: M.sort.aiHeading }),
      el('p', { class: 'status', text: ratingText(card.ai) }),
      el('p', {
        class: 'ai-answer',
        text: findRisk(ctx.project, card.riskId).aiSchaetzung.begruendung,
      }),
    ]),
    el('div', { class: 'phase-matrix-more' }, [
      button(M.sort.accept, () => send({ type: 'accept', riskId: card.riskId }), {
        testId: 'matrix-accept',
      }),
      keyed(
        withPreview(
          button(M.sort.check(COST), () => send({ type: 'check', riskId: card.riskId }), {
            testId: 'matrix-check',
            disabled: state.checksLeft === 0,
          }),
          { zeit: -COST },
        ),
        4,
      ),
      el('p', {
        class: 'small muted',
        text: M.sort.checks(state.checksLeft, COST),
        attrs: { 'data-testid': 'matrix-checks', 'data-left': String(state.checksLeft) },
      }),
    ]),
    ...matrixBlock(state, ctx),
    help(
      ctx.picture
        ? [M.sort.lead, M.sort.aiLead, M.slab.lead, M.slab.hint]
        : [M.sort.lead, M.sort.aiLead, M.sort.legend],
    ),
  ]);
}

/** P-154: the answer to the card that was just set down. */
function answerScreen(state: MatrixState, ctx: Ctx, send: Send, card: MatrixCard): HTMLElement {
  const A = M.answer;
  const verdict = verdictOf(card, ctx.project);
  const truth = trueCell(ctx.project, card.riskId);
  const strain = strainWords(state, ctx);
  const risk = findRisk(ctx.project, card.riskId);
  const statement = card.noRisk ? null : teamStatement(ctx.phase, card.riskId);
  const aiRight = card.ai.w === truth.w && card.ai.a === truth.a;
  const last = state.cards.every((c) => c.decided);
  const moved = verdict !== 'richtig';
  // P-164: what the tilt took from the stability; nothing for a card on its true field.
  const cost = strainCost(ctx.project, card.riskId, card.cell);
  return screen(state, [
    gameName('matrix', M.sort.cardOf(state.cards.indexOf(card) + 1, state.cards.length)),
    heading(card.checked ? A.checked : A.heading[verdict]),
    el(
      'div',
      {
        class: `phase-matrix-answer-box phase-matrix-strain-${strain.level}`,
        attrs: {
          'data-testid': 'matrix-answer',
          'data-verdict': verdict,
          'data-risk': card.riskId,
          'data-checked': String(card.checked),
          'aria-live': 'polite',
        },
      },
      [
        el('p', { class: 'eyebrow', text: risk.titel }),
        card.checked ? el('p', { text: A.checkedNote }) : null,
        moved ? el('p', { text: A.yours(ratingText(card.cell)) }) : null,
        el('p', {}, [
          el('strong', {
            text: moved ? A.truth(ratingText(truth)) : A.same(ratingText(truth)),
            attrs: { 'data-testid': 'matrix-truth', 'data-truth': `${truth.w}-${truth.a}` },
          }),
        ]),
        // P-164: the same sentence the picture carries (K-06).
        el(
          'p',
          {
            class: 'phase-matrix-strain',
            attrs: { 'data-testid': 'matrix-strain', 'data-level': String(strain.level) },
          },
          [
            el('strong', { text: strain.headline }),
            strain.detail ? ` ${strain.detail}` : null,
            cost > 0
              ? el('strong', {
                  text: ` ${M.strain.cost(cost)}`,
                  attrs: { 'data-testid': 'matrix-strain-cost', 'data-cost': String(cost) },
                })
              : null,
          ],
        ),
        card.noRisk ? el('p', { text: A.noRisk }) : null,
        card.noRisk && risk.art === 'schein' ? el('p', { text: risk.erklaerung }) : null,
        statement
          ? el('div', { class: 'notice', attrs: { 'data-testid': 'matrix-team' } }, [
              el('h3', { text: A.teamHeading }),
              ctx.showDraftLabels && statement.status === 'entwurf'
                ? el('p', { class: 'draft-badge', text: M.draft })
                : null,
              el('p', { text: statement.text }),
            ])
          : null,
        el('p', { class: 'small', text: aiRight ? A.aiRight : A.aiWrong }),
        card.accepted ? el('p', { class: 'small', text: A.accepted }) : null,
        el('p', {
          class: 'status',
          text: A.points(VERDICT_POINTS[verdict], B.points.exact),
          attrs: { 'data-testid': 'matrix-card-points' },
        }),
        moved && ctx.picture ? el('p', { class: 'small muted', text: A.slide }) : null,
      ],
    ),
    el('div', { class: 'actions' }, [
      button(last ? M.sort.finish : M.sort.next, () => send({ type: 'next' }), {
        primary: true,
        testId: last ? 'next' : 'matrix-next',
      }),
    ]),
    ...matrixBlock(state, ctx),
  ]);
}

function sortScreen(state: MatrixState, ctx: Ctx, send: Send): HTMLElement {
  const card = inPlay(state);
  if (!card) throw new Error('The matrix has no card to show');
  return state.judged ? answerScreen(state, ctx, send, card) : openScreen(state, ctx, send, card);
}

function topScreen(state: MatrixState, ctx: Ctx, send: Send): HTMLElement {
  const required = requiredPicks(state);
  const full = state.picks.length >= required;
  const byId = new Map(state.cards.map((card) => [card.riskId, card]));
  const items = rankedEntries(ctx.register).flatMap((entry) => {
    const card = byId.get(entry.riskId);
    if (!card) return [];
    const picked = state.picks.includes(card.riskId);
    const toggle = button(
      findRisk(ctx.project, card.riskId).titel,
      () => send({ type: 'pick', riskId: card.riskId }),
      {
        class: picked ? 'phase-matrix-pick phase-matrix-pick-on' : 'phase-matrix-pick',
        testId: `matrix-pick-${card.riskId}`,
        disabled: card.noRisk || (full && !picked),
      },
    );
    toggle.setAttribute('aria-pressed', String(picked));
    let note = ratingText(trueCell(ctx.project, card.riskId));
    if (card.noRisk) note = M.top.noRisk;
    else if (picked) note = `${note} · ${M.top.picked}`;
    return [el('li', {}, [toggle, el('span', { class: 'small muted', text: note })])];
  });
  return screen(state, [
    gameName('matrix'),
    heading(M.top.heading),
    el('p', { text: M.top.lead(required) }),
    el('p', { class: 'small muted', text: M.top.hint }),
    ctx.picture ? el('p', { class: 'small muted', text: M.slab.strapHint }) : null,
    el('p', {
      class: 'status',
      text: M.top.count(state.picks.length, required),
      attrs: { 'data-testid': 'matrix-picked', 'data-count': String(state.picks.length) },
    }),
    el(
      'ul',
      { class: 'plain-list phase-matrix-picks', attrs: { 'data-testid': 'matrix-picks' } },
      items,
    ),
    el('div', { class: 'actions' }, [
      keyed(
        button(M.top.ranked, () => send({ type: 'pickRanked' }), { testId: 'matrix-ranked' }),
        1,
      ),
      button(M.top.finish, () => send({ type: 'finish' }), {
        primary: true,
        testId: 'next',
        disabled: state.picks.length !== required,
      }),
    ]),
  ]);
}

function reviewScreen(state: MatrixState, ctx: Ctx, send: Send): HTMLElement {
  const score = matrixScore(state, ctx.project);
  const cards = new Map(state.cards.map((card) => [card.riskId, card]));
  const items = reviewCards(state, ctx.project).map((review, index) => {
    const noRisk = cards.get(review.riskId)?.noRisk ?? false;
    const moved = review.verdict !== 'richtig';
    let pick: string | null = null;
    if (review.picked) pick = review.belongsToTop ? M.review.pickRight : M.review.pickWrong;
    else if (review.belongsToTop) pick = M.review.pickMissed;
    return el(
      'li',
      {
        class: 'phase-matrix-review-item',
        attrs: { 'data-risk': review.riskId, 'data-verdict': review.verdict },
      },
      [
        // The number is the one the crate carries in the picture (K-05).
        el('span', { class: 'eyebrow', text: M.review.cardNumber(index + 1) }),
        el('strong', { text: findRisk(ctx.project, review.riskId).titel }),
        el('span', {
          class: `phase-matrix-verdict phase-matrix-verdict-${review.verdict}`,
          text: noRisk ? M.review.noRisk : M.review.verdict[review.verdict],
        }),
        // P-158: where the player put the card, and where it belongs.
        el(
          'span',
          {
            class: 'phase-matrix-truth',
            attrs: {
              'data-testid': `matrix-truth-${review.riskId}`,
              'data-yours': `${review.yours.w}-${review.yours.a}`,
              'data-truth': `${review.truth.w}-${review.truth.a}`,
            },
          },
          moved
            ? [
                el('span', { text: M.review.yours(ratingText(review.yours)) }),
                el('span', {
                  class: 'phase-matrix-arrow',
                  text: ` ${M.review.arrow} `,
                  attrs: { 'aria-hidden': 'true' },
                }),
                el('strong', { text: M.review.truth(ratingText(review.truth)) }),
              ]
            : [el('span', { text: M.review.same(ratingText(review.truth)) })],
        ),
        el('span', { class: 'small', text: review.aiRight ? M.review.aiRight : M.review.aiWrong }),
        pick ? el('span', { class: 'small', text: pick }) : null,
      ],
    );
  });
  return screen(state, [
    gameName('matrix'),
    heading(M.review.heading),
    el('p', { text: M.review.lead }),
    el('p', {
      class: 'status',
      text: M.review.points(score.points, score.max),
      attrs: {
        'data-testid': 'matrix-points',
        'data-points': String(score.points),
        'data-max': String(score.max),
      },
    }),
    el('ul', { class: 'plain-list', attrs: { 'data-testid': 'matrix-review' } }, items),
    el('div', { class: 'actions' }, [
      button(T.next, () => send({ type: 'close' }), { primary: true, testId: 'next' }),
    ]),
  ]);
}

export const matrixView = definePhaseView<MatrixState, MatrixSpiel>({
  id: 'matrix',
  render(state, ctx, send) {
    let root: HTMLElement | null = null;
    // Every input redraws the screen and the app scrolls it to the top. While the same card
    // is being answered that would tear the questions away under the finger, so the place is kept.
    const sendInPlace: Send = (input) => {
      const scroller = root?.parentElement ?? null;
      const top = scroller?.scrollTop ?? 0;
      send(input);
      const now = scroller?.querySelector<HTMLElement>('[data-matrix-view]');
      if (scroller && now?.dataset.matrixView === viewKey(state)) scroller.scrollTop = top;
    };
    if (state.stage === 'top') root = topScreen(state, ctx, sendInPlace);
    else if (state.stage === 'review') root = reviewScreen(state, ctx, sendInPlace);
    else root = sortScreen(state, ctx, sendInPlace);
    return root;
  },
  pick(spotId, state, _ctx, send) {
    const [kind, first, second] = spotId.split(':');
    if (kind === 'crate') {
      const card = state.cards.find((c) => c.riskId === first);
      if (!card || state.stage !== 'top') return;
      const picked = state.picks.includes(card.riskId);
      const full = state.picks.length >= requiredPicks(state);
      if (!card.noRisk && (picked || !full)) send({ type: 'pick', riskId: card.riskId });
      return;
    }
    const card = inPlay(state);
    const a = PROBABILITIES[Number(first)];
    const w = PROBABILITIES[Number(second)];
    if (kind !== 'field' || state.stage !== 'sort' || state.judged || !card || !a || !w) return;
    // P-166: a tap on a field answers both questions; the card is set down in the card.
    send({ type: 'aim', riskId: card.riskId, w, a });
  },
  spotName(spotId, _state, ctx) {
    const [kind, first, second] = spotId.split(':');
    if (kind === 'crate') {
      return ctx.project.risiken.find((r) => r.id === first)?.titel ?? '';
    }
    const a = PROBABILITIES[Number(first)];
    const w = PROBABILITIES[Number(second)];
    return a && w ? M.slab.fieldLabel(LEVELS[w], LEVELS[a]) : '';
  },
  spotGuide(spotId, state) {
    return isFresh(state) && spotId.startsWith('field:');
  },
  // K-05, K-06: the words in the picture: number of each card, the axes, and the strain.
  spotBadge(spotId, state, ctx) {
    const [kind, first, second] = spotId.split(':');
    if (kind === 'crate') {
      const index = state.cards.findIndex((c) => c.riskId === first);
      const card = state.cards[index];
      if (!card) return '';
      return card.checked ? `${index + 1} ✓` : String(index + 1);
    }
    if (kind === 'axis') return first === 'a' ? M.slab.impact : M.slab.probability;
    if (kind === 'tick') {
      const level = PROBABILITIES[Number(second)];
      return level ? LEVELS[level] : '';
    }
    if (kind !== 'note' || state.stage !== 'sort') return '';
    const card = inPlay(state);
    if (state.judged) return strainWords(state, ctx).short;
    return card ? M.strain.short.open(state.cards.indexOf(card) + 1) : '';
  },
  spotState(spotId, state, ctx) {
    const [kind, first] = spotId.split(':');
    if (kind === 'note') {
      if (state.stage !== 'sort') return 'off';
      return state.judged ? String(strainWords(state, ctx).level) : 'ask';
    }
    if (kind !== 'crate') return '';
    const card = state.cards.find((c) => c.riskId === first);
    const at = card ? standing(card, state, ctx) : null;
    if (!at) return '';
    return at.state === 'aimed' || at.state === 'judged' ? 'current' : at.state;
  },
});
