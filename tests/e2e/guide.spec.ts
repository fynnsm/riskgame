import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { openWith } from './support/progress.ts';
import type { Table } from './support/project.ts';
import { open, progressWith, projectAfter, send } from './support/project.ts';

/**
 * K-01, K-02: every game opens with a guided first move instead of a block of rules. The
 * guide names the move and the goal and marks what to tap; after the first move it is gone.
 * The rules stay behind «Hilfe».
 */

const TEXT = '/?renderer=none';
const guide = (page: Page) => page.getByTestId('guide');
const target = (page: Page) => page.locator('[data-screen="game"] [data-guide-target]');
const helpFold = (page: Page) => page.getByTestId('help');

/** Opens a project whose phase `phaseNr` stands at the first screen of its game. */
async function toGame(page: Page, phaseNr: number, url = TEXT): Promise<Table> {
  let table = open(projectAfter(phaseNr - 1));
  for (let guard = 0; table.run.stage !== 'game'; guard++) {
    if (guard > 50) throw new Error('phase does not reach its game');
    table = send(table, { type: 'continue' });
  }
  await openWith(page, url, progressWith(table.save));
  await page.getByTestId('project-begin').click();
  await expect(page.locator('[data-screen="game"]')).toBeVisible();
  return table;
}

async function expectGuided(page: Page): Promise<void> {
  await expect(guide(page)).toBeVisible();
  // One sentence that says what to do, and the goal.
  await expect(guide(page).locator('.guide-hint')).not.toBeEmpty();
  await expect(guide(page).locator('.guide-goal')).toContainText('Ziel:');
  await expect(target(page).first()).toBeVisible();
}

async function expectHelp(page: Page): Promise<void> {
  const summary = helpFold(page).locator('summary');
  await expect(summary).toHaveText('Hilfe');
  await expect(helpFold(page).locator('p').first()).toBeHidden();
  // K-02: the fold opens by keyboard as well.
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(helpFold(page).locator('p').first()).toBeVisible();
}

test('phase 1 leads to the first clue and lets go once it is examined (K-01, K-02)', async ({
  page,
}) => {
  await toGame(page, 1);
  await expectGuided(page);
  await expectHelp(page);
  await target(page).click();
  // On the page of the place the guide points at the clue itself.
  await expectGuided(page);
  await target(page).click();
  await expect(page.locator('[data-view="clue"]')).toBeVisible();
  await expect(guide(page)).toHaveCount(0);
  await page.getByTestId('erk-back').click();
  await expect(guide(page)).toHaveCount(0);
  await expect(target(page)).toHaveCount(0);
});

test('phase 2 leads to the first field of the matrix (K-01, K-02)', async ({ page }) => {
  await toGame(page, 2);
  await expect(guide(page)).toBeVisible();
  await expect(page.locator('.phase-matrix-guided')).toHaveCount(1);
  await expectHelp(page);
  await page.getByTestId('matrix-accept').click();
  await expect(guide(page)).toHaveCount(0);
  await expect(page.locator('.phase-matrix-guided')).toHaveCount(0);
  await expect(helpFold(page)).toHaveCount(1);
});

test('phase 3 leads to the choice of plan and to the first strategy (K-01, K-02)', async ({
  page,
}) => {
  await toGame(page, 3);
  await expectGuided(page);
  await expectHelp(page);
  await page.getByTestId('own-plan').click();
  await expectGuided(page);
  await page.getByTestId('strategy-akzeptieren').click();
  await expect(guide(page)).toHaveCount(0);
  await expect(target(page)).toHaveCount(0);
});

test('phase 4 leads to the first report and lets go once it is checked (K-01, K-02)', async ({
  page,
}) => {
  await toGame(page, 4);
  await expectGuided(page);
  await expect(target(page)).toHaveAttribute('data-testid', 'check-1');
  await expectHelp(page);
  await target(page).click();
  await expect(guide(page)).toHaveCount(0);
  await expect(target(page)).toHaveCount(0);
});

test('phase 5 leads into the file and to the first verdict (K-01, K-02)', async ({ page }) => {
  await toGame(page, 5);
  await expectGuided(page);
  await expectHelp(page);
  await page.getByTestId('next').click();
  await expectGuided(page);
  await page.getByTestId('verdict-in_ordnung').click();
  await page.getByTestId('next').click();
  await expect(page.locator('[data-stage="evidence"]')).toBeVisible();
  await expect(guide(page)).toHaveCount(0);
});

test('marks the first place in the picture, and only before the first move (K-01)', async ({
  page,
}) => {
  await toGame(page, 4, '/');
  const marked = page.locator('.tour-marker.guide-target');
  await expect(marked).toHaveCount(1);
  await expect(marked).toHaveText('1');
  await page.getByTestId('check-1').click();
  await expect(marked).toHaveCount(0);
});

test('calls a strategy by its name where it is a building part in the picture (K-04)', async ({
  page,
}) => {
  await toGame(page, 3, '/');
  await page.getByTestId('own-plan').click();
  await expect(page.locator('.strategy-name')).toHaveText([
    'Vermeiden',
    'Vermindern',
    'Übertragen',
    'Akzeptieren',
  ]);
});

test('calls a report by its source where it is a sign in the picture (K-04)', async ({ page }) => {
  await toGame(page, 4, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/^Risiken überwachen: Woche 1/);
  await expect(page.locator('.phase-leitstand-source').first()).toHaveText(
    /^Meldung 1: (Kennzahl|Warnung der AI|Hinweis aus dem Team)$/,
  );
});

test('calls the check «Nachprüfen» where it is a knock in the picture (K-04)', async ({ page }) => {
  await toGame(page, 5, '/');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Untersuchung');
  await page.getByTestId('next').click();
  await expect(page.getByTestId('check')).toHaveText(/^Nachprüfen/);
});
