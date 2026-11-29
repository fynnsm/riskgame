import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { BALANCE } from '../../../src/core/balance.ts';

/** Helpers to play phase 4, the control room, through its screens. */
const B = BALANCE.project.phases.leitstand;

export const game = (page: Page) => page.locator('[data-screen="game"][data-game="leitstand"]');
export const cards = (page: Page) => page.getByTestId('reports').locator('> li');
const next = (page: Page) => page.getByTestId('next').click();

/**
 * What the id of a report says about it: a deviation carries its stage after «#», a false
 * alarm has none. The tests use it to play well without looking at the findings.
 */
function stageOf(reportId: string | null): number {
  const [, stage] = (reportId ?? '').split('#');
  return stage ? Number(stage) : 0;
}

async function decide(card: Locator, action: string): Promise<void> {
  await card.locator(`[data-testid$="-${action}"]`).click();
  await expect(card.locator('[data-testid^="feedback-"]')).toBeVisible();
}

/**
 * Plays the six weeks of the control room as a careful player and stops at the summary:
 * checks the most urgent deviation, watches an early sign, escalates at the threshold.
 */
export async function playLeitstandWeeks(page: Page): Promise<void> {
  for (let week = 1; week <= B.weeks; week++) {
    await expect(game(page)).toHaveAttribute('data-week', String(week));
    for (let guard = 0; guard < 12; guard++) {
      const all = await cards(page).all();
      const seen: { card: Locator; stage: number; revealed: boolean; decided: boolean }[] = [];
      for (const card of all) {
        seen.push({
          card,
          stage: stageOf(await card.getAttribute('data-report')),
          revealed: (await card.getAttribute('data-revealed')) === 'true',
          decided: (await card.locator('[data-testid^="feedback-"]').count()) > 0,
        });
      }
      const pending = seen.find((r) => r.revealed && !r.decided);
      if (pending) {
        const action = ['nichts', 'beobachten', 'eskalieren', 'eskalieren'][pending.stage];
        await decide(pending.card, action ?? 'nichts');
        continue;
      }
      const checks = Number(await page.getByTestId('checks-left').getAttribute('data-count'));
      const [urgent] = seen.filter((r) => !r.revealed).sort((a, b) => b.stage - a.stage);
      if (checks === 0 || !urgent || urgent.stage === 0) break;
      await urgent.card.locator('[data-testid^="check-"]').click();
      await expect(urgent.card).toHaveAttribute('data-revealed', 'true');
    }
    await next(page);
  }
  await expect(game(page)).toHaveAttribute('data-step', 'bilanz');
}

/** The whole control room, summary included; afterwards the first situation of the phase shows. */
export async function playLeitstandCarefully(page: Page): Promise<void> {
  await playLeitstandWeeks(page);
  await next(page);
}
