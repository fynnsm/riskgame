import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { UntersuchungSpiel, Verdict } from '../../../src/content/phases/untersuchung.ts';
import type { Rating } from '../../../src/content/schema.ts';
import { BALANCE } from '../../../src/core/balance.ts';
import { CONTENT } from './project.ts';

/** Page helpers for the game of phase 5, «Untersuchung»; other specs use them to get through it. */

export const SPIEL = CONTENT.phases[4]?.spiel as UntersuchungSpiel;
export const EVIDENCE = BALANCE.project.phases.untersuchung.evidence;

export const game = (page: Page) => page.locator('[data-screen="game"][data-game="untersuchung"]');

export async function expectStage(page: Page, stage: string): Promise<void> {
  await expect(game(page)).toHaveAttribute('data-stage', stage);
}

/** The true finding of the piece on the table. */
export async function truthOnTable(page: Page): Promise<Verdict> {
  const id = await game(page).getAttribute('data-evidence');
  const piece = SPIEL.beweisstuecke.find((p) => p.id === id);
  if (!piece) throw new Error(`No piece of evidence ${id} in the content`);
  return piece.befund;
}

/** Judges every piece with the finding `pick` returns for its truth, up to the main cause. */
export async function judgeAll(
  page: Page,
  pick: (truth: Verdict) => Verdict = (truth) => truth,
): Promise<void> {
  for (let i = 0; i < EVIDENCE; i++) {
    await expectStage(page, 'evidence');
    await page.getByTestId(`verdict-${pick(await truthOnTable(page))}`).click();
    await expectStage(page, 'verdict');
    await page.getByTestId('next').click();
  }
  await expectStage(page, 'cause');
}

export async function nameCause(page: Page, rating: Rating): Promise<void> {
  const cause = SPIEL.hauptursachen.find((c) => c.einstufung === rating);
  if (!cause) throw new Error(`No main cause rated ${rating}`);
  await game(page).locator(`button[data-cause="${cause.id}"]`).click();
  await expectStage(page, 'causeResult');
}

/** From the first screen of the game to the first situation behind it, without a mistake. */
export async function investigate(page: Page): Promise<void> {
  await expectStage(page, 'brief');
  await page.getByTestId('next').click();
  await judgeAll(page);
  await nameCause(page, 'gut');
  await page.getByTestId('next').click();
  await expectStage(page, 'report');
  await page.getByTestId('next').click();
}
