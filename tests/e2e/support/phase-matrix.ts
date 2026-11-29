import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { trueCell } from '../../../src/core/phases/matrix.ts';
import { CONTENT } from './project.ts';

/** Steps through the game of phase 2 (P-150 ff.), for its own tests and for the whole project. */

export const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
export const game = (page: Page, stage: string) => page.locator(`[data-matrix-stage="${stage}"]`);
export const next = (page: Page) => page.getByTestId('next').click();
export const card = (page: Page) => page.getByTestId('matrix-card');

async function openCount(page: Page): Promise<number> {
  return Number(await page.getByTestId('matrix-decided').getAttribute('data-open'));
}

/**
 * Sorts every card and stops at the choice of the most important ones: «truth» puts each
 * card on its true field, «ai» leaves each where the AI put it.
 */
export async function sortMatrix(page: Page, how: 'truth' | 'ai'): Promise<void> {
  await expect(game(page, 'sort')).toBeVisible();
  for (let guard = 0; guard < 40; guard++) {
    const riskId = (await card(page).getAttribute('data-risk')) ?? '';
    if (how === 'ai') await page.getByTestId('matrix-accept').click();
    else {
      const cell = trueCell(CONTENT.project, riskId);
      await page.getByTestId(`matrix-place-${cell.w}-${cell.a}`).click();
    }
    await expect(page.getByTestId('matrix-own')).toHaveAttribute('data-decided', 'true');
    if ((await openCount(page)) === 0) break;
    await page.getByTestId('matrix-next-open').click();
    await expect(card(page)).not.toHaveAttribute('data-risk', riskId);
  }
  await next(page);
  await expect(game(page, 'top')).toBeVisible();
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
