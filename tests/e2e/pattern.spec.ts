import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { openWith } from './support/progress.ts';
import { open, progressWith, projectAfter, send } from './support/project.ts';

/**
 * K-14: one pattern for every game. The line above the title names the phase and the game
 * by its technical name, a choice shows the digit it answers to, and the button that leads
 * on is the primary one at the lower edge of the card.
 */

const NAMES = ['Erkundung', 'Risikomatrix', 'Planen und Zeitraffer', 'Überwachung', 'Untersuchung'];

async function toGame(page: Page, phaseNr: number, url = '/?renderer=none'): Promise<void> {
  let table = open(projectAfter(phaseNr - 1));
  for (let guard = 0; table.run.stage !== 'game'; guard++) {
    if (guard > 50) throw new Error('phase does not reach its game');
    table = send(table, { type: 'continue' });
  }
  await openWith(page, url, progressWith(table.save));
  await page.getByTestId('project-begin').click();
  await expect(page.locator('[data-screen="game"]')).toBeVisible();
}

/** What the style sheet writes in front of a button: its digit, or nothing. */
const badge = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((node) => {
      const own = node.querySelector('.option-key')?.textContent;
      return own ?? getComputedStyle(node, '::before').content.replaceAll('"', '');
    });

for (const [index, name] of NAMES.entries()) {
  test(`phase ${index + 1} names its game above the title (K-14)`, async ({ page }) => {
    await toGame(page, index + 1);
    await expect(page.getByTestId('game-name')).toContainText(`Phase ${index + 1} · ${name}`);
    await expect(page.getByTestId('game-name')).not.toContainText('Spielart');
  });
}

test('every button that answers to a digit shows that digit (K-14)', async ({ page }) => {
  await toGame(page, 3);
  // The four strategies answer to 1 to 4; taking the AI's proposal for the rest has no digit.
  const keyed = page.locator('[data-screen="game"] button[data-key]');
  await expect(keyed).toHaveCount(4);
  expect(await page.getByTestId('adopt-ai').getAttribute('data-key')).toBeNull();
  for (let i = 0; i < (await keyed.count()); i++) {
    const key = await keyed.nth(i).getAttribute('data-key');
    expect(await badge(page, `[data-screen="game"] button[data-key="${key}"]`)).toBe(key);
  }
});

test('a button without a digit key shows none (K-14)', async ({ page }) => {
  await toGame(page, 3);
  const before = await page
    .getByTestId('help')
    .locator('summary')
    .evaluate((node) => getComputedStyle(node, '::before').content);
  expect(before).not.toMatch(/\d/);
});

test('the button that leads on is the primary one and stays at the lower edge (K-14)', async ({
  page,
}) => {
  await toGame(page, 3);
  // A choice has no button that leads on; the overview of the plan has one.
  await expect(page.locator('[data-screen="game"] [data-primary="true"]')).toHaveCount(0);
  await page.getByTestId('adopt-ai').click();
  await expect(page.locator('[data-stage="uebersicht"]')).toBeVisible();
  const row = page.locator('[data-screen="game"] .actions', {
    has: page.locator('[data-primary="true"]'),
  });
  await expect(row).toHaveCount(1);
  await expect(row).toHaveCSS('position', 'sticky');
  // With the card scrolled to its top the button is still in reach.
  await page.locator('.panel').evaluate((node) => (node.scrollTop = 0));
  await expect(page.getByTestId('launch')).toBeInViewport();
  // Enter triggers it.
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('launch')).toHaveCount(0);
});

test('phase 1: Enter does not walk away from a hint that is not decided (K-14)', async ({
  page,
}) => {
  await toGame(page, 1);
  await page.locator('[data-screen="game"] [data-guide-target]').click();
  await page.locator('[data-screen="game"] [data-guide-target]').click();
  await expect(page.locator('[data-view="clue"]')).toBeVisible();
  await expect(page.getByTestId('erk-back')).not.toHaveAttribute('data-primary', 'true');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="clue"]')).toBeVisible();
  // The digit decides, and the answer takes the place of the choice (P-103).
  await page.keyboard.press('1');
  await expect(page.getByTestId('erk-answer')).toBeVisible();
  await expect(page.locator('[data-view="clue"]')).toBeVisible();
});

test('phase 1: at a hint that is decided, the way back is the primary button (K-14)', async ({
  page,
}) => {
  await toGame(page, 1);
  await page.locator('[data-screen="game"] [data-guide-target]').click();
  await page.locator('[data-screen="game"] [data-guide-target]').click();
  await page.keyboard.press('1');
  await expect(page.getByTestId('erk-answer')).toBeVisible();
  await expect(page.getByTestId('erk-back')).toHaveAttribute('data-primary', 'true');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="clue"]')).toHaveCount(0);
  // Looking at it again shows the same: the answer, and the way back as the step that leads on.
  await page.locator('[data-testid^="erk-open-"]').first().click();
  await expect(page.getByTestId('erk-answer')).toBeVisible();
  await expect(page.getByTestId('erk-back')).toHaveAttribute('data-primary', 'true');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="clue"]')).toHaveCount(0);
});
