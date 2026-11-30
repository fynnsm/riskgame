import './guide.css';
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

/** K-01: marks what to tap first. Takes the mark away again when `on` is false. */
export function guideTarget<E extends HTMLElement>(node: E, on: boolean): E {
  node.classList.toggle('guide-target', on);
  if (on) node.dataset.guideTarget = 'true';
  else delete node.dataset.guideTarget;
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
