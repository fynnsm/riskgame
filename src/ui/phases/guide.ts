import './guide.css';
import { PHASE_IDS, type PhaseId } from '../../content/project-schema.ts';
import { el } from '../dom.ts';
import { T } from '../texts.ts';

/**
 * K-01, K-02: what every game shares to explain itself. A game starts with one sentence and
 * its goal instead of a block of rules; the rules stay behind «Hilfe». Whether the guide
 * shows is read from the state of the game by its view, never stored.
 */

/** K-01: the one sentence that says what to do first, and what the game is after. */
export function guide(hint: string, goal: string): HTMLElement {
  return el('div', { class: 'guide', attrs: { 'data-testid': 'guide', role: 'note' } }, [
    el('p', { class: 'guide-hint', text: hint }),
    el('p', { class: 'guide-goal', text: goal }),
  ]);
}

/**
 * K-14: the line above the title is the same in every game: the phase and the game by its
 * technical name, and where it helps how far along the game is.
 */
export function gameName(id: PhaseId, extra?: string): HTMLElement {
  const name = T.project.game.name(PHASE_IDS.indexOf(id) + 1, T.project.phases[id].gameTitle);
  return el('p', {
    class: 'eyebrow',
    text: extra ? `${name} · ${extra}` : name,
    attrs: { 'data-testid': 'game-name' },
  });
}

/** K-01: marks what to tap first. Takes the mark away again when `on` is false. */
export function guideTarget<E extends HTMLElement>(node: E, on: boolean): E {
  node.classList.toggle('guide-target', on);
  if (on) node.dataset.guideTarget = 'true';
  else delete node.dataset.guideTarget;
  return node;
}

/**
 * K-11: says what a button costs, so the gauges can show it while the button has the focus
 * or the pointer. Only for costs that stand on the button anyway; never for the answer to a
 * situation, where it would give the solution away.
 */
export function withPreview<E extends HTMLElement>(
  node: E,
  cost: Partial<Record<'budget' | 'zeit' | 'stabilitaet', number>>,
): E {
  const parts = Object.entries(cost)
    .filter(([, points]) => typeof points === 'number' && points !== 0)
    .map(([key, points]) => `${key}:${points}`);
  if (parts.length > 0) node.dataset.preview = parts.join(',');
  return node;
}

/** K-02: the rules of the game in full, folded away. Closed again after every move. */
export function help(paragraphs: readonly (string | Node | null)[]): HTMLElement {
  return el('details', { class: 'help', attrs: { 'data-testid': 'help' } }, [
    el('summary', { class: 'help-button', text: T.project.guide.help }),
    ...paragraphs.map((part) =>
      typeof part === 'string' ? el('p', { class: 'small', text: part }) : part,
    ),
  ]);
}
