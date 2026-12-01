import './erkundung.css';
import type { ErkundungSpiel } from '../../content/phases/erkundung.ts';
import { BALANCE } from '../../core/balance.ts';
import type { ClueState, ErkundungState, ReviewItem } from '../../core/phases/erkundung.ts';
import {
  canBrainstorm,
  canBuyStep,
  canExamine,
  clueVerdict,
  erkundungCounts,
  erkundungReview,
  isLocked,
  nextPlace,
  reviewOf,
  wordingOf,
} from '../../core/phases/erkundung.ts';
import type { PhaseInput } from '../../core/project/phase.ts';
import { button, el } from '../dom.ts';
import { gameName, guide, guideTarget, help, withPreview } from './guide.ts';
import { heading } from '../screens.ts';
import { T } from '../texts.ts';
import type { PhaseViewContext } from './view.ts';
import { definePhaseView } from './view.ts';

const X = T.project.phases.erkundung;
const B = BALANCE.project.phases.erkundung;

type Ctx = PhaseViewContext<ErkundungSpiel>;
type Send = (input: PhaseInput) => void;
type Child = Node | string | null | false;

function frame(view: string, children: readonly Child[]): HTMLElement {
  return el(
    'div',
    {
      class: 'screen',
      attrs: { 'data-screen': 'game', 'data-game': 'erkundung', 'data-view': view },
    },
    [gameName('erkundung'), ...children],
  );
}

const placeName = (ctx: Ctx, ort: string): string =>
  ctx.project.orte.find((o) => o.id === ort)?.name ?? ort;

const clueContent = (ctx: Ctx, clue: ClueState) =>
  ctx.phase.spiel.hinweise.find((h) => h.id === clue.clueId);

const isSuggested = (state: ErkundungState, clue: ClueState): boolean =>
  state.brainstormed && state.suggestions.includes(clue.riskId);

/** What the player has done with a clue so far, in words. Never says what is true. */
function stateText(clue: ClueState): string {
  if (clue.fixed) return X.state.fixed;
  if (clue.decision === 'aufgenommen') return clue.unchecked ? X.state.adopted : X.state.entered;
  if (clue.decision === 'verworfen') return clue.seen ? X.state.dismissed : X.state.rejected;
  return clue.seen ? X.state.open : X.state.unseen;
}

/** K-01: nothing has been looked at yet, so the first move is still to come. */
const isFresh = (state: ErkundungState): boolean =>
  !state.brainstormed && state.extraBought === 0 && state.clues.every((c) => !c.seen);

/** K-01: the clue the guide points at: the first one that can be examined. */
const firstClue = (state: ErkundungState): ClueState | undefined =>
  state.clues.find((c) => canExamine(state, c));

/** What is left to do at the open places, and so which button leads on (K-14). */
function progress(state: ErkundungState) {
  const toExamine = state.clues.filter((c) => canExamine(state, c)).length;
  const toDecide = state.clues.filter((c) => c.seen && !c.fixed && !c.judged).length;
  const next = nextPlace(state);
  const empty = state.stepsLeft === 0;
  const cleared = toExamine === 0 && toDecide === 0;
  return {
    next,
    empty,
    /** The open places are done and there is battery for more: on to the next place. */
    leadOn: cleared && next !== null && !empty,
    /** Nothing more can be looked at: the exploration is ready to be closed. */
    leadOut: (cleared && next === null) || (empty && toDecide === 0 && !canBuyStep(state)),
  };
}

/** P-102: an extra step is offered only once the steps are used up. */
const offersStep = (state: ErkundungState): boolean => state.stepsLeft === 0 && canBuyStep(state);

/** P-105: the AI shows up once it can be asked, and stays once it has answered. */
const offersAi = (state: ErkundungState): boolean => state.brainstormed || canBrainstorm(state);

function nextPlaceButton(state: ErkundungState, ctx: Ctx, send: Send): HTMLElement | null {
  const { next, leadOn } = progress(state);
  if (next === null) return null;
  return button(X.nextPlace(placeName(ctx, next)), () => send({ type: 'nextPlace' }), {
    primary: leadOn,
    testId: 'erk-next-place',
  });
}

function buyStepButton(state: ErkundungState, send: Send): HTMLElement | null {
  if (!offersStep(state)) return null;
  return withPreview(
    button(X.buyStep(B.extraSteps.costTime), () => send({ type: 'buyStep' }), {
      testId: 'erk-buy-step',
    }),
    { zeit: -B.extraSteps.costTime },
  );
}

/** K-02: the rules of the exploration in full. */
const helpTexts = (ctx: Ctx, state: ErkundungState): string[] =>
  ctx.picture
    ? [X.site.lead, state.brainstormed ? X.site.legendAi : X.site.legend, X.site.finishHint]
    : [X.gameLead, X.rules];

/** A wide button with a name and a line below it. */
function row(
  name: string,
  detail: string,
  onClick: () => void,
  testId: string,
  disabled = false,
): HTMLElement {
  const node = button('', onClick, { class: 'phase-erkundung-row', testId, disabled });
  node.append(
    el('span', { class: 'phase-erkundung-row-name', text: name }),
    el('span', { class: 'phase-erkundung-row-state', text: detail }),
  );
  return node;
}

function status(state: ErkundungState, ctx: Ctx): HTMLElement {
  return el('p', { class: 'phase-erkundung-status', attrs: { 'aria-live': 'polite' } }, [
    el('span', {
      text: X.steps(state.stepsLeft),
      attrs: { 'data-testid': 'erk-steps', 'data-value': String(state.stepsLeft) },
    }),
    el('span', {
      text: X.entries(ctx.register.entries.length),
      attrs: { 'data-testid': 'erk-entries', 'data-value': String(ctx.register.entries.length) },
    }),
  ]);
}

function overview(state: ErkundungState, ctx: Ctx, send: Send): HTMLElement {
  const openSuggestions = state.clues.filter(
    (c) => isSuggested(state, c) && !c.seen && c.decision === 'offen',
  ).length;
  const unseen = erkundungCounts(state).unexamined;
  const { leadOut } = progress(state);
  return frame('overview', [
    heading(X.gameTitle),
    isFresh(state) ? guide(X.guide.overview, X.guide.goal) : null,
    status(state, ctx),
    el('h2', { text: X.places }),
    el(
      'div',
      { class: 'phase-erkundung-list', attrs: { 'data-testid': 'erk-places' } },
      ctx.project.orte
        .filter((place) => !isLocked(state, place.id))
        .map((place) => {
          const here = state.clues.filter((c) => c.ort === place.id);
          const seen = here.filter((c) => c.seen || c.fixed).length;
          return guideTarget(
            row(
              place.name,
              X.placeProgress(seen, here.length),
              () => send({ type: 'visit', ort: place.id }),
              `erk-place-${place.id}`,
            ),
            isFresh(state) && firstClue(state)?.ort === place.id,
          );
        }),
    ),
    state.route.length > state.opened
      ? el('p', { class: 'muted small', text: X.placesLeft(state.route.length - state.opened) })
      : null,
    offersAi(state) ? el('h2', { text: X.ai.title }) : null,
    offersAi(state)
      ? el('div', { class: 'phase-erkundung-list' }, [
          row(
            X.ai.open,
            state.brainstormed ? X.ai.done(openSuggestions) : X.ai.notRun,
            () => send({ type: 'ai' }),
            'erk-ai',
          ),
        ])
      : null,
    el('div', { class: 'actions' }, [
      buyStepButton(state, send),
      // Enter must not end the exploration by accident: the button leads only once nothing is left to look at.
      button(X.finish, () => send({ type: 'finish' }), { primary: leadOut, testId: 'erk-finish' }),
      nextPlaceButton(state, ctx, send),
    ]),
    offersStep(state)
      ? el('p', {
          class: 'muted small',
          text: X.buyStepLeft(B.extraSteps.max - state.extraBought),
        })
      : null,
    el('p', { class: 'muted small', text: X.finishHint(state.stepsLeft, unseen) }),
    help(helpTexts(ctx, state)),
  ]);
}

function place(state: ErkundungState, ctx: Ctx, send: Send, ort: string): HTMLElement {
  const here = state.clues.filter((c) => c.ort === ort);
  const description = ctx.project.orte.find((o) => o.id === ort)?.beschreibung ?? '';
  return frame('place', [
    heading(placeName(ctx, ort)),
    el('p', { text: description }),
    isFresh(state) && here.some((c) => c.clueId === firstClue(state)?.clueId)
      ? guide(X.guide.place, X.guide.goal)
      : null,
    status(state, ctx),
    el('h2', { text: X.clues }),
    here.length === 0 ? el('p', { class: 'muted', text: X.noClues }) : null,
    el(
      'ul',
      { class: 'plain-list', attrs: { 'data-testid': 'erk-clues' } },
      here.map((clue) => {
        const content = clueContent(ctx, clue);
        const canLook = clue.seen;
        const canExamine = !clue.seen && !clue.fixed;
        return el(
          'li',
          { class: 'card phase-erkundung-clue', attrs: { 'data-clue': clue.clueId } },
          [
            el('p', { class: 'phase-erkundung-kind', text: content ? X.kinds[content.art] : '' }),
            el('h3', { text: content?.titel ?? clue.clueId }),
            el('p', { class: 'muted small', text: stateText(clue) }),
            canExamine
              ? guideTarget(
                  button(
                    state.stepsLeft > 0 ? X.examine : X.noSteps,
                    () => send({ type: 'examine', clueId: clue.clueId }),
                    { testId: `erk-examine-${clue.clueId}`, disabled: state.stepsLeft === 0 },
                  ),
                  isFresh(state) && firstClue(state)?.clueId === clue.clueId,
                )
              : null,
            canLook
              ? button(X.look, () => send({ type: 'open', clueId: clue.clueId }), {
                  testId: `erk-open-${clue.clueId}`,
                })
              : null,
          ],
        );
      }),
    ),
    el('div', { class: 'actions' }, [
      button(X.toOverview, () => send({ type: 'overview' }), {
        primary: true,
        testId: 'erk-overview',
      }),
    ]),
  ]);
}

/**
 * P-116: the card beside the picture while the drone is over the site. The places are picked
 * in the picture; the list below offers the same flights by keyboard.
 */
function siteCard(state: ErkundungState, ctx: Ctx, send: Send): HTMLElement {
  const S = X.site;
  const cost = B.brainstorm.costSteps;
  const openSuggestions = state.clues.filter(
    (c) => isSuggested(state, c) && !c.seen && c.decision === 'offen',
  ).length;
  const { empty, leadOut } = progress(state);
  const current = ctx.project.orte.find((o) => o.id === state.route[state.opened - 1]);
  return frame('site', [
    heading(X.gameTitle),
    current
      ? el('p', {
          class: 'phase-erkundung-place',
          text: S.place(state.opened, state.route.length, current.name),
          attrs: { 'data-testid': 'erk-place', 'data-opened': String(state.opened) },
        })
      : null,
    current ? el('p', { class: 'muted small', text: current.beschreibung }) : null,
    isFresh(state) ? guide(X.guide.site, X.guide.goal) : null,
    empty ? el('p', { text: S.empty }) : null,
    el('p', { class: 'phase-erkundung-status', attrs: { 'aria-live': 'polite' } }, [
      el('span', {
        class: 'phase-erkundung-chip',
        text: X.steps(state.stepsLeft),
        attrs: { 'data-testid': 'erk-steps', 'data-value': String(state.stepsLeft) },
      }),
      el('span', {
        class: 'phase-erkundung-chip',
        text: S.entries(ctx.register.entries.length),
        attrs: { 'data-testid': 'erk-entries', 'data-value': String(ctx.register.entries.length) },
      }),
    ]),
    el('div', { class: 'actions' }, [
      state.brainstormed
        ? button(S.aiList(openSuggestions), () => send({ type: 'ai' }), { testId: 'erk-ai' })
        : canBrainstorm(state)
          ? button(X.ai.start(cost), () => send({ type: 'brainstorm' }), {
              testId: 'erk-brainstorm',
            })
          : null,
      buyStepButton(state, send),
      button(X.finish, () => send({ type: 'finish' }), { primary: leadOut, testId: 'erk-finish' }),
      nextPlaceButton(state, ctx, send),
    ]),
    // P-116: open from the start, so the clues can be read as words without a click.
    el('details', { class: 'phase-erkundung-all', attrs: { 'data-testid': 'erk-all', open: '' } }, [
      el('summary', { text: S.list }),
      ...ctx.project.orte.map((place) => {
        const here = state.clues.filter((c) => c.ort === place.id && !c.fixed);
        if (here.length === 0 || isLocked(state, place.id)) return null;
        return el('div', { class: 'phase-erkundung-list' }, [
          el('h3', { text: place.name }),
          ...here.map((clue) =>
            row(
              clueContent(ctx, clue)?.titel ?? clue.clueId,
              stateText(clue),
              () => send({ type: 'fly', clueId: clue.clueId }),
              `erk-fly-${clue.clueId}`,
              !clue.seen && empty,
            ),
          ),
        ]);
      }),
    ]),
    help(helpTexts(ctx, state)),
  ]);
}

/** What there is to say about a decided clue: in its answer (P-103) and in the review (P-106). */
function verdictLines(item: ReviewItem): HTMLElement[] {
  const R = X.review;
  const { risk } = item;
  let wording: string | null = null;
  if (item.unchecked) wording = R.uncheckedWording;
  else if (item.entered && item.clean) wording = R.cleanWording;
  else if (item.wording !== null && item.flaw !== null) {
    wording = R.flawedWording(item.wording, item.flaw);
  }
  return [
    el('p', {}, [
      el('span', {
        class: `rating ${item.correct ? 'rating-gut' : 'rating-riskant'}`,
        text: item.correct ? R.right : R.wrong,
      }),
      ` ${risk.art === 'echt' ? R.truth.real : R.truth.apparent} ${item.entered ? R.yours.entered : R.yours.left}`,
    ]),
    el('p', {
      text: risk.art === 'echt' ? R.risk(risk.ursache, risk.ereignis, risk.folge) : risk.erklaerung,
    }),
    ...(wording ? [el('p', { class: 'muted small', text: wording })] : []),
  ];
}

function clueView(ctx: Ctx, send: Send, clue: ClueState): HTMLElement {
  const content = clueContent(ctx, clue);
  // P-103: one decision per clue. Once it is made, the answer stands where the choice was,
  // and the way back is the step that leads on (K-14, Enter).
  const decided = clue.judged;
  const verdict = clueVerdict(clue);
  const option = (key: number, label: string, onClick: () => void, testId: string) => {
    const node = button('', onClick, { class: 'option', testId });
    node.dataset.key = String(key);
    node.append(
      el('span', { class: 'option-key', text: String(key), attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'option-text', text: label }),
    );
    return node;
  };
  return frame('clue', [
    ctx.showDraftLabels && content?.status === 'entwurf'
      ? el('p', {
          class: 'draft-badge',
          text: T.situation.draft,
          attrs: { 'data-testid': 'draft' },
        })
      : null,
    el('p', { class: 'phase-erkundung-kind', text: content ? X.kinds[content.art] : '' }),
    heading(content?.titel ?? clue.clueId),
    el('p', { text: content?.text ?? '', attrs: { 'data-testid': 'erk-clue-text' } }),
    clue.unchecked && !clue.fixed ? el('p', { class: 'notice', text: X.adoptedNote }) : null,
    decided ? null : el('h2', { text: X.question }),
    el('p', {
      class: 'muted small',
      text: `${X.yourChoice}: ${stateText(clue)}`,
      attrs: { 'data-testid': 'erk-decision', 'data-decision': clue.decision },
    }),
    decided
      ? el(
          'div',
          {
            class: `phase-erkundung-answer phase-erkundung-answer-${verdict ?? 'right'}`,
            attrs: {
              'data-testid': 'erk-answer',
              'data-verdict': verdict ?? '',
              'aria-live': 'polite',
            },
          },
          verdictLines(reviewOf(clue, ctx)),
        )
      : // P-116: beside the picture the wordings hang from the jib of a crane.
        el('div', { class: ctx.picture ? 'options phase-erkundung-crane' : 'options' }, [
          // P-104: numbered by position and all alike; nothing shows which wording is the clean one.
          ...clue.options.map((_, index) =>
            option(
              index + 1,
              ctx.picture
                ? wordingOf(ctx, clue, index).text
                : X.enterAs(wordingOf(ctx, clue, index).text),
              () => send({ type: 'enter', clueId: clue.clueId, wording: index }),
              `erk-enter-${index}`,
            ),
          ),
          option(
            clue.options.length + 1,
            X.dismiss,
            () => send({ type: 'dismiss', clueId: clue.clueId }),
            'erk-dismiss',
          ),
        ]),
    el('div', { class: 'actions' }, [
      ctx.picture
        ? button(decided ? X.answerBack : X.site.back, () => send({ type: 'overview' }), {
            testId: 'erk-back',
            primary: decided,
          })
        : button(
            X.toPlace(placeName(ctx, clue.ort)),
            () => send({ type: 'visit', ort: clue.ort }),
            { testId: 'erk-back', primary: decided },
          ),
    ]),
  ]);
}

function aiView(state: ErkundungState, ctx: Ctx, send: Send): HTMLElement {
  const suggested = state.suggestions
    .map((riskId) => state.clues.find((c) => c.riskId === riskId))
    .filter((c): c is ClueState => c !== undefined);
  const anyOpen = suggested.some((c) => !c.seen && c.decision === 'offen');
  const cost = B.brainstorm.costSteps;
  return frame('ai', [
    heading(X.ai.title),
    el('p', { text: X.ai.lead }),
    status(state, ctx),
    state.brainstormed
      ? el('p', { text: X.ai.result })
      : el('div', { class: 'actions' }, [
          button(
            canBrainstorm(state)
              ? X.ai.start(cost)
              : state.stepsLeft < cost
                ? X.noSteps
                : X.ai.later,
            () => send({ type: 'brainstorm' }),
            { testId: 'erk-brainstorm', disabled: !canBrainstorm(state) },
          ),
        ]),
    state.brainstormed
      ? el(
          'ul',
          { class: 'plain-list', attrs: { 'data-testid': 'erk-suggestions' } },
          suggested.map((clue) => {
            const risk = ctx.project.risiken.find((r) => r.id === clue.riskId);
            return el(
              'li',
              { class: 'card phase-erkundung-suggestion', attrs: { 'data-risk': clue.riskId } },
              [
                el('h3', { text: risk?.titel ?? clue.riskId }),
                el('p', { text: risk?.aiSchaetzung.begruendung ?? '' }),
                el('p', {
                  class: 'muted small',
                  text: isLocked(state, clue.ort)
                    ? X.ai.placeLocked(placeName(ctx, clue.ort))
                    : X.ai.place(placeName(ctx, clue.ort)),
                }),
                el('p', {
                  class: 'muted small',
                  text: clue.seen ? `${X.ai.seen}: ${stateText(clue)}` : stateText(clue),
                  attrs: { 'data-testid': `erk-suggestion-state-${clue.riskId}` },
                }),
                !clue.seen && clue.decision !== 'aufgenommen'
                  ? button(X.ai.adopt, () => send({ type: 'adopt', riskId: clue.riskId }), {
                      testId: `erk-adopt-${clue.riskId}`,
                    })
                  : null,
                !clue.seen && clue.decision !== 'verworfen'
                  ? button(X.ai.reject, () => send({ type: 'reject', riskId: clue.riskId }), {
                      testId: `erk-reject-${clue.riskId}`,
                    })
                  : null,
              ],
            );
          }),
        )
      : null,
    el('div', { class: 'actions' }, [
      state.brainstormed && anyOpen
        ? button(X.ai.adoptAll, () => send({ type: 'adoptAll' }), { testId: 'erk-adopt-all' })
        : null,
      button(ctx.picture ? X.site.back : X.toOverview, () => send({ type: 'overview' }), {
        primary: true,
        testId: 'erk-overview',
      }),
    ]),
  ]);
}

function reviewItem(item: ReviewItem): HTMLElement {
  return el(
    'li',
    {
      class: 'card',
      attrs: { 'data-clue': item.clue.id, 'data-correct': String(item.correct) },
    },
    [el('h3', { text: item.risk.titel }), ...verdictLines(item)],
  );
}

function review(state: ErkundungState, ctx: Ctx, send: Send): HTMLElement {
  const R = X.review;
  const result = erkundungReview(state, ctx);
  const { counts, score } = result;
  return frame('review', [
    heading(R.title),
    el('p', {
      class: 'lead',
      text: R.points(score.points, score.max),
      attrs: { 'data-testid': 'erk-points', 'data-points': String(score.points) },
    }),
    el('ul', { attrs: { 'data-testid': 'erk-summary' } }, [
      el('li', { text: R.found(counts.found) }),
      el('li', { text: R.apparent(counts.apparent) }),
      el('li', { text: R.clean(counts.clean) }),
      el('li', { text: R.unchecked(counts.unchecked) }),
    ]),
    result.items.length === 0 ? el('p', { class: 'muted', text: R.none }) : null,
    el(
      'ul',
      { class: 'plain-list phase-erkundung-review', attrs: { 'data-testid': 'erk-review' } },
      result.items.map(reviewItem),
    ),
    result.unexamined > 0
      ? el('p', {
          class: 'muted',
          text: R.unexamined(result.unexamined),
          attrs: { 'data-testid': 'erk-unexamined' },
        })
      : null,
    el('div', { class: 'actions' }, [
      button(T.next, () => send({ type: 'close' }), { primary: true, testId: 'next' }),
    ]),
  ]);
}

/** Phase 1: the exploration as text (P-112). Draws the state; every rule is in core. */
export const erkundungView = definePhaseView<ErkundungState, ErkundungSpiel>({
  id: 'erkundung',
  render(state, ctx, send) {
    if (state.stage !== 'erkunden') return review(state, ctx, send);
    const { where } = state;
    if (where.kind === 'ai') return aiView(state, ctx, send);
    if (where.kind === 'clue') {
      const clue = state.clues.find((c) => c.clueId === where.clueId);
      if (clue) return clueView(ctx, send, clue);
    }
    // P-116: in the picture all places are in view at once, so there is no page per place.
    if (ctx.picture) return siteCard(state, ctx, send);
    if (where.kind === 'place') return place(state, ctx, send, where.ort);
    return overview(state, ctx, send);
  },
  pick(spotId, state, _ctx, send) {
    const clue = state.clues.find((c) => c.clueId === spotId);
    if (state.stage !== 'erkunden' || !clue || clue.fixed) return;
    if (!clue.seen && (state.stepsLeft === 0 || isLocked(state, clue.ort))) return;
    send({ type: 'fly', clueId: clue.clueId });
  },
  spotName(spotId, state, ctx) {
    const clue = state.clues.find((c) => c.clueId === spotId);
    if (!clue) return '';
    return X.site.spot(placeName(ctx, clue.ort), clueContent(ctx, clue)?.titel ?? '');
  },
  spotGuide(spotId, state) {
    return state.stage === 'erkunden' && isFresh(state) && firstClue(state)?.clueId === spotId;
  },
});
