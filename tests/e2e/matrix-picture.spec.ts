import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { MatrixState } from '../../src/core/phases/matrix.ts';
import { matrixScore, reviewCards } from '../../src/core/phases/matrix.ts';
import { openWith } from './support/progress.ts';
import type { Table } from './support/project.ts';
import { CONTENT, open, progressWith, projectAfter, send } from './support/project.ts';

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

/** Takes over every proposal of the AI and picks the top cards: one click before the review. */
function beforeReview(table: Table): Table {
  let current = table;
  for (const card of stateOf(table).cards) {
    current = send(current, { type: 'place', riskId: card.riskId, w: card.ai.w, a: card.ai.a });
  }
  return send(send(current, { type: 'rank' }), { type: 'pickRanked' });
}

test('says for every card where it was put and where it belongs (P-158, K-07)', async ({
  page,
}) => {
  let table = open(projectAfter(1));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  table = beforeReview(table);
  await openWith(page, '/?renderer=none', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  const before = Number(await page.getByTestId('gauge-zeit').getAttribute('data-value'));
  await page.getByTestId('next').click();
  await expect(page.locator('[data-matrix-stage="review"]')).toBeVisible();

  const after = send(table, { type: 'finish' });
  const review = reviewCards(stateOf(after), CONTENT.project);
  expect(review.some((r) => r.verdict !== 'richtig')).toBe(true);
  expect(review.some((r) => r.verdict === 'richtig')).toBe(true);
  for (const card of review) {
    const line = page.getByTestId(`matrix-truth-${card.riskId}`);
    await expect(line).toHaveAttribute('data-yours', `${card.yours.w}-${card.yours.a}`);
    await expect(line).toHaveAttribute('data-truth', `${card.truth.w}-${card.truth.a}`);
    if (card.verdict === 'richtig') await expect(line).toContainText('Deine Einstufung stimmt');
    else {
      await expect(line).toContainText('Deine Einstufung: Wahrscheinlichkeit');
      await expect(line).toContainText('→ richtig wäre: Wahrscheinlichkeit');
    }
  }
  // The points are those the rules counted; showing the truth costs nothing.
  const score = matrixScore(stateOf(after), CONTENT.project);
  await expect(page.getByTestId('matrix-points')).toHaveAttribute(
    'data-points',
    String(score.points),
  );
  await expect(page.getByTestId('gauge-zeit')).toHaveAttribute('data-value', String(before));
});

test('lets a wrongly placed crate slide to its true field in the picture (P-158, K-07)', async ({
  page,
}) => {
  test.slow();
  const table = await toMatrix(page, beforeReview);
  const review = reviewCards(stateOf(send(table, { type: 'finish' })), CONTENT.project);
  const wrong =
    review.find((r) => r.verdict === 'daneben') ?? review.find((r) => r.verdict !== 'richtig');
  const right = review.find((r) => r.verdict === 'richtig');
  if (!wrong || !right) throw new Error('the draw has no wrong and no right card');
  const place = async (riskId: string) => {
    const box = await crate(page, riskId).boundingBox();
    return { x: Math.round(box?.x ?? 0), y: Math.round(box?.y ?? 0) };
  };
  // The camera comes to rest before anything is measured.
  let last = await place(right.riskId);
  await expect
    .poll(async () => {
      const now = await place(right.riskId);
      const still = now.x === last.x && now.y === last.y;
      last = now;
      return still;
    })
    .toBe(true);
  const wrongBefore = await place(wrong.riskId);
  const rightBefore = await place(right.riskId);

  await page.getByTestId('next').click();
  await expect(page.locator('[data-matrix-stage="review"]')).toBeVisible();
  await expect
    .poll(async () => {
      const now = await place(wrong.riskId);
      return Math.hypot(now.x - wrongBefore.x, now.y - wrongBefore.y);
    })
    .toBeGreaterThan(20);
  // What was right stays where it was.
  const rightAfter = await place(right.riskId);
  expect(Math.hypot(rightAfter.x - rightBefore.x, rightAfter.y - rightBefore.y)).toBeLessThan(8);
  await expect(page.getByTestId(`matrix-truth-${wrong.riskId}`)).toContainText('richtig wäre');
  // No field can be picked any more, and the crates keep their numbers.
  await expect(page.locator('.tour-marker[data-kind="field"]')).toHaveCount(0);
  await expect(crate(page, wrong.riskId)).toHaveText(/^\d+/);
});
