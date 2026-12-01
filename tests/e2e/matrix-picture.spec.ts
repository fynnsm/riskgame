import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { MatrixState } from '../../src/core/phases/matrix.ts';
import { matrixScore, reviewCards, trueCell } from '../../src/core/phases/matrix.ts';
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

const NEXT = { type: 'next' };

/** A field one step beside the true one, and one as far from it as the matrix allows. */
function fieldsFor(riskId: string) {
  const truth = trueCell(CONTENT.project, riskId);
  return {
    truth,
    near: { w: truth.w, a: truth.a === 'mittel' ? ('hoch' as const) : ('mittel' as const) },
    far: {
      w: truth.w === 'hoch' ? ('tief' as const) : ('hoch' as const),
      a: truth.a === 'hoch' ? ('tief' as const) : ('hoch' as const),
    },
  };
}

test('writes the number of its card on every crate and marks the one in play (K-05)', async ({
  page,
}) => {
  test.slow();
  const table = await toMatrix(page, (start) => {
    const [first, second] = stateOf(start).cards;
    if (!first || !second) throw new Error('the register has fewer than two cards');
    const placed = send(start, {
      type: 'place',
      riskId: first.riskId,
      ...fieldsFor(first.riskId).truth,
    });
    return send(send(placed, NEXT), { type: 'aim', riskId: second.riskId, w: 'hoch', a: 'hoch' });
  });
  const [first, second] = stateOf(table).cards;
  // Only cards that are set down, and the one being answered, have a crate.
  await expect(page.locator('.tour-marker[data-kind="crate"]')).toHaveCount(2);
  await expect(crate(page, first?.riskId ?? '')).toHaveText('1');
  await expect(crate(page, first?.riskId ?? '')).toHaveAttribute('data-state', 'decided');
  await expect(crate(page, second?.riskId ?? '')).toHaveText('2');
  await expect(crate(page, second?.riskId ?? '')).toHaveAttribute('data-state', 'current');
  await expect(page.locator('.tour-marker[data-state="current"]')).toHaveCount(1);
});

/** P-164: how hard a card set down on `cell` strains the slab: one level per step, at most three. */
function strainLevel(riskId: string, cell: { w: string; a: string }): number {
  const order = ['tief', 'mittel', 'hoch'];
  const truth = trueCell(CONTENT.project, riskId);
  const steps =
    Math.abs(order.indexOf(truth.w) - order.indexOf(cell.w)) +
    Math.abs(order.indexOf(truth.a) - order.indexOf(cell.a));
  return Math.min(3, steps);
}

test('says in the picture how the slab takes the card just set down (K-06)', async ({ page }) => {
  test.slow();
  const table = await toMatrix(page, (start) => {
    const first = stateOf(start).cards[0];
    if (!first) throw new Error('the register is empty');
    return send(start, { type: 'place', riskId: first.riskId, ...fieldsFor(first.riskId).far });
  });
  await expect(page.getByTestId('matrix-strain')).toBeVisible();
  // Which card comes first depends on the register; the strain follows from how far off it is.
  const first = stateOf(table).cards[0]?.riskId ?? '';
  const level = strainLevel(first, fieldsFor(first).far);
  expect(level).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId('matrix-strain')).toHaveAttribute('data-level', String(level));
  const note = label(page, 'note:strain');
  await expect(note).toHaveAttribute('data-state', String(level));
  await expect(note).toHaveText(level === 3 ? /^Starke Schieflage: / : /^Deutliche Schieflage: /);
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
    current = send(send(current, { type: 'accept', riskId: card.riskId }), NEXT);
  }
  return send(current, { type: 'pickRanked' });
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

test('lets a wrongly placed crate slide to its true field with the next card (P-154, K-07)', async ({
  page,
}) => {
  test.slow();
  // The first card stands rightly; the second was just set down one field beside its own.
  const table = await toMatrix(page, (start) => {
    const [first, second] = stateOf(start).cards;
    if (!first || !second) throw new Error('the register has fewer than two cards');
    const placed = send(start, {
      type: 'place',
      riskId: first.riskId,
      ...fieldsFor(first.riskId).truth,
    });
    return send(send(placed, NEXT), {
      type: 'place',
      riskId: second.riskId,
      ...fieldsFor(second.riskId).near,
    });
  });
  const [right, wrong] = stateOf(table).cards;
  if (!right || !wrong) throw new Error('the register has fewer than two cards');
  await expect(page.getByTestId('matrix-answer')).toHaveAttribute('data-verdict', 'knapp');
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

  await page.getByTestId('matrix-next').click();
  await expect(page.getByTestId('matrix-card')).toBeVisible();
  await expect
    .poll(async () => {
      const now = await place(wrong.riskId);
      return Math.hypot(now.x - wrongBefore.x, now.y - wrongBefore.y);
    })
    .toBeGreaterThan(20);
  // What was right stays where it was, apart from the slab coming to rest.
  const rightAfter = await place(right.riskId);
  expect(Math.hypot(rightAfter.x - rightBefore.x, rightAfter.y - rightBefore.y)).toBeLessThan(12);
  // The next card is open: the fields are offered again, and the crates keep their numbers.
  await expect(page.locator('.tour-marker[data-kind="field"]')).toHaveCount(9);
  await expect(crate(page, wrong.riskId)).toHaveText(/^\d+/);
});
