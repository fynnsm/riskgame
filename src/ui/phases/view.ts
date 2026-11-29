import type { PhaseContent, PhaseId, Project } from '../../content/project-schema.ts';
import type { Gauges } from '../../core/gauges.ts';
import type { PhaseInput } from '../../core/project/phase.ts';
import type { Register, RiskDraw } from '../../core/project/register.ts';
import { button, el } from '../dom.ts';
import { heading } from '../screens.ts';
import { T } from '../texts.ts';

/** What the screen of a game is drawn from. Read only: the rules live in core. */
export interface PhaseViewContext<G = unknown> {
  readonly project: Project;
  readonly phase: PhaseContent<G>;
  readonly draw: RiskDraw;
  readonly register: Register;
  readonly gauges: Gauges;
  /** True for authors: marks draft content (F-906). */
  readonly showDraftLabels: boolean;
}

/**
 * The interface of one phase's game (P-32). It draws the state the rules in core hold and
 * sends inputs back; it decides nothing itself.
 *
 * Rules for every implementation:
 * - Return one element with class `screen` and `data-screen="game"`.
 * - Exactly one heading carries `data-focus` (use `heading()`), so focus lands there (G-57).
 * - Plain HTML, usable by keyboard, complete without 3D (M-04, G-06). Buttons with
 *   `data-key="1"` to `"4"` answer to those keys, the one with `primary: true` to Enter.
 * - Text only via `textContent` (S-04); every string from `T.project.phases.<id>`.
 */
export interface PhaseView<S = unknown, G = unknown> {
  readonly id: PhaseId;
  render(state: S, ctx: PhaseViewContext<G>, send: (input: PhaseInput) => void): HTMLElement;
}

/** Same idea as `definePhaseGame`: written with its own types, used without them. */
export function definePhaseView<S, G>(view: PhaseView<S, G>): PhaseView {
  return view as unknown as PhaseView;
}

/** The screen of a game that is not built yet: says so, and offers the one step there is. */
export function placeholderView(id: PhaseId): PhaseView {
  return {
    id,
    render(_state, _ctx, send) {
      const texts = T.project.phases[id];
      return el('div', { class: 'screen', attrs: { 'data-screen': 'game', 'data-game': id } }, [
        el('p', { class: 'eyebrow', text: T.project.game.heading }),
        heading(texts.gameTitle),
        el('p', { text: texts.gameLead }),
        el('p', {
          class: 'notice',
          text: T.project.placeholder.note,
          attrs: { 'data-testid': 'placeholder' },
        }),
        el('div', { class: 'actions' }, [
          button(T.next, () => send({ type: 'finish' }), { primary: true, testId: 'next' }),
        ]),
      ]);
    },
  };
}
