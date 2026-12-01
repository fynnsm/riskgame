import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { MassnahmenSpiel } from '../../src/content/phases/massnahmen.ts';
import { BALANCE } from '../../src/core/balance.ts';
import type { MassnahmenState } from '../../src/core/phases/massnahmen.ts';
import { openWith, STORAGE_KEY } from './support/progress.ts';
import {
  game,
  planEach,
  playMassnahmen,
  recommendedFor,
  runLapse,
  SECTIONS,
} from './support/phase-massnahmen.ts';
import { CONTENT, open, progressWith, projectAfter, send } from './support/project.ts';

/** Phase 3, «Planen und Zeitraffer» (P-200 to P-212), from a project that has passed two phases. */
const PROJECT = '/?renderer=none';
const B = BALANCE.project.phases.massnahmen;
const spiel = CONTENT.phases[2]?.spiel as MassnahmenSpiel;

const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);

/** The game as the rules start it for the stored project: which risks, which strikes. */
function expectedStart(): MassnahmenState {
  let table = open(projectAfter(2));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  return table.run.game as MassnahmenState;
}

async function toGame(page: Page): Promise<void> {
  await openWith(page, PROJECT, progressWith(projectAfter(2)));
  await page.getByTestId('project-begin').click();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '3');
  await page.getByTestId('next').click();
  const cards = CONTENT.phases[2]?.theorie.length ?? 0;
  for (let i = 0; i < cards; i++) {
    await expect(screen(page, 'theory')).toBeVisible();
    await page.getByTestId('next').click();
  }
  await expect(game(page, 'risiko')).toBeVisible();
}

/** Accepts every risk still open, from a risk screen to the overview. */
async function planRest(page: Page): Promise<void> {
  while (await game(page, 'risiko').isVisible()) {
    const progress = await page.getByTestId('risk-progress').textContent();
    await page.getByTestId('strategy-akzeptieren').click();
    await expect(page.getByTestId('risk-progress').or(game(page, 'uebersicht'))).not.toHaveText(
      progress ?? '',
    );
  }
}

async function gaugeValue(page: Page, key: string): Promise<number> {
  return Number(await page.getByTestId(`gauge-${key}`).getAttribute('data-value'));
}

test('plans a measure for each of the five risks, runs the time-lapse and scores the plan', async ({
  page,
}) => {
  const start = expectedStart();
  await toGame(page);
  // P-201: the game starts at the first risk. The proposal of the AI is a label on one of
  // the four strategies (P-208), and the way to take it for everything is offered below.
  const first = start.top[0] ?? '';
  await expect(page.getByTestId('risk')).toHaveAttribute('data-risk', first);
  await expect(page.getByTestId('risk-progress')).toHaveText(`Risiko 1 von ${start.top.length}`);
  const proposed = spiel.plaene.find((p) => p.risiko === first)?.aiVorschlag.strategie ?? '';
  await expect(page.getByTestId('ai-badge')).toHaveCount(1);
  await expect(page.getByTestId(`strategy-${proposed}`)).toHaveAttribute('data-ai', 'true');
  await expect(page.getByTestId(`strategy-${proposed}`).getByTestId('ai-badge')).toContainText(
    'Vorschlag der AI',
  );
  await expect(page.getByTestId('adopt-ai')).toBeVisible();

  const budget = await gaugeValue(page, 'budget');
  const zeit = await gaugeValue(page, 'zeit');
  const planned = await planEach(page);
  expect(planned).toEqual(start.top);

  // The overview names every measure and what the plan costs; nothing is paid yet (P-203).
  await expect(page.getByTestId('plan').locator('> li')).toHaveCount(5);
  await expect(page.getByTestId('from-ai')).toHaveCount(0);
  const total = page.getByTestId('plan-total');
  const costBudget = Number(await total.getAttribute('data-budget'));
  const costZeit = Number(await total.getAttribute('data-zeit'));
  expect(costBudget).toBeGreaterThan(0);
  expect(await gaugeValue(page, 'budget')).toBe(budget);

  await page.getByTestId('launch').click();
  await expect(game(page, 'zeitraffer')).toBeVisible();
  expect(await gaugeValue(page, 'budget')).toBe(budget - costBudget);
  expect(await gaugeValue(page, 'zeit')).toBe(zeit - costZeit);

  // Six sections; the risks the seed picked happen in theirs, the others stay quiet (P-205).
  for (let section = 1; section <= SECTIONS; section++) {
    await page.getByTestId('next').click();
    await expect(page.locator(`[data-section="${section}"]`)).toBeVisible();
  }
  await expect(game(page, 'bilanz')).toBeVisible();
  const timeline = page.getByTestId('timeline').locator('> li');
  await expect(timeline).toHaveCount(SECTIONS);
  for (const strike of start.strikes) {
    await expect(timeline.nth(strike.section - 1)).toHaveAttribute('data-risk', strike.riskId);
  }
  await expect(page.locator('.phase-massnahmen-struck')).toHaveCount(B.occurrences);

  // Every measure was the recommended one: full points, whatever happened (P-209).
  await expect(page.getByTestId('review').locator('> li')).toHaveCount(5);
  await expect(page.getByTestId('plan-points')).toHaveAttribute('data-points', '10');
  await expect(page.getByTestId('plan-points')).toHaveAttribute('data-max', '10');
  await expect(page.getByTestId('unchecked')).toHaveCount(0);

  await page.getByTestId('next').click();
  await expect(screen(page, 'situation')).toBeVisible();

  // The register now carries the measures (P-207).
  await page.getByTestId('register-open').click();
  const table = page.getByTestId('register-table');
  for (const riskId of start.top) {
    const title = CONTENT.project.risiken.find((r) => r.id === riskId)?.titel ?? '';
    const label = {
      vermeiden: 'Vermeiden',
      vermindern: 'Vermindern',
      uebertragen: 'Übertragen',
      akzeptieren: 'Akzeptieren',
    }[recommendedFor(riskId)];
    await expect(table.locator('tr', { hasText: title })).toContainText(label);
  }
});

test('takes over the plan of the AI, changes one measure and reports the rest as unchecked (P-208)', async ({
  page,
}) => {
  const start = expectedStart();
  await toGame(page);
  await page.getByTestId('adopt-ai').click();
  await expect(game(page, 'uebersicht')).toBeVisible();
  const items = page.getByTestId('plan').locator('> li');
  await expect(items).toHaveCount(5);
  await expect(page.getByTestId('from-ai')).toHaveCount(5);
  for (const [index, riskId] of start.top.entries()) {
    const ai = spiel.plaene.find((p) => p.risiko === riskId)?.aiVorschlag.strategie ?? '';
    await expect(items.nth(index)).toHaveAttribute('data-strategy', ai);
  }

  // Decide the first one again: back to the overview, and that one is no longer the AI's.
  const first = start.top[0] ?? '';
  await page.getByTestId(`revise-${first}`).click();
  await expect(game(page, 'risiko')).toBeVisible();
  await expect(page.getByTestId('risk')).toHaveAttribute('data-risk', first);
  await expect(page.locator('[aria-pressed="true"]')).toHaveCount(1);
  await page.getByTestId(`strategy-${recommendedFor(first)}`).click();
  await expect(game(page, 'uebersicht')).toBeVisible();
  await expect(items.first()).toHaveAttribute('data-from-ai', 'false');
  await expect(page.getByTestId('from-ai')).toHaveCount(4);

  await runLapse(page);
  await expect(game(page, 'bilanz')).toBeVisible();
  await expect(page.getByTestId('unchecked')).toHaveCount(4);
  const points = Number(await page.getByTestId('plan-points').getAttribute('data-points'));
  expect(points).toBeLessThan(10);
  await page.getByTestId('next').click();
  await expect(screen(page, 'situation')).toBeVisible();
});

test('continues the time-lapse where a reload interrupted it (P-51)', async ({ page }) => {
  await toGame(page);
  await planEach(page);
  await page.getByTestId('launch').click();
  for (let section = 1; section <= 3; section++) {
    await page.getByTestId('next').click();
    await expect(page.locator(`[data-section="${section}"]`)).toBeVisible();
  }
  const before = await page.getByTestId('timeline').locator('> li').allTextContents();
  const budget = await gaugeValue(page, 'budget');
  const stored = await page.evaluate(
    (key) =>
      JSON.parse(window.localStorage.getItem(key) ?? '{}') as {
        project: { inputs: { type: string }[] };
      },
    STORAGE_KEY,
  );
  expect(stored.project.inputs.filter((i) => i.type === 'advance')).toHaveLength(3);

  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(game(page, 'zeitraffer')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    `Zeitraffer: Abschnitt 3 von ${SECTIONS}`,
  );
  expect(await page.getByTestId('timeline').locator('> li').allTextContents()).toEqual(before);
  expect(await gaugeValue(page, 'budget')).toBe(budget);
});

test('is playable by keyboard alone (N-104)', async ({ page }) => {
  await toGame(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  // Enter takes the primary button: plan on your own.
  await page.keyboard.press('Enter');
  for (let i = 1; i <= 5; i++) {
    await expect(page.getByTestId('risk-progress')).toHaveText(`Risiko ${i} von 5`);
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    // The four strategies answer to the keys 1 to 4, always in the same order (M-21).
    await page.keyboard.press(String(((i - 1) % 4) + 1));
  }
  await expect(game(page, 'uebersicht')).toBeVisible();
  const strategies = await page
    .getByTestId('plan')
    .locator('> li')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-strategy')));
  expect(strategies).toEqual([
    'vermeiden',
    'vermindern',
    'uebertragen',
    'akzeptieren',
    'vermeiden',
  ]);
  await page.keyboard.press('Enter');
  await expect(game(page, 'zeitraffer')).toBeVisible();
  for (let section = 1; section <= SECTIONS; section++) {
    await page.keyboard.press('Enter');
    await expect(page.locator(`[data-section="${section}"]`)).toBeVisible();
  }
  await expect(game(page, 'bilanz')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(screen(page, 'situation')).toBeVisible();
});

test('fits the width of the window on every screen of the game', async ({ page }) => {
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  await toGame(page);
  await expect(page.getByTestId('strategies').locator('button')).toHaveCount(4);
  expect(await fits()).toBe(true);
  await planRest(page);
  expect(await fits()).toBe(true);
  await page.getByTestId('launch').click();
  await page.getByTestId('next').click();
  await expect(page.locator('[data-section="1"]')).toBeVisible();
  expect(await fits()).toBe(true);
});

test('plays the whole game with the shared helper', async ({ page }) => {
  await toGame(page);
  await playMassnahmen(page);
  await expect(screen(page, 'situation')).toBeVisible();
});
