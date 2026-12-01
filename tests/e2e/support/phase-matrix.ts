import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { Cell } from '../../../src/core/phases/matrix.ts';
import { trueCell } from '../../../src/core/phases/matrix.ts';
import { CONTENT } from './project.ts';

/** Steps through the game of phase 2 (P-150 ff.), for its own tests and for the whole project. */

export const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
export const game = (page: Page, stage: string) => page.locator(`[data-matrix-stage="${stage}"]`);
export const next = (page: Page) => page.getByTestId('next').click();
export const card = (page: Page) => page.getByTestId('matrix-card');
export const answer = (page: Page) => page.getByTestId('matrix-answer');

/** The card that is open right now. */
export async function openRisk(page: Page): Promise<string> {
  await expect(card(page)).toBeVisible();
  return (await card(page).getAttribute('data-risk')) ?? '';
}

/** Answers the two questions for the open card, without setting it down. */
export async function aim(page: Page, cell: Cell): Promise<void> {
  await page.getByTestId(`matrix-w-${cell.w}`).click();
  await page.getByTestId(`matrix-a-${cell.a}`).click();
  await expect(page.getByTestId('matrix-place')).toBeEnabled();
}

/**
 * Sets the open card down and stops at its answer: «truth» rates it rightly, «ai» takes over
 * the proposal of the AI, «team» has it checked, a field puts it there.
 */
export async function rate(page: Page, how: 'truth' | 'ai' | 'team' | Cell): Promise<string> {
  const riskId = await openRisk(page);
  if (how === 'ai') await page.getByTestId('matrix-accept').click();
  else if (how === 'team') await page.getByTestId('matrix-check').click();
  else {
    await aim(page, how === 'truth' ? trueCell(CONTENT.project, riskId) : how);
    await page.getByTestId('matrix-place').click();
  }
  await expect(answer(page)).toHaveAttribute('data-risk', riskId);
  return riskId;
}

/** From the answer to the next card; false if that was the last one and the picks follow. */
export async function onward(page: Page): Promise<boolean> {
  const more = page.getByTestId('matrix-next');
  if ((await more.count()) > 0) {
    await more.click();
    await expect(card(page)).toBeVisible();
    return true;
  }
  await next(page);
  await expect(game(page, 'top')).toBeVisible();
  return false;
}

/**
 * Rates every card that is still open and stops at the choice of the most important ones:
 * «truth» puts each card on its true field, «ai» takes over what the AI proposes.
 */
export async function sortMatrix(page: Page, how: 'truth' | 'ai'): Promise<void> {
  await expect(game(page, 'sort')).toBeVisible();
  for (let guard = 0; guard < 40; guard++) {
    if ((await answer(page).count()) === 0) await rate(page, how);
    if (!(await onward(page))) return;
  }
  throw new Error('the matrix does not end');
}

/** Plays the whole game of phase 2, from its first screen to the first situation. */
export async function playMatrix(page: Page, how: 'truth' | 'ai' = 'truth'): Promise<void> {
  await sortMatrix(page, how);
  await page.getByTestId('matrix-ranked').click();
  await next(page);
  await expect(game(page, 'review')).toBeVisible();
  await next(page);
  await expect(screen(page, 'situation')).toBeVisible();
}
