import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { BALANCE } from '../../src/core/balance.ts';
import { trueCell } from '../../src/core/phases/matrix.ts';
import { addEntry } from '../../src/core/project/register.ts';
import {
  answer,
  card,
  game,
  next,
  onward,
  openRisk,
  rate,
  screen,
  sortMatrix,
} from './support/phase-matrix.ts';
import { openWith, STORAGE_KEY } from './support/progress.ts';
import { CONTENT, progressWith, projectAfter, withCheckpoint } from './support/project.ts';

/** Phase 2, «Risikomatrix» (P-150 ff.), played in the text mode of the project. */
const PROJECT = '/?renderer=none';
const B = BALANCE.project.phases.matrix;

const zeit = async (page: Page) =>
  Number(await page.getByTestId('gauge-zeit').getAttribute('data-value'));

/** Opens a project that has passed phase 1 and walks to the game of phase 2. */
async function toGame(page: Page, save = projectAfter(1)): Promise<void> {
  await openWith(page, PROJECT, progressWith(save));
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'briefing')).toBeVisible();
  await next(page);
  for (let i = 0; i < (CONTENT.phases[1]?.theorie.length ?? 0); i++) {
    await expect(screen(page, 'theory')).toBeVisible();
    await next(page);
  }
  await expect(game(page, 'sort')).toBeVisible();
}

/** The risks of the stored register, and the first of them the AI rates wrongly. */
function registerOf(save = projectAfter(1)) {
  const ids = save.checkpoint.register.entries.map((e) => e.riskId);
  const wrong = ids.find((riskId) => {
    const risk = CONTENT.project.risiken.find((r) => r.id === riskId);
    const truth = trueCell(CONTENT.project, riskId);
    return (
      risk?.aiSchaetzung.wahrscheinlichkeit !== truth.w || risk.aiSchaetzung.auswirkung !== truth.a
    );
  });
  if (!wrong) throw new Error('The AI is right about every drawn risk');
  return { ids, wrong };
}

/** A field that is as far from the true one as the matrix allows on both axes. */
function farFrom(riskId: string) {
  const truth = trueCell(CONTENT.project, riskId);
  return {
    truth,
    far: {
      w: truth.w === 'hoch' ? ('tief' as const) : ('hoch' as const),
      a: truth.a === 'hoch' ? ('tief' as const) : ('hoch' as const),
    },
  };
}

/** P-164: how hard a card set down on `cell` strains the slab: one level per step, at most three. */
function strainLevel(riskId: string, cell: { w: string; a: string }): number {
  const order = ['tief', 'mittel', 'hoch'];
  const truth = trueCell(CONTENT.project, riskId);
  const steps =
    Math.abs(order.indexOf(truth.w) - order.indexOf(cell.w)) +
    Math.abs(order.indexOf(truth.a) - order.indexOf(cell.a));
  return Math.min(3, steps);
}

const facts = (riskId: string) =>
  (
    CONTENT.phases[1]?.spiel as {
      tatsachen?: { risiko: string; wahrscheinlichkeit: string; auswirkung: string }[];
    }
  ).tatsachen?.find((f) => f.risiko === riskId);

test('shows one card with what is known about it, and an empty matrix (P-151)', async ({
  page,
}) => {
  const { ids } = registerOf();
  await toGame(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Risikomatrix');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByTestId('game-name')).toContainText(`Karte 1 von ${ids.length}`);
  await expect(page.locator('.phase-matrix-chip')).toHaveCount(0);
  await expect(page.getByTestId('matrix-checks')).toHaveAttribute(
    'data-left',
    String(B.teamChecks),
  );
  const first = CONTENT.project.risiken.find((r) => r.id === ids[0]);
  await expect(card(page)).toHaveAttribute('data-risk', ids[0] ?? '');
  await expect(card(page)).toContainText(first?.titel ?? '');
  const known = facts(ids[0] ?? '');
  expect(known).toBeDefined();
  await expect(page.getByTestId('matrix-facts')).toContainText(known?.wahrscheinlichkeit ?? '');
  await expect(page.getByTestId('matrix-facts')).toContainText(known?.auswirkung ?? '');
  await expect(page.getByTestId('matrix-ai')).toContainText(first?.aiSchaetzung.begruendung ?? '');
  // Nothing can be set down before both questions are answered, and nothing skipped.
  await expect(page.getByTestId('matrix-place')).toBeDisabled();
  await expect(page.getByTestId('next')).toHaveCount(0);
  await expect(page.getByTestId('matrix-next')).toHaveCount(0);
});

test('takes two answers, sets the card down and says at once what was wrong (P-152, P-154, P-164)', async ({
  page,
}) => {
  const { ids } = registerOf();
  const riskId = ids[0] ?? '';
  const { truth, far } = farFrom(riskId);
  await toGame(page);
  const stabilityBefore = Number(
    await page.getByTestId('gauge-stabilitaet').getAttribute('data-value'),
  );
  await page.getByTestId(`matrix-w-${truth.w}`).click();
  await expect(page.getByTestId(`matrix-w-${truth.w}`)).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('matrix-place')).toBeDisabled();
  // An answer can be changed until the card is set down.
  await page.getByTestId(`matrix-w-${far.w}`).click();
  await expect(page.getByTestId(`matrix-w-${truth.w}`)).toHaveAttribute('aria-pressed', 'false');
  await page.getByTestId(`matrix-a-${far.a}`).click();
  await expect(page.getByTestId(`matrix-cell-${far.w}-${far.a}`)).toHaveAttribute(
    'data-count',
    '1',
  );
  await page.getByTestId('matrix-place').click();

  await expect(answer(page)).toHaveAttribute('data-verdict', 'daneben');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falsch eingestuft');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByTestId('matrix-truth')).toHaveAttribute(
    'data-truth',
    `${truth.w}-${truth.a}`,
  );
  await expect(answer(page)).toContainText('Deine Einstufung:');
  // Which card comes first depends on the register; the strain follows from how far off it is.
  expect(strainLevel(riskId, far)).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId('matrix-strain')).toHaveAttribute(
    'data-level',
    String(strainLevel(riskId, far)),
  );
  await expect(page.getByTestId('matrix-card-points')).toContainText('0 von 2');
  // P-164: the tilt takes stability, and the answer says how much.
  const cost = B.strainCost[strainLevel(riskId, far) - 1] ?? 0;
  await expect(page.getByTestId('matrix-strain-cost')).toHaveAttribute('data-cost', String(cost));
  await expect(page.getByTestId('matrix-strain-cost')).toHaveText(`Stabilität −${cost}.`);
  await expect(page.getByTestId('gauge-stabilitaet')).toHaveAttribute(
    'data-value',
    String(stabilityBefore - cost),
  );
  // While the answer is on show the card stands where it was put.
  await expect(page.getByTestId(`matrix-cell-${far.w}-${far.a}`)).toHaveAttribute(
    'data-count',
    '1',
  );
  // The questions are gone: the card is set down for good.
  await expect(page.getByTestId('matrix-place')).toHaveCount(0);

  await onward(page);
  await expect(card(page)).toHaveAttribute('data-risk', ids[1] ?? '');
  await expect(page.getByTestId('game-name')).toContainText(`Karte 2 von ${ids.length}`);
  // With the next card the first one lies on its true field.
  await expect(page.getByTestId(`matrix-cell-${truth.w}-${truth.a}`)).toHaveAttribute(
    'data-count',
    '1',
  );
  await page.getByTestId('register-open').click();
  // Rated by the player alone: the register does not call that taken over from the AI.
  await expect(screen(page, 'register')).toContainText('selbst eingestuft');
  await expect(screen(page, 'register')).not.toContainText('ungeprüft von der AI übernommen');
});

test('leaves the matrix at rest for a card that is rated rightly (P-154, P-164)', async ({
  page,
}) => {
  await toGame(page);
  await rate(page, 'truth');
  await expect(answer(page)).toHaveAttribute('data-verdict', 'richtig');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Richtig eingestuft');
  await expect(page.getByTestId('matrix-strain')).toHaveAttribute('data-level', '0');
  await expect(page.getByTestId('matrix-card-points')).toContainText('2 von 2');
  await expect(answer(page)).not.toContainText('Deine Einstufung:');
  await expect(page.locator('.tour-marker')).toHaveCount(0);
});

test('lets the team check a card: true field, time gone, entry marked (P-153, P-154)', async ({
  page,
}) => {
  const { ids, wrong } = registerOf();
  await toGame(page);
  for (const riskId of ids.slice(0, ids.indexOf(wrong))) {
    expect(await rate(page, 'truth')).toBe(riskId);
    await onward(page);
  }
  await expect(card(page)).toHaveAttribute('data-risk', wrong);
  const before = await zeit(page);
  await rate(page, 'team');

  const truth = trueCell(CONTENT.project, wrong);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Im Team geprüft');
  await expect(answer(page)).toHaveAttribute('data-checked', 'true');
  const statement = CONTENT.phases[1]?.spiel as {
    teamAussagen?: { risiko: string; text: string }[];
  };
  const text = statement.teamAussagen?.find((s) => s.risiko === wrong)?.text ?? '';
  expect(text).not.toBe('');
  await expect(page.getByTestId('matrix-team')).toContainText(text);
  await expect(page.getByTestId('matrix-truth')).toHaveAttribute(
    'data-truth',
    `${truth.w}-${truth.a}`,
  );
  await expect(answer(page)).toContainText('Der Vorschlag der AI war falsch.');
  await expect(page.getByTestId(`matrix-chip-${wrong}`)).toContainClass('phase-matrix-chip-judged');
  expect(await zeit(page)).toBe(before - B.checkCostTime);

  await page.getByTestId('register-open').click();
  await expect(screen(page, 'register')).toContainText('im Team geprüft');
  await page.getByTestId('register-close').click();
  await expect(game(page, 'sort')).toBeVisible();
  if (await onward(page)) {
    await expect(page.getByTestId('matrix-checks')).toHaveAttribute(
      'data-left',
      String(B.teamChecks - 1),
    );
    await expect(page.getByTestId(`matrix-chip-${wrong}`)).toContainClass(
      'phase-matrix-chip-checked',
    );
  }
});

test('allows only as many checks as the balance gives (P-153)', async ({ page }) => {
  await toGame(page);
  for (let i = 0; i < B.teamChecks; i++) {
    await rate(page, 'team');
    await onward(page);
  }
  await expect(page.getByTestId('matrix-checks')).toHaveAttribute('data-left', '0');
  await expect(page.getByTestId('matrix-check')).toBeDisabled();
  await expect(page.getByTestId('matrix-accept')).toBeEnabled();
});

test('plays the whole game with ratings of one’s own and gets full points (P-152 to P-158)', async ({
  page,
}) => {
  const { ids } = registerOf();
  await toGame(page);
  await sortMatrix(page, 'truth');

  // Exactly five cards can be picked; the sixth is locked until one is given back.
  const required = Math.min(BALANCE.project.topRisks, ids.length);
  await expect(page.getByTestId('next')).toBeDisabled();
  await page.getByTestId('matrix-ranked').click();
  await expect(page.getByTestId('matrix-picked')).toHaveAttribute('data-count', String(required));
  const pressed = page.locator('.phase-matrix-pick[aria-pressed="true"]');
  await expect(pressed).toHaveCount(required);
  await expect(page.locator('.phase-matrix-pick[aria-pressed="false"]').first()).toBeDisabled();
  await pressed.first().click();
  await expect(page.getByTestId('matrix-picked')).toHaveAttribute(
    'data-count',
    String(required - 1),
  );
  await expect(page.getByTestId('next')).toBeDisabled();
  await page.getByTestId('matrix-ranked').click();
  await next(page);

  await expect(game(page, 'review')).toBeVisible();
  const max = ids.length * B.points.exact + required * B.points.top;
  await expect(page.getByTestId('matrix-points')).toHaveAttribute('data-points', String(max));
  await expect(page.getByTestId('matrix-points')).toHaveAttribute('data-max', String(max));
  await expect(page.getByTestId('matrix-review').locator('li')).toHaveCount(ids.length);
  await expect(page.locator('[data-verdict="richtig"]')).toHaveCount(ids.length);

  // The register carries the result on: five marked as the most important.
  await page.getByTestId('register-open').click();
  await expect(screen(page, 'register').getByText('unter den wichtigsten')).toHaveCount(required);
  await page.getByTestId('register-close').click();
  await next(page);
  await expect(screen(page, 'situation')).toBeVisible();
});

test('shows where blind trust in the AI went wrong (P-154, P-158)', async ({ page }) => {
  const { wrong } = registerOf();
  await toGame(page);
  const before = await zeit(page);
  await sortMatrix(page, 'ai');
  expect(await zeit(page)).toBe(before);
  await page.getByTestId('matrix-ranked').click();
  await next(page);
  await expect(game(page, 'review')).toBeVisible();
  const item = page.locator(`[data-risk="${wrong}"]`);
  await expect(item).not.toHaveAttribute('data-verdict', 'richtig');
  await expect(item).toContainText('Der Vorschlag der AI war falsch.');
  const points = Number(await page.getByTestId('matrix-points').getAttribute('data-points'));
  const max = Number(await page.getByTestId('matrix-points').getAttribute('data-max'));
  expect(points).toBeLessThan(max);
  await page.getByTestId('register-open').click();
  await expect(screen(page, 'register')).toContainText('ungeprüft von der AI übernommen');
});

test('finds an apparent risk out once it is set down; it cannot be picked (P-153, P-156)', async ({
  page,
}) => {
  const base = projectAfter(1);
  const apparent = CONTENT.project.risiken.find((r) => r.art === 'schein');
  if (apparent?.art !== 'schein') throw new Error('The project has no apparent risk');
  const save = withCheckpoint(base, {
    register: addEntry(base.checkpoint.register, {
      riskId: apparent.id,
      origin: 'erkundung',
      phase: 1,
    }),
  });
  await toGame(page, save);
  // The apparent risk is the last card; it looks like any other.
  for (let guard = 0; (await openRisk(page)) !== apparent.id; guard++) {
    if (guard > 40) throw new Error('the apparent risk never comes up');
    await rate(page, 'truth');
    await onward(page);
  }
  await expect(page.getByTestId('matrix-facts')).toBeVisible();
  await rate(page, 'team');
  await expect(answer(page)).toContainText('Das ist kein Risiko');
  await expect(answer(page)).toContainText(apparent.erklaerung);
  await expect(page.getByTestId('matrix-truth')).toHaveAttribute('data-truth', 'tief-tief');
  await sortMatrix(page, 'truth');
  await expect(page.getByTestId(`matrix-pick-${apparent.id}`)).toBeDisabled();
});

test('returns to the same card, answers and verdict after a reload (P-51)', async ({ page }) => {
  const { ids } = registerOf();
  await toGame(page);
  await rate(page, 'ai');
  await onward(page);
  await page.getByTestId('matrix-w-hoch').click();
  const reopen = async () => {
    await page.reload();
    await page.getByTestId('project-begin').click();
    await expect(game(page, 'sort')).toBeVisible();
  };
  await reopen();
  await expect(card(page)).toHaveAttribute('data-risk', ids[1] ?? '');
  await expect(page.getByTestId('matrix-w-hoch')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('matrix-place')).toBeDisabled();

  await rate(page, 'team');
  const before = await zeit(page);
  await reopen();
  await expect(answer(page)).toHaveAttribute('data-risk', ids[1] ?? '');
  await expect(answer(page)).toHaveAttribute('data-checked', 'true');
  expect(await zeit(page)).toBe(before);
  const stored = await page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { project: { inputs: { type: string }[] } }).project : null;
  }, STORAGE_KEY);
  expect(stored?.inputs.map((i) => i.type).slice(-4)).toEqual(['accept', 'next', 'aim', 'check']);
});

test('is playable by keyboard alone (N-104)', async ({ page }) => {
  const { ids } = registerOf();
  await toGame(page);
  // 1 to 3 answer the open question, first the probability; Enter sets the card down and
  // then brings the next one.
  for (let i = 0; i < ids.length; i++) {
    await expect(card(page)).toHaveAttribute('data-risk', ids[i] ?? '');
    await page.keyboard.press('2');
    await expect(page.getByTestId('matrix-w-mittel')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('3');
    await expect(page.getByTestId('matrix-a-hoch')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Enter');
    await expect(answer(page)).toHaveAttribute('data-risk', ids[i] ?? '');
    await page.keyboard.press('Enter');
  }
  await expect(game(page, 'top')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await page.keyboard.press('1');
  await expect(page.getByTestId('matrix-picked')).not.toHaveAttribute('data-count', '0');
  await page.keyboard.press('Enter');
  await expect(game(page, 'review')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(screen(page, 'situation')).toBeVisible();
});

test('has the team check a card with the key 4 (N-104, P-153)', async ({ page }) => {
  await toGame(page);
  await page.keyboard.press('4');
  await expect(answer(page)).toHaveAttribute('data-checked', 'true');
});

test('fits the questions and the matrix into the width of the window (N-101)', async ({ page }) => {
  await toGame(page);
  const width = page.viewportSize()?.width ?? 0;
  const box = await page.getByTestId('matrix-table').boundingBox();
  expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  expect(
    await page.evaluate(() => {
      const panel = document.querySelector('.panel');
      return panel ? panel.scrollWidth <= panel.clientWidth : false;
    }),
  ).toBe(true);
  // Every answer is large enough to hit with a finger.
  const answers = await page.locator('.phase-matrix-answer').all();
  expect(answers).toHaveLength(6);
  for (const node of answers) {
    const size = await node.boundingBox();
    expect(Math.round(size?.height ?? 0)).toBeGreaterThanOrEqual(44);
    expect(Math.round(size?.width ?? 0)).toBeGreaterThanOrEqual(44);
  }
});

test('stays where the player scrolled to while a card is being answered', async ({ page }) => {
  await toGame(page);
  const panel = page.locator('.panel');
  // Make sure there is something to scroll: the questions come after the card and its facts.
  await page.setViewportSize({ width: page.viewportSize()?.width ?? 390, height: 500 });
  await page.getByTestId('matrix-a-mittel').scrollIntoViewIfNeeded();
  const before = await panel.evaluate((node) => node.scrollTop);
  expect(before).toBeGreaterThan(0);
  await page.getByTestId('matrix-a-mittel').click();
  await expect(page.getByTestId('matrix-a-mittel')).toHaveAttribute('aria-pressed', 'true');
  const after = await panel.evaluate((node) => ({
    top: node.scrollTop,
    most: node.scrollHeight - node.clientHeight,
  }));
  expect(after.top).toBe(Math.min(before, after.most));
  // The answer to the card and the next card start at the top again.
  await page.getByTestId('matrix-w-mittel').click();
  await page.getByTestId('matrix-place').click();
  await expect(answer(page)).toBeVisible();
  expect(await panel.evaluate((node) => node.scrollTop)).toBe(0);
});

test('a card on its true field costs no stability; wrong ones bring the tower down (P-164, P-22)', async ({
  page,
}) => {
  // The weakest tower a phase can start with: two cards far off are enough.
  const floor = BALANCE.project.phaseStartFloor;
  const weak = withCheckpoint(projectAfter(1), {
    gauges: { budget: 60, zeit: 60, stabilitaet: floor },
  });
  await toGame(page, weak);
  const stability = page.getByTestId('gauge-stabilitaet');
  await expect(stability).toHaveAttribute('data-value', String(floor));
  await rate(page, 'truth');
  await expect(page.getByTestId('matrix-strain-cost')).toHaveCount(0);
  await expect(stability).toHaveAttribute('data-value', String(floor));
  await onward(page);

  let left = floor;
  for (let guard = 0; left > 0; guard++) {
    if (guard > 12) throw new Error('the tower does not come down');
    const riskId = await openRisk(page);
    const { far } = farFrom(riskId);
    left -= B.strainCost[strainLevel(riskId, far) - 1] ?? 0;
    await page.getByTestId(`matrix-w-${far.w}`).click();
    await page.getByTestId(`matrix-a-${far.a}`).click();
    await page.getByTestId('matrix-place').click();
    if (left > 0) {
      await expect(stability).toHaveAttribute('data-value', String(left));
      await onward(page);
    }
  }
  await expect(screen(page, 'phase-result')).toHaveAttribute('data-outcome', 'collapsed');
  await expect(stability).toHaveAttribute('data-value', '0');
  // The phase starts again, with the tower as it was at its start.
  await next(page);
  await expect(screen(page, 'briefing')).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '2');
  await expect(stability).toHaveAttribute('data-value', String(floor));
});
