import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { MatrixState } from '../../src/core/phases/matrix.ts';
import { openWith } from './support/progress.ts';
import type { Table } from './support/project.ts';
import { open, progressWith, projectAfter, send } from './support/project.ts';

/** K-05 to K-07: the matrix of phase 2 explains itself in the picture. */

const label = (page: Page, id: string) => page.locator(`.site-label[data-marker="${id}"]`);
const crate = (page: Page, riskId: string) =>
  page.locator(`.tour-marker[data-marker="crate:${riskId}"]`);

async function toMatrix(page: Page, change: (table: Table) => Table = (t) => t): Promise<Table> {
  let table = open(projectAfter(1));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  table = change(table);
  await openWith(page, '/?quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  await expect(page.locator('#app')).toHaveAttribute('data-site', 'true');
  return table;
}

const stateOf = (table: Table) => table.run.game as MatrixState;

test('names both edges of the slab and their three steps in the picture (K-05)', async ({
  page,
}) => {
  test.slow();
  await toMatrix(page);
  await expect(label(page, 'axis:w')).toHaveText('Wahrscheinlichkeit');
  await expect(label(page, 'axis:a')).toHaveText('Auswirkung');
  for (const axis of ['w', 'a']) {
    await expect(label(page, `tick:${axis}:0`)).toHaveText('tief');
    await expect(label(page, `tick:${axis}:1`)).toHaveText('mittel');
    await expect(label(page, `tick:${axis}:2`)).toHaveText('hoch');
  }
  // Words only: nothing of it can be picked, and none of it is a button.
  await expect(page.locator('button.site-label')).toHaveCount(0);
  // Low to high runs away from the corner both axes share.
  const low = await label(page, 'tick:a:0').boundingBox();
  const high = await label(page, 'tick:a:2').boundingBox();
  expect(high?.x ?? 0).toBeGreaterThan(low?.x ?? 0);
});

test('writes the number of its card on every crate and marks the one in view (K-05)', async ({
  page,
}) => {
  test.slow();
  const table = await toMatrix(page);
  const { cards, focus } = stateOf(table);
  for (const [index, card] of cards.entries()) {
    await expect(crate(page, card.riskId)).toHaveText(String(index + 1));
  }
  await expect(crate(page, focus ?? '')).toHaveAttribute('data-state', 'current');
  await expect(page.locator('.tour-marker[data-state="current"]')).toHaveCount(1);
  // Another card comes into view: the mark moves with it.
  const other = cards.find((card) => card.riskId !== focus);
  await page.getByTestId('matrix-next-card').click();
  await expect(page.getByTestId('matrix-card')).toHaveAttribute('data-risk', other?.riskId ?? '');
  await expect(crate(page, other?.riskId ?? '')).toHaveAttribute('data-state', 'current');
  await expect(crate(page, focus ?? '')).toHaveAttribute('data-state', 'open');
});

test('says in the picture what the card says about the whole matrix (K-06)', async ({ page }) => {
  test.slow();
  await toMatrix(page);
  const level = await page.getByTestId('matrix-strain').getAttribute('data-level');
  const note = label(page, 'note:strain');
  await expect(note).toHaveAttribute('data-state', level ?? '');
  await expect(note).toHaveText(/^(Alles stimmig|Leichte|Deutliche|Starke)/);
  await expect(page.getByTestId('matrix-strain')).toBeVisible();
  // It stays inside the window, on a phone as well.
  const box = await note.boundingBox();
  const width = page.viewportSize()?.width ?? 0;
  expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
});
