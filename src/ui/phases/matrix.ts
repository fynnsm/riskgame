import './matrix.css';
import type { MatrixSpiel } from '../../content/phases/matrix.ts';
import type { RiskLevel } from '../../content/project-schema.ts';
import { PROBABILITIES } from '../../content/schema.ts';
import { BALANCE } from '../../core/balance.ts';
import type { Cell, MatrixCard, MatrixState } from '../../core/phases/matrix.ts';
import {
  matrixScore,
  matrixStrain,
  openCards,
  requiredPicks,
  reviewCards,
  teamStatement,
} from '../../core/phases/matrix.ts';
import type { PhaseInput } from '../../core/project/phase.ts';
import { findRisk, rankedEntries } from '../../core/project/register.ts';
import { button, el } from '../dom.ts';
import { guide, help, withPreview } from './guide.ts';
import { heading } from '../screens.ts';
import { T } from '../texts.ts';
import type { PhaseViewContext } from './view.ts';
import { definePhaseView } from './view.ts';

/**
 * Phase 2, «Sortierpuzzle» (P-150 ff.), as text: the matrix as a table, one card in view at
 * a time. Everything shown comes from the state in core; every click is an input (P-32).
 */

const M = T.project.phases.matrix;
const LEVELS = T.project.levels;
const COST = BALANCE.project.phases.matrix.checkCostTime;

type Ctx = PhaseViewContext<MatrixSpiel>;
type Send = (input: PhaseInput) => void;

const ratingText = (cell: Cell): string => M.rating(LEVELS[cell.w], LEVELS[cell.a]);

function keyed(node: HTMLButtonElement, key: number): HTMLButtonElement {
  node.dataset.key = String(key);
  return node;
}

function screen(stage: string, children: (Node | null)[]): HTMLElement {
  return el(
    'div',
    {
      class: 'screen phase-matrix',
      attrs: { 'data-screen': 'game', 'data-game': 'matrix', 'data-matrix-stage': stage },
    },
    children,
  );
}

function chipState(card: MatrixCard): 'open' | 'decided' | 'checked' {
  if (card.checked) return 'checked';
  return card.decided ? 'decided' : 'open';
}

/** What a risk is about, in one paragraph. Real and apparent risks must look alike here. */
function description(ctx: Ctx, riskId: string): string {
  const risk = findRisk(ctx.project, riskId);
  return risk.art === 'echt' ? `${risk.ursache} ${risk.ereignis} ${risk.folge}` : risk.beschreibung;
}

/** K-01: no card has been decided or checked yet, so the first move is still to come. */
const isFresh = (state: MatrixState): boolean =>
  state.stage === 'sort' && state.cards.every((card) => !card.decided && !card.checked);

function matrixTable(state: MatrixState, ctx: Ctx, focus: MatrixCard, send: Send): HTMLElement {
  const numberOf = (card: MatrixCard) => state.cards.indexOf(card) + 1;
  // Highest probability on top, as a risk matrix is usually drawn.
  const rows = [...PROBABILITIES].reverse();
  const cell = (w: RiskLevel, a: RiskLevel): HTMLElement => {
    const cards = state.cards.filter((card) => card.cell.w === w && card.cell.a === a);
    const here = focus.cell.w === w && focus.cell.a === a;
    const place = button(
      M.sort.placeHere,
      () => send({ type: 'place', riskId: focus.riskId, w, a }),
      {
        class: 'phase-matrix-place',
        testId: `matrix-place-${w}-${a}`,
        disabled: focus.checked,
      },
    );
    place.setAttribute('aria-label', M.sort.placeHereLabel(LEVELS[w], LEVELS[a]));
    const chips = cards.map((card) => {
      const state_ = chipState(card);
      const chip = button(
        card.checked ? `${numberOf(card)} ✓` : String(numberOf(card)),
        () => send({ type: 'show', riskId: card.riskId }),
        {
          class: `phase-matrix-chip phase-matrix-chip-${state_}`,
          testId: `matrix-chip-${card.riskId}`,
        },
      );
      chip.setAttribute(
        'aria-label',
        M.sort.chipLabel(
          numberOf(card),
          findRisk(ctx.project, card.riskId).titel,
          M.sort.chipState[state_],
        ),
      );
      if (card.riskId === focus.riskId) chip.setAttribute('aria-current', 'true');
      return chip;
    });
    return el(
      'td',
      {
        class: here ? 'phase-matrix-cell phase-matrix-cell-current' : 'phase-matrix-cell',
        attrs: { 'data-testid': `matrix-cell-${w}-${a}`, 'data-count': String(cards.length) },
      },
      [el('div', { class: 'phase-matrix-chips' }, chips), place],
    );
  };
  const tableClass = isFresh(state)
    ? 'phase-matrix-table phase-matrix-guided'
    : 'phase-matrix-table';
  return el('table', { class: tableClass, attrs: { 'data-testid': 'matrix-table' } }, [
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

function teamBlock(card: MatrixCard, ctx: Ctx): HTMLElement | null {
  if (!card.checked) return null;
  const statement = card.noRisk ? null : teamStatement(ctx.phase, card.riskId);
  const risk = findRisk(ctx.project, card.riskId);
  return el('div', { class: 'notice', attrs: { 'data-testid': 'matrix-team' } }, [
    el('h3', { text: M.sort.teamHeading }),
    ctx.showDraftLabels && statement?.status === 'entwurf'
      ? el('p', { class: 'draft-badge', text: M.draft })
      : null,
    card.noRisk
      ? el('p', { text: M.sort.teamNoRisk })
      : el('p', { class: 'status', text: ratingText(card.cell) }),
    card.noRisk && risk.art === 'schein' ? el('p', { text: risk.erklaerung }) : null,
    statement ? el('p', { text: statement.text }) : null,
    el('p', { class: 'small muted', text: M.sort.teamFixed }),
  ]);
}

function ownRating(card: MatrixCard): HTMLElement | null {
  if (card.checked) return null;
  const fromAi = card.decided && card.cell.w === card.ai.w && card.cell.a === card.ai.a;
  return el(
    'div',
    { attrs: { 'data-testid': 'matrix-own', 'data-decided': String(card.decided) } },
    [
      el('h3', { text: M.sort.yoursHeading }),
      el('p', { text: card.decided ? ratingText(card.cell) : M.sort.yoursOpen }),
      fromAi ? el('p', { class: 'small muted', text: M.sort.yoursFromAi }) : null,
    ],
  );
}

/** P-164: what the matrix says as a whole: how far off it is, and in which direction. */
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
    detail: strain.level > 0 ? bias.join(' ') : '',
    short: S.short.join(S.short.level[strain.level] ?? '', strain.level > 0 ? short : []),
  };
}

/** P-164: the same in the card, with and without picture. K-06 also writes it into the picture. */
function strainNote(state: MatrixState, ctx: Ctx): HTMLElement {
  const strain = strainWords(state, ctx);
  return el(
    'p',
    {
      class: `phase-matrix-strain phase-matrix-strain-${strain.level}`,
      attrs: {
        'data-testid': 'matrix-strain',
        'data-level': String(strain.level),
        'aria-live': 'polite',
      },
    },
    [el('strong', { text: strain.headline }), strain.detail ? ` ${strain.detail}` : null],
  );
}

function sortScreen(state: MatrixState, ctx: Ctx, send: Send): HTMLElement {
  const focus = state.cards.find((card) => card.riskId === state.focus) ?? state.cards[0];
  if (!focus) throw new Error('The matrix has no card to show');
  const index = state.cards.indexOf(focus);
  const total = state.cards.length;
  const open = openCards(state);
  const show = (card: MatrixCard | undefined) => () => {
    if (card) send({ type: 'show', riskId: card.riskId });
  };
  // The next open card after the one in view, wrapping around; never the one in view itself.
  const nextOpen = [...state.cards.slice(index + 1), ...state.cards.slice(0, index)].find(
    (card) => !card.decided,
  );
  const risk = findRisk(ctx.project, focus.riskId);
  const estimate = risk.aiSchaetzung;

  const primary =
    open.length === 0
      ? button(M.sort.finish, () => send({ type: 'rank' }), { primary: true, testId: 'next' })
      : nextOpen
        ? button(M.sort.nextOpen, show(nextOpen), { primary: true, testId: 'matrix-next-open' })
        : null;

  return screen('sort', [
    el('p', { class: 'eyebrow', text: T.project.game.heading }),
    heading(M.gameTitle),
    isFresh(state) ? guide(ctx.picture ? M.guide.site : M.guide.table, M.guide.goal) : null,
    strainNote(state, ctx),
    el('p', {
      class: 'status',
      text: M.sort.decided(total - open.length, total),
      attrs: { 'data-testid': 'matrix-decided', 'data-open': String(open.length) },
    }),
    el('p', {
      text: M.sort.checks(state.checksLeft, COST),
      attrs: { 'data-testid': 'matrix-checks', 'data-left': String(state.checksLeft) },
    }),
    el(
      'div',
      {
        class: 'card phase-matrix-card',
        attrs: { 'data-testid': 'matrix-card', 'data-risk': focus.riskId },
      },
      [
        el('p', { class: 'eyebrow', text: M.sort.cardOf(index + 1, total) }),
        el('h2', { text: risk.titel }),
        el('p', { text: description(ctx, focus.riskId) }),
        el('div', { class: 'ai-output' }, [
          el('h3', { text: M.sort.aiHeading }),
          el('p', { class: 'status', text: ratingText(focus.ai) }),
          el('p', { class: 'ai-answer', text: estimate.begruendung }),
        ]),
      ],
    ),
    // P-166: with the slab in the picture the table is the way of the keyboard, folded away.
    ...(ctx.picture
      ? [
          el('details', { class: 'phase-matrix-fold', attrs: { 'data-testid': 'matrix-fold' } }, [
            el('summary', { text: M.slab.table }),
            matrixTable(state, ctx, focus, send),
            el('p', { class: 'small muted', text: M.sort.legend }),
          ]),
        ]
      : [
          el('h2', { text: M.sort.matrixHeading }),
          matrixTable(state, ctx, focus, send),
          el('p', { class: 'small muted', text: M.sort.legend }),
        ]),
    ownRating(focus),
    teamBlock(focus, ctx),
    el('div', { class: 'actions' }, [
      keyed(
        button(
          M.sort.accept,
          () => send({ type: 'place', riskId: focus.riskId, w: focus.ai.w, a: focus.ai.a }),
          { testId: 'matrix-accept', disabled: focus.checked },
        ),
        1,
      ),
      keyed(
        withPreview(
          button(M.sort.check(COST), () => send({ type: 'check', riskId: focus.riskId }), {
            testId: 'matrix-check',
            disabled: focus.checked || state.checksLeft === 0,
          }),
          { zeit: -COST },
        ),
        2,
      ),
    ]),
    el('div', { class: 'actions' }, [
      keyed(
        button(M.sort.previous, show(state.cards[index - 1]), {
          testId: 'matrix-previous',
          disabled: index === 0,
        }),
        3,
      ),
      keyed(
        button(M.sort.next, show(state.cards[index + 1]), {
          testId: 'matrix-next-card',
          disabled: index === total - 1,
        }),
        4,
      ),
    ]),
    open.length > 0 ? el('p', { class: 'small muted', text: M.sort.openLeft(open.length) }) : null,
    primary ? el('div', { class: 'actions' }, [primary]) : null,
    help(ctx.picture ? [M.slab.lead, M.slab.hint, M.sort.legend] : [M.sort.lead, M.sort.legend]),
  ]);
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
    let note = ratingText(card.cell);
    if (card.noRisk) note = M.top.noRisk;
    else if (picked) note = `${note} · ${M.top.picked}`;
    return [el('li', {}, [toggle, el('span', { class: 'small muted', text: note })])];
  });
  return screen('top', [
    el('p', { class: 'eyebrow', text: T.project.game.heading }),
    heading(M.top.heading),
    el('p', { text: M.top.lead(required) }),
    ctx.picture ? el('p', { class: 'small muted', text: M.slab.strapHint }) : null,
    strainNote(state, ctx),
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
  return screen('review', [
    el('p', { class: 'eyebrow', text: T.project.game.heading }),
    heading(M.review.heading),
    el('p', { text: ctx.picture ? M.review.leadPicture : M.review.lead }),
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
    // Every input redraws the screen and the app scrolls it to the top. Within one stage
    // that would tear the matrix away under the finger, so the place is kept.
    const sendInPlace: Send = (input) => {
      const scroller = root?.parentElement ?? null;
      const top = scroller?.scrollTop ?? 0;
      send(input);
      const now = scroller?.querySelector<HTMLElement>('[data-matrix-stage]');
      if (scroller && now?.dataset.matrixStage === state.stage) scroller.scrollTop = top;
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
      if (!card) return;
      if (state.stage === 'sort') send({ type: 'show', riskId: card.riskId });
      if (state.stage === 'top') {
        const picked = state.picks.includes(card.riskId);
        const full = state.picks.length >= requiredPicks(state);
        if (!card.noRisk && (picked || !full)) send({ type: 'pick', riskId: card.riskId });
      }
      return;
    }
    const focus = state.cards.find((c) => c.riskId === state.focus);
    const a = PROBABILITIES[Number(first)];
    const w = PROBABILITIES[Number(second)];
    if (kind !== 'field' || state.stage !== 'sort' || !focus || focus.checked || !a || !w) return;
    send({ type: 'place', riskId: focus.riskId, w, a });
  },
  spotName(spotId, _state, ctx) {
    const [kind, first, second] = spotId.split(':');
    if (kind === 'crate') {
      return ctx.project.risiken.find((r) => r.id === first)?.titel ?? '';
    }
    const a = PROBABILITIES[Number(first)];
    const w = PROBABILITIES[Number(second)];
    return a && w ? M.sort.placeHereLabel(LEVELS[w], LEVELS[a]) : '';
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
    if (kind === 'note') return strainWords(state, ctx).short;
    return '';
  },
  spotState(spotId, state, ctx) {
    const [kind, first] = spotId.split(':');
    if (kind === 'note') return String(strainWords(state, ctx).level);
    if (kind !== 'crate') return '';
    const card = state.cards.find((c) => c.riskId === first);
    if (!card) return '';
    if (state.stage === 'sort' && card.riskId === state.focus) return 'current';
    return chipState(card);
  },
});
