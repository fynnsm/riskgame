import './untersuchung.css';
import type { UntersuchungSpiel } from '../../content/phases/untersuchung.ts';
import { VERDICTS } from '../../content/phases/untersuchung.ts';
import { BALANCE } from '../../core/balance.ts';
import type { UntersuchungState, VerdictRecord } from '../../core/phases/untersuchung.ts';
import {
  checksLeft,
  currentEvidence,
  findCause,
  findEvidence,
  investigationScore,
  ownFindingsCount,
} from '../../core/phases/untersuchung.ts';
import type { PhaseInput } from '../../core/project/phase.ts';
import { button, el } from '../dom.ts';
import { guide, guideTarget, help } from './guide.ts';
import { heading } from '../screens.ts';
import { T } from '../texts.ts';
import type { PhaseViewContext } from './view.ts';
import { definePhaseView } from './view.ts';

const X = T.project.phases.untersuchung;
const B = BALANCE.project.phases.untersuchung;

type Ctx = PhaseViewContext<UntersuchungSpiel>;
type Send = (input: PhaseInput) => void;
type Child = Node | null | false;

function screen(state: UntersuchungState, children: Child[], attrs: Record<string, string> = {}) {
  return el(
    'div',
    {
      class: 'screen phase-untersuchung',
      attrs: {
        'data-screen': 'game',
        'data-game': 'untersuchung',
        'data-stage': state.stage,
        ...attrs,
      },
    },
    children,
  );
}

const eyebrow = (ctx: Ctx, extra?: string) => {
  const title = ctx.picture ? X.site.title : X.gameTitle;
  return el('p', { class: 'eyebrow', text: extra ? `${title} · ${extra}` : title });
};

/** P-310: at the building a piece of evidence is a part of it. */
const progress = (ctx: Ctx, state: UntersuchungState) =>
  (ctx.picture ? X.site.progress : X.evidence.progress)(state.index + 1, state.evidenceIds.length);

const next = (label: string, send: Send, input: PhaseInput, guided = false) =>
  el('div', { class: 'actions' }, [
    guideTarget(
      button(label, () => send(input), { primary: true, testId: 'next' }),
      guided,
    ),
  ]);

/** K-02: the rules of the investigation in full, with the four verdicts. */
function helpBlock(state: UntersuchungState, ctx: Ctx): HTMLElement {
  return help([
    ctx.picture ? X.site.lead : X.gameLead,
    X.brief.task(state.evidenceIds.length),
    el('h3', { text: X.brief.verdictsHeading }),
    el(
      'dl',
      { class: 'phase-untersuchung-defs' },
      VERDICTS.flatMap((verdict) => [
        el('dt', { text: X.verdicts[verdict] }),
        el('dd', { text: X.verdictHints[verdict] }),
      ]),
    ),
    X.brief.checks(B.checks, -B.checkDelta.zeit),
  ]);
}

/** One record of the case file, set the way its kind reads. */
function record(piece: UntersuchungSpiel['beweisstuecke'][number]): HTMLElement {
  return el(
    'section',
    {
      class: 'phase-untersuchung-record',
      attrs: { 'data-kind': piece.art, 'data-testid': 'evidence' },
    },
    [
      el('p', { class: 'phase-untersuchung-kind', text: X.kinds[piece.art] }),
      el('p', { class: 'phase-untersuchung-head', text: piece.kopf }),
      el('p', { class: 'phase-untersuchung-body', text: piece.inhalt }),
    ],
  );
}

function checkResult(text: string): HTMLElement {
  return el(
    'p',
    { class: 'phase-untersuchung-check', attrs: { 'data-testid': 'check-result', role: 'status' } },
    [el('strong', { text: X.evidence.checkResult }), el('span', { text })],
  );
}

function briefScreen(state: UntersuchungState, ctx: Ctx, send: Send): HTMLElement {
  const { fall } = ctx.phase.spiel;
  return screen(state, [
    el('p', { class: 'eyebrow', text: T.project.game.heading }),
    heading(ctx.picture ? X.site.title : X.gameTitle),
    guide(X.guide.brief, X.guide.goal),
    el('section', { class: 'card', attrs: { 'data-testid': 'case' } }, [
      el('p', { class: 'eyebrow', text: X.brief.caseLabel }),
      el('h2', { text: fall.titel }),
      el('p', { text: fall.beschreibung }),
    ]),
    next(X.brief.open, send, { type: 'openCase' }, true),
    helpBlock(state, ctx),
  ]);
}

function evidenceScreen(state: UntersuchungState, ctx: Ctx, send: Send): HTMLElement {
  const piece = currentEvidence(state, ctx.phase.spiel);
  if (!piece) throw new Error('The investigation has no piece of evidence to show');
  const checked = state.checked.includes(piece.id);
  const left = checksLeft(state);
  // P-312: at the building the check is a knock with the hammer.
  const words = ctx.picture ? X.site : X.evidence;
  let checkLabel: string = words.check(-B.checkDelta.zeit, left);
  if (checked) checkLabel = words.checkDone;
  else if (left <= 0) checkLabel = words.checkUsedUp;
  const check = button(checkLabel, () => send({ type: 'check', evidenceId: piece.id }), {
    testId: 'check',
    disabled: checked || left <= 0,
  });
  check.dataset.left = String(left);
  return screen(
    state,
    [
      eyebrow(ctx, progress(ctx, state)),
      ctx.showDraftLabels && piece.status === 'entwurf'
        ? el('p', { class: 'draft-badge', text: X.draft, attrs: { 'data-testid': 'draft' } })
        : null,
      heading(piece.titel),
      state.records.length === 0 ? guide(X.guide.evidence, X.guide.goal) : null,
      record(piece),
      checked ? checkResult(piece.pruefung) : null,
      el('div', { class: 'actions' }, [check]),
      ctx.picture && !checked && left > 0
        ? el('p', { class: 'muted small', text: X.site.hint })
        : null,
      el('h2', { text: words.verdictHeading }),
      guideTarget(
        el(
          'div',
          { class: 'options' },
          VERDICTS.map((verdict, index) => {
            const node = button(
              '',
              () => send({ type: 'classify', evidenceId: piece.id, verdict }),
              {
                class: 'option',
                testId: `verdict-${verdict}`,
              },
            );
            node.dataset.key = String(index + 1);
            node.append(
              el('span', {
                class: 'option-key',
                text: String(index + 1),
                attrs: { 'aria-hidden': 'true' },
              }),
              el('span', { class: 'option-text' }, [
                el('span', { class: 'phase-untersuchung-label', text: X.verdicts[verdict] }),
                el('span', { class: 'phase-untersuchung-hint', text: X.verdictHints[verdict] }),
              ]),
            );
            return node;
          }),
        ),
        state.records.length === 0,
      ),
      el('p', { class: 'muted small keyboard-hint', text: X.evidence.keyboardHint }),
      helpBlock(state, ctx),
    ],
    { 'data-evidence': piece.id },
  );
}

function facts(rows: readonly (readonly [string, string])[]): HTMLElement {
  return el(
    'dl',
    { class: 'phase-untersuchung-facts' },
    rows.flatMap(([term, value]) => [el('dt', { text: term }), el('dd', { text: value })]),
  );
}

function verdictScreen(state: UntersuchungState, ctx: Ctx, send: Send): HTMLElement {
  const last = state.records.at(-1);
  if (!last) throw new Error('The investigation has no finding to show');
  const piece = findEvidence(ctx.phase.spiel, last.evidenceId);
  const isLast = state.index + 1 >= state.evidenceIds.length;
  return screen(
    state,
    [
      eyebrow(ctx, progress(ctx, state)),
      heading(X.verdict[last.result]),
      el('p', {
        class: 'phase-untersuchung-result',
        text: `${piece.titel} · ${X.verdict.points(last.points, B.points.right)}`,
        attrs: { 'data-result': last.result, 'data-testid': 'verdict-points' },
      }),
      facts(
        last.result === 'right'
          ? [[X.verdict.truth, X.verdicts[piece.befund]]]
          : [
              [X.verdict.yours, X.verdicts[last.verdict]],
              [X.verdict.truth, X.verdicts[piece.befund]],
            ],
      ),
      el('p', { text: piece.erklaerung, attrs: { 'data-testid': 'explanation' } }),
      last.checked ? el('p', { class: 'muted small', text: X.verdict.checked }) : null,
      last.result === 'wrong'
        ? el('p', {
            class: 'notice',
            text: X.verdict.cost(B.wrongVerdictDelta.stabilitaet),
            attrs: { 'data-testid': 'verdict-cost' },
          })
        : null,
      next(isLast ? X.verdict.toCause : X.verdict.next, send, { type: 'advance' }),
    ],
    { 'data-evidence': piece.id, 'data-result': last.result },
  );
}

function summary(records: readonly VerdictRecord[], spiel: UntersuchungSpiel): HTMLElement {
  return el(
    'ul',
    { class: 'plain-list phase-untersuchung-summary', attrs: { 'data-testid': 'summary' } },
    records.map((item) => {
      const piece = findEvidence(spiel, item.evidenceId);
      return el('li', { attrs: { 'data-result': item.result } }, [
        el('span', { text: piece.titel }),
        el('span', {
          text: `${X.verdicts[piece.befund]} · ${X.cause.summaryMark[item.result]}`,
        }),
      ]);
    }),
  );
}

function causeScreen(state: UntersuchungState, ctx: Ctx, send: Send): HTMLElement {
  const { spiel } = ctx.phase;
  return screen(state, [
    eyebrow(ctx),
    heading(X.cause.heading),
    el('p', { text: X.cause.lead }),
    el('h2', { text: X.cause.summaryHeading }),
    summary(state.records, spiel),
    el('h2', { text: X.cause.optionsHeading }),
    el(
      'div',
      { class: 'options' },
      state.causeIds.map((causeId, index) => {
        const cause = findCause(spiel, causeId);
        const node = button('', () => send({ type: 'nameCause', causeId }), {
          class: 'option',
          testId: `cause-${index + 1}`,
        });
        node.dataset.key = String(index + 1);
        node.dataset.cause = causeId;
        node.append(
          el('span', {
            class: 'option-key',
            text: String(index + 1),
            attrs: { 'aria-hidden': 'true' },
          }),
          el('span', { class: 'option-text', text: cause.text }),
        );
        return node;
      }),
    ),
    el('p', { class: 'muted small keyboard-hint', text: X.cause.keyboardHint }),
  ]);
}

function causeResultScreen(state: UntersuchungState, ctx: Ctx, send: Send): HTMLElement {
  const { spiel } = ctx.phase;
  if (state.causeId === null) throw new Error('The investigation has no main cause to show');
  const chosen = findCause(spiel, state.causeId);
  const right = spiel.hauptursachen.find((cause) => cause.einstufung === 'gut');
  const rating = chosen.einstufung;
  const change = B.causeDelta[rating];
  return screen(
    state,
    [
      eyebrow(ctx),
      heading(X.causeResult[rating]),
      el('p', {
        class: 'phase-untersuchung-result',
        text: X.verdict.points(B.causePoints[rating], B.causePoints.gut),
        attrs: { 'data-result': rating, 'data-testid': 'cause-points' },
      }),
      facts(
        rating === 'gut' || !right
          ? [[X.causeResult.truth, chosen.text]]
          : [
              [X.causeResult.yours, chosen.text],
              [X.causeResult.truth, right.text],
            ],
      ),
      el('p', { text: chosen.erklaerung, attrs: { 'data-testid': 'explanation' } }),
      change === 0
        ? null
        : el('p', {
            class: 'notice',
            text: X.causeResult.cost(change),
            attrs: { 'data-testid': 'cause-cost' },
          }),
      next(X.causeResult.next, send, { type: 'advance' }),
    ],
    { 'data-result': rating },
  );
}

function findingList(
  title: string,
  testId: string,
  riskIds: readonly string[],
  ctx: Ctx,
): HTMLElement {
  const name = (riskId: string) =>
    ctx.project.risiken.find((risk) => risk.id === riskId)?.titel ?? riskId;
  return el('section', { class: 'phase-untersuchung-findings' }, [
    el('h2', { text: title }),
    riskIds.length === 0
      ? el('p', {
          class: 'muted',
          text: X.report.none,
          attrs: { 'data-testid': testId, 'data-count': '0' },
        })
      : el(
          'ul',
          { attrs: { 'data-testid': testId, 'data-count': String(riskIds.length) } },
          riskIds.map((riskId) => el('li', { text: name(riskId) })),
        ),
  ]);
}

function reportScreen(state: UntersuchungState, ctx: Ctx, send: Send): HTMLElement {
  const { own } = state;
  const found = ownFindingsCount(own);
  const { points, max } = investigationScore(state, ctx.phase.spiel);
  let closing: string = found === 0 ? X.report.clean : X.report.found(found);
  if (own.entries === 0) closing = X.report.empty;
  return screen(
    state,
    [
      eyebrow(ctx),
      heading(X.report.heading),
      el('p', {
        text: X.report.score(points, max),
        attrs: { 'data-testid': 'game-score', 'data-points': String(points) },
      }),
      el('p', { text: X.report.lead }),
      own.entries === 0
        ? null
        : findingList(X.report.aiUnchecked, 'own-ai-unchecked', own.aiUnchecked, ctx),
      own.entries === 0
        ? null
        : findingList(
            X.report.uncheckedRatings,
            'own-unchecked-ratings',
            own.uncheckedRatings,
            ctx,
          ),
      own.entries === 0 ? null : findingList(X.report.apparent, 'own-apparent', own.apparent, ctx),
      el('p', {
        class: found === 0 && own.entries > 0 ? 'notice' : 'notice notice-strong',
        text: closing,
        attrs: { 'data-testid': 'own-closing', 'data-found': String(found) },
      }),
      next(X.report.close, send, { type: 'closeCase' }),
    ],
    { 'data-found': String(found) },
  );
}

/** Phase 5: the screen of its game (P-300 ff.). It draws the state and sends inputs; no rules here. */
export const untersuchungView = definePhaseView<UntersuchungState, UntersuchungSpiel>({
  id: 'untersuchung',
  render(state, ctx, send) {
    switch (state.stage) {
      case 'brief':
        return briefScreen(state, ctx, send);
      case 'evidence':
        return evidenceScreen(state, ctx, send);
      case 'verdict':
        return verdictScreen(state, ctx, send);
      case 'cause':
        return causeScreen(state, ctx, send);
      case 'causeResult':
        return causeResultScreen(state, ctx, send);
      case 'report':
      case 'done':
        return reportScreen(state, ctx, send);
    }
  },
  // P-312: a tap on the part on the table knocks on it, if a check is left for it.
  pick(spotId, state, ctx, send) {
    const piece = state.stage === 'evidence' ? currentEvidence(state, ctx.phase.spiel) : null;
    if (!piece || spotId !== `part:${piece.id}`) return;
    if (state.checked.includes(piece.id) || checksLeft(state) <= 0) return;
    send({ type: 'check', evidenceId: piece.id });
  },
  spotName(spotId, _state, ctx) {
    const piece = ctx.phase.spiel.beweisstuecke.find((p) => `part:${p.id}` === spotId);
    return piece ? X.site.spot(piece.titel) : '';
  },
});
