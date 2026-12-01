import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { ErkundungState } from '../../../src/core/phases/erkundung.ts';
import { nextPlace } from '../../../src/core/phases/erkundung.ts';
import type { PhaseInput } from '../../../src/core/project/phase.ts';
import type { ProjectSave } from '../../../src/core/project/project.ts';
import type { Table } from './project.ts';
import { carefulInput, open, send } from './project.ts';

/**
 * The exploration of phase 1 for the end-to-end tests: the same rules play along outside the
 * browser, so a test knows what the seed laid out without the page giving anything away.
 */

const view = (page: Page) => page.locator('[data-game="erkundung"]');

export const erkundungState = (table: Table): ErkundungState => table.run.game as ErkundungState;

/** The project of `save` at the start of the exploration, as the rules see it. */
export function atExploration(save: ProjectSave): Table {
  let table = open(save);
  for (let guard = 0; table.run.stage !== 'game'; guard++) {
    if (guard > 20) throw new Error('phase 1 does not reach its game');
    table = send(table, { type: 'continue' });
  }
  return table;
}

async function toOverview(page: Page): Promise<void> {
  const current = await view(page).getAttribute('data-view');
  if (current === 'clue') await page.getByTestId('erk-back').click();
  if (current !== 'overview') await page.getByTestId('erk-overview').click();
  await expect(view(page)).toHaveAttribute('data-view', 'overview');
}

/** Does on the page what the input does in the rules, walking to the right view first. */
export async function click(page: Page, input: PhaseInput): Promise<void> {
  switch (input.type) {
    case 'visit':
      await toOverview(page);
      return page.getByTestId(`erk-place-${String(input.ort)}`).click();
    case 'nextPlace':
      await toOverview(page);
      return page.getByTestId('erk-next-place').click();
    case 'ai':
      await toOverview(page);
      return page.getByTestId('erk-ai').click();
    case 'overview':
      return toOverview(page);
    case 'buyStep':
      await toOverview(page);
      return page.getByTestId('erk-buy-step').click();
    case 'finish':
      await toOverview(page);
      return page.getByTestId('erk-finish').click();
    case 'examine':
      return page.getByTestId(`erk-examine-${String(input.clueId)}`).click();
    case 'open':
      return page.getByTestId(`erk-open-${String(input.clueId)}`).click();
    case 'enter':
      return page.getByTestId(`erk-enter-${String(input.wording)}`).click();
    case 'dismiss':
      return page.getByTestId('erk-dismiss').click();
    case 'brainstorm':
      return page.getByTestId('erk-brainstorm').click();
    case 'adopt':
      return page.getByTestId(`erk-adopt-${String(input.riskId)}`).click();
    case 'reject':
      return page.getByTestId(`erk-reject-${String(input.riskId)}`).click();
    case 'adoptAll':
      return page.getByTestId('erk-adopt-all').click();
    case 'close':
      return page.getByTestId('next').click();
    default:
      throw new Error(`The exploration has no button for «${input.type}»`);
  }
}

/** Clicks the inputs on the page and plays them in the rules; returns where both stand. */
export async function play(page: Page, table: Table, ...inputs: PhaseInput[]): Promise<Table> {
  let current = table;
  for (const input of inputs) {
    await click(page, input);
    current = send(current, input);
  }
  return current;
}

/** Opens every place (P-118), on the page and in the rules. */
export async function openAllPlaces(page: Page, table: Table): Promise<Table> {
  let current = table;
  while (nextPlace(erkundungState(current)) !== null) {
    current = await play(page, current, { type: 'nextPlace' });
  }
  return current;
}

/**
 * Plays the exploration on the page as a careful player would (P-111), from its first view
 * to the first situation. `save` is the project the page is playing.
 */
export async function exploreCarefully(page: Page, save: ProjectSave): Promise<Table> {
  let table = atExploration(save);
  await expect(view(page)).toHaveAttribute('data-view', 'overview');
  for (let guard = 0; table.run.stage === 'game'; guard++) {
    if (guard > 200) throw new Error('the exploration does not end');
    table = await play(page, table, carefulInput(table));
  }
  return table;
}
