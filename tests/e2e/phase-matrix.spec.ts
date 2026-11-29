import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { BALANCE } from '../../src/core/balance.ts';
import { trueCell } from '../../src/core/phases/matrix.ts';
import { addEntry } from '../../src/core/project/register.ts';
import { card, game, next, screen, sortMatrix } from './support/phase-matrix.ts';
import { openWith, STORAGE_KEY } from './support/progress.ts';
import { CONTENT, progressWith, projectAfter, withCheckpoint } from './support/project.ts';

/** Phase 2, «Sortierpuzzle» (P-150 ff.), played in the text mode of the project. */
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

test('shows every card of the register where the AI put it (P-151)', async ({ page }) => {
  const { ids } = registerOf();
  await toGame(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Risikomatrix');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.locator('.phase-matrix-chip')).toHaveCount(ids.length);
  await expect(page.locator('.phase-matrix-chip-open')).toHaveCount(ids.length);
  await expect(page.getByTestId('matrix-decided')).toHaveAttribute('data-open', String(ids.length));
  await expect(page.getByTestId('matrix-checks')).toHaveAttribute(
    'data-left',
    String(B.teamChecks),
  );
  // The first card is in view, on the field the AI proposed.
  const first = CONTENT.project.risiken.find((r) => r.id === ids[0]);
  await expect(card(page)).toHaveAttribute('data-risk', ids[0] ?? '');
  await expect(card(page)).toContainText(first?.titel ?? '');
  await expect(card(page)).toContainText(first?.aiSchaetzung.begruendung ?? '');
  const ai = first?.aiSchaetzung;
  await expect(
    page.getByTestId(`matrix-cell-${ai?.wahrscheinlichkeit}-${ai?.auswirkung}`),
  ).toContainClass('phase-matrix-cell-current');
  // Nothing can be closed while cards are open.
  await expect(page.getByTestId('next')).toHaveCount(0);
});

test('lets the team check a card: true field, time gone, entry marked (P-153, P-154)', async ({
  page,
}) => {
  const { wrong } = registerOf();
  await toGame(page);
  await page.getByTestId(`matrix-chip-${wrong}`).click();
  await expect(card(page)).toHaveAttribute('data-risk', wrong);
  const before = await zeit(page);
  await page.getByTestId('matrix-check').click();

  const truth = trueCell(CONTENT.project, wrong);
  await expect(page.getByTestId('matrix-team')).toBeVisible();
  const statement = CONTENT.phases[1]?.spiel as {
    teamAussagen?: { risiko: string; text: string }[];
  };
  const text = statement.teamAussagen?.find((s) => s.risiko === wrong)?.text ?? '';
  expect(text).not.toBe('');
  await expect(page.getByTestId('matrix-team')).toContainText(text);
  await expect(page.getByTestId(`matrix-cell-${truth.w}-${truth.a}`)).toContainClass(
    'phase-matrix-cell-current',
  );
  expect(await zeit(page)).toBe(before - B.checkCostTime);
  await expect(page.getByTestId('matrix-checks')).toHaveAttribute(
    'data-left',
    String(B.teamChecks - 1),
  );
  // A checked card stays where it is.
  await expect(page.getByTestId('matrix-check')).toBeDisabled();
  await expect(page.getByTestId('matrix-accept')).toBeDisabled();
  await expect(page.getByTestId('matrix-place-tief-tief')).toBeDisabled();

  await page.getByTestId('register-open').click();
  await expect(screen(page, 'register')).toContainText('im Team geprüft');
  await page.getByTestId('register-close').click();
  await expect(game(page, 'sort')).toBeVisible();
});

test('allows only as many checks as the balance gives (P-153)', async ({ page }) => {
  const { ids } = registerOf();
  await toGame(page);
  for (const riskId of ids.slice(0, B.teamChecks)) {
    await page.getByTestId(`matrix-chip-${riskId}`).click();
    await expect(card(page)).toHaveAttribute('data-risk', riskId);
    await page.getByTestId('matrix-check').click();
    await expect(page.getByTestId('matrix-team')).toBeVisible();
  }
  await expect(page.getByTestId('matrix-checks')).toHaveAttribute('data-left', '0');
  await page.getByTestId(`matrix-chip-${ids[B.teamChecks]}`).click();
  await expect(card(page)).toHaveAttribute('data-risk', ids[B.teamChecks] ?? '');
  await expect(page.getByTestId('matrix-check')).toBeDisabled();
  await expect(page.getByTestId('matrix-accept')).toBeEnabled();
});

test('plays the whole game with a matrix of one’s own and gets full points (P-152 to P-158)', async ({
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

test('unmasks an apparent risk in the team check; it cannot be picked (P-153, P-156)', async ({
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
  await page.getByTestId(`matrix-chip-${apparent.id}`).click();
  await expect(card(page)).toHaveAttribute('data-risk', apparent.id);
  await page.getByTestId('matrix-check').click();
  await expect(page.getByTestId('matrix-team')).toContainText('Das ist kein Risiko');
  await expect(page.getByTestId('matrix-team')).toContainText(apparent.erklaerung);
  await expect(page.getByTestId('matrix-cell-tief-tief')).toContainClass(
    'phase-matrix-cell-current',
  );
  await page.getByTestId('matrix-next-open').click();
  await sortMatrix(page, 'truth');
  await expect(page.getByTestId(`matrix-pick-${apparent.id}`)).toBeDisabled();
});

test('returns to the same card and matrix after a reload (P-51)', async ({ page }) => {
  const { ids } = registerOf();
  await toGame(page);
  await page.getByTestId('matrix-accept').click();
  await page.getByTestId(`matrix-chip-${ids[2]}`).click();
  await page.getByTestId('matrix-check').click();
  await expect(page.getByTestId('matrix-team')).toBeVisible();
  const before = await zeit(page);

  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(game(page, 'sort')).toBeVisible();
  await expect(card(page)).toHaveAttribute('data-risk', ids[2] ?? '');
  await expect(page.getByTestId('matrix-team')).toBeVisible();
  await expect(page.getByTestId('matrix-decided')).toHaveAttribute(
    'data-open',
    String(ids.length - 2),
  );
  await expect(page.getByTestId('matrix-checks')).toHaveAttribute(
    'data-left',
    String(B.teamChecks - 1),
  );
  expect(await zeit(page)).toBe(before);
  const stored = await page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { project: { inputs: { type: string }[] } }).project : null;
  }, STORAGE_KEY);
  expect(stored?.inputs.map((i) => i.type).slice(-3)).toEqual(['place', 'show', 'check']);
});

test('is playable by keyboard alone (N-104)', async ({ page }) => {
  const { ids } = registerOf();
  await toGame(page);
  // 1 takes over the proposal of the AI, Enter goes to the next open card.
  for (let i = 0; i < ids.length; i++) {
    await expect(page.getByTestId('matrix-decided')).toHaveAttribute(
      'data-open',
      String(ids.length - i),
    );
    await page.keyboard.press('1');
    await expect(page.getByTestId('matrix-own')).toHaveAttribute('data-decided', 'true');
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

test('fits the matrix into the width of the window (N-101)', async ({ page }) => {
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
  // Every field is large enough to hit with a finger.
  for (const place of await page.locator('.phase-matrix-place').all()) {
    const size = await place.boundingBox();
    // The browser reports the 36 px of the style sheet a hair short when the field starts on
    // a fraction of a pixel, hence the rounding.
    expect(Math.round(size?.height ?? 0)).toBeGreaterThanOrEqual(36);
  }
});

test('stays where the player scrolled to when a card is placed', async ({ page }) => {
  await toGame(page);
  const panel = page.locator('.panel');
  // The last row of the matrix is below the fold in both window sizes; bring it up.
  await page.getByTestId('matrix-previous').scrollIntoViewIfNeeded();
  // On a phone the matrix is taller than the panel, so its middle may have left the top by
  // now. Bring the field back before measuring: a click scrolls to its target by itself, and
  // that scrolling is not what this test is about.
  const field = page.getByTestId('matrix-place-mittel-mittel');
  await field.scrollIntoViewIfNeeded();
  const before = await panel.evaluate((node) => node.scrollTop);
  expect(before).toBeGreaterThan(0);
  await field.click();
  await expect(page.getByTestId('matrix-own')).toHaveAttribute('data-decided', 'true');
  // The page may get shorter when the card leaves a field it shared with others; then the
  // browser moves up by just what is missing, and no further.
  const after = await panel.evaluate((node) => ({
    top: node.scrollTop,
    most: node.scrollHeight - node.clientHeight,
  }));
  expect(after.top).toBe(Math.min(before, after.most));
  // A new stage starts at the top again.
  await sortMatrix(page, 'ai');
  expect(await panel.evaluate((node) => node.scrollTop)).toBe(0);
});

test('says in words how the matrix stands as a whole, without a picture too (P-164)', async ({
  page,
}) => {
  registerOf();
  await toGame(page);
  // The AI is wrong about at least one drawn risk, so the matrix starts out of balance.
  await expect(page.getByTestId('matrix-strain')).not.toHaveAttribute('data-level', '0');
  await expect(page.locator('.tour-marker')).toHaveCount(0);
  await sortMatrix(page, 'truth');
  await expect(page.getByTestId('matrix-strain')).toHaveAttribute('data-level', '0');
});
