import type { Page } from '@playwright/test';
import { expect } from '@playwright/test';
import type { StrategyId } from '../../../src/content/schema.ts';
import { BALANCE } from '../../../src/core/balance.ts';
import { CONTENT } from './project.ts';

/** Clicks through the game of phase 3 (P-200 ff.) the way a player would. */

export const SECTIONS = BALANCE.project.phases.massnahmen.sections;

export const game = (page: Page, stage?: string) =>
  page.locator(
    `[data-screen="game"][data-game="massnahmen"]${stage ? `[data-stage="${stage}"]` : ''}`,
  );

/** What a careful player chooses: the recommended strategy, and nothing for an apparent risk. */
export function recommendedFor(riskId: string): StrategyId {
  const risk = CONTENT.project.risiken.find((r) => r.id === riskId);
  return risk?.art === 'echt' ? risk.empfohleneStrategie : 'akzeptieren';
}

/** From the first risk through every risk to the overview of the plan. */
export async function planEach(
  page: Page,
  pick: (riskId: string) => StrategyId = recommendedFor,
): Promise<string[]> {
  await expect(game(page, 'risiko')).toBeVisible();
  const progress = (await page.getByTestId('risk-progress').textContent()) ?? '';
  const count = Number(/von (\d+)/.exec(progress)?.[1] ?? 0);
  const planned: string[] = [];
  for (let i = 0; i < count; i++) {
    await expect(page.getByTestId('risk-progress')).toHaveText(`Risiko ${i + 1} von ${count}`);
    const riskId = (await page.getByTestId('risk').getAttribute('data-risk')) ?? '';
    await page.getByTestId(`strategy-${pick(riskId)}`).click();
    planned.push(riskId);
  }
  await expect(game(page, 'uebersicht')).toBeVisible();
  return planned;
}

/** From the overview through the time-lapse to its evaluation, or to a collapse on the way. */
export async function runLapse(page: Page): Promise<void> {
  await page.getByTestId('launch').click();
  for (let section = 1; section <= SECTIONS; section++) {
    // A weak project can collapse in any section; the flow then shows the result of the phase.
    if (!(await game(page, 'zeitraffer').isVisible())) return;
    await page.getByTestId('next').click();
    await expect(
      page.locator(`[data-section="${section}"], [data-screen="phase-result"]`).first(),
    ).toBeVisible();
  }
}

/** The whole game played carefully: from its first screen to whatever follows it. */
export async function playMassnahmen(page: Page): Promise<void> {
  await planEach(page);
  await runLapse(page);
  if (await game(page, 'bilanz').isVisible()) await page.getByTestId('next').click();
  await expect(game(page)).toBeHidden();
}
