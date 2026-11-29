import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { BALANCE } from '../../src/core/balance.ts';
import type { ClueState } from '../../src/core/phases/erkundung.ts';
import { CLEAN } from '../../src/core/phases/erkundung.ts';
import { atExploration, erkundungState, exploreCarefully, play } from './support/erkundung.ts';
import { STORAGE_KEY } from './support/progress.ts';
import type { Table } from './support/project.ts';
import { CONTENT, projectAfter, send } from './support/project.ts';

/** Phase 1, the exploration (P-100 to P-113), as text in both window sizes. */
const SEED = 2026;
const B = BALANCE.project.phases.erkundung;

const view = (page: Page) => page.locator('[data-game="erkundung"]');
const steps = (page: Page) => page.getByTestId('erk-steps');
const entries = (page: Page) => page.getByTestId('erk-entries');

/** Starts a project with SEED and clicks through briefing and theory to the exploration. */
async function toExploration(page: Page): Promise<Table> {
  await page.goto(`/?renderer=none&seed=${SEED}`);
  await page.getByTestId('project-begin').click();
  await page.getByTestId('next').click();
  for (let i = 0; i < (CONTENT.phases[0]?.theorie.length ?? 0); i++) {
    await page.getByTestId('next').click();
  }
  await expect(view(page)).toHaveAttribute('data-view', 'overview');
  return atExploration(projectAfter(0, SEED));
}

const clues = (table: Table, real: boolean): ClueState[] =>
  erkundungState(table).clues.filter((c) => c.real === real);

async function registerCount(page: Page): Promise<string | null> {
  await page.getByTestId('register-open').click();
  const count = await page.getByTestId('register-count').getAttribute('data-count');
  await page.getByTestId('register-close').click();
  return count;
}

test('explores every place carefully and fills the register (P-101, P-107)', async ({ page }) => {
  const start = await toExploration(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Erkundung');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(page.getByTestId('erk-places').locator('button')).toHaveCount(
    CONTENT.project.orte.length,
  );
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps));

  const done = await exploreCarefully(page, start.save);
  await expect(page.locator('[data-screen="situation"]')).toBeVisible();
  expect(done.run.gameScore).toEqual({ points: 6, max: 6 });
  expect(await registerCount(page)).toBe('10');
  await expect(page.getByTestId('gauge-zeit')).toHaveAttribute(
    'data-value',
    String(done.run.gauges.zeit),
  );
});

test('examines a clue, enters it, changes the decision (P-102, P-103)', async ({ page }) => {
  let table = await toExploration(page);
  const clue = clues(table, true)[0] as ClueState;
  const content = CONTENT.phases[0]?.spiel as { hinweise: { id: string; text: string }[] };
  const text = content.hinweise.find((h) => h.id === clue.clueId)?.text ?? '';

  table = await play(page, table, { type: 'visit', ort: clue.ort });
  await expect(view(page)).toHaveAttribute('data-view', 'place');
  const place = CONTENT.project.orte.find((o) => o.id === clue.ort);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(place?.name ?? '');
  // Before it is examined, a clue shows its title only.
  await expect(page.getByText(text)).toHaveCount(0);

  table = await play(page, table, { type: 'examine', clueId: clue.clueId });
  await expect(view(page)).toHaveAttribute('data-view', 'clue');
  await expect(page.getByTestId('erk-clue-text')).toHaveText(text);
  await expect(page.locator('.option')).toHaveCount(4);
  await expect(page.getByTestId('erk-decision')).toHaveAttribute('data-decision', 'offen');

  const flawed = clue.options.findIndex((key) => key !== CLEAN);
  table = await play(page, table, { type: 'enter', clueId: clue.clueId, wording: flawed });
  await expect(view(page)).toHaveAttribute('data-view', 'place');
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps - 1));
  await expect(entries(page)).toHaveAttribute('data-value', '1');
  expect(await registerCount(page)).toBe('1');

  // Looking again is free, and the decision can be taken back.
  table = await play(page, table, { type: 'open', clueId: clue.clueId });
  await expect(page.getByTestId(`erk-enter-${flawed}`)).toHaveAttribute('aria-pressed', 'true');
  await play(page, table, { type: 'dismiss', clueId: clue.clueId });
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps - 1));
  await expect(entries(page)).toHaveAttribute('data-value', '0');
});

test('takes over the list of the AI unchecked and shows what that was worth (P-105, P-106)', async ({
  page,
}) => {
  let table = await toExploration(page);
  table = await play(page, table, { type: 'ai' });
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('AI-Brainstorming');
  await expect(page.getByTestId('erk-suggestions')).toHaveCount(0);
  table = await play(page, table, { type: 'brainstorm' });
  await expect(page.getByTestId('erk-suggestions').locator('li')).toHaveCount(5);
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps - 1));

  const [first] = erkundungState(table).suggestions as [string];
  table = await play(page, table, { type: 'reject', riskId: first }, { type: 'adoptAll' });
  await expect(entries(page)).toHaveAttribute('data-value', '4');
  await expect(page.getByTestId(`erk-suggestion-state-${first}`)).toHaveText('ungeprüft verworfen');
  table = await play(page, table, { type: 'adopt', riskId: first });
  await expect(entries(page)).toHaveAttribute('data-value', '5');
  await expect(page.getByTestId('erk-adopt-all')).toHaveCount(0);

  table = await play(page, table, { type: 'finish' });
  await expect(view(page)).toHaveAttribute('data-view', 'review');
  await expect(page.getByTestId('erk-points')).toHaveAttribute('data-points', '0');
  await expect(page.getByTestId('erk-review').locator('li')).toHaveCount(5);
  await expect(page.getByTestId('erk-review').locator('li[data-correct="false"]')).toHaveCount(2);
  await expect(page.getByTestId('erk-summary')).toContainText('Ungeprüft von der AI übernommen: 5');
  await expect(page.getByTestId('erk-unexamined')).toContainText('9 Hinweise');

  // The entries keep their mark in the stored register (P-10).
  await play(page, table, { type: 'close' });
  await expect(page.locator('[data-screen="situation"]')).toBeVisible();
  expect(await registerCount(page)).toBe('5');
});

test('continues at the same clue after a reload (P-51)', async ({ page }) => {
  const table = await toExploration(page);
  const [one, two] = clues(table, true) as [ClueState, ClueState];
  await play(
    page,
    table,
    { type: 'buyStep' },
    { type: 'visit', ort: one.ort },
    { type: 'examine', clueId: one.clueId },
    { type: 'enter', clueId: one.clueId, wording: one.options.indexOf(CLEAN) },
    { type: 'visit', ort: two.ort },
    { type: 'examine', clueId: two.clueId },
  );
  const zeit = await page.getByTestId('gauge-zeit').getAttribute('data-value');
  const title = await page.getByRole('heading', { level: 1 }).textContent();

  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(view(page)).toHaveAttribute('data-view', 'clue');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(title ?? '');
  await expect(page.getByTestId('gauge-zeit')).toHaveAttribute('data-value', zeit ?? '');
  await page.getByTestId('erk-back').click();
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps + 1 - 2));
  await expect(entries(page)).toHaveAttribute('data-value', '1');
  const stored = await page.evaluate((key) => {
    const raw = window.localStorage.getItem(key) ?? '{}';
    return (JSON.parse(raw) as { project: { inputs: { type: string }[] } }).project.inputs;
  }, STORAGE_KEY);
  expect(stored.filter((i) => i.type === 'examine')).toHaveLength(2);
});

test('is played by keyboard and ends on Enter only when no step is left (P-112)', async ({
  page,
}) => {
  let table = await toExploration(page);
  // With steps left, Enter on the overview does nothing.
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'overview');

  const state = erkundungState(table);
  const first = state.clues[0] as ClueState;
  await page.getByTestId(`erk-place-${first.ort}`).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  table = send(table, { type: 'visit', ort: first.ort });
  await page.getByTestId(`erk-examine-${first.clueId}`).focus();
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'clue');
  // Keys 1 to 3 enter with a wording, 4 says «Kein Risiko».
  await page.keyboard.press('4');
  await expect(view(page)).toHaveAttribute('data-view', 'place');
  await expect(entries(page)).toHaveAttribute('data-value', '0');
  await page.getByTestId(`erk-open-${first.clueId}`).click();
  await page.keyboard.press('2');
  await expect(entries(page)).toHaveAttribute('data-value', '1');
  // On a place, Enter leads back to the overview.
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'overview');

  // Use up the remaining steps; then nothing can be examined and Enter ends the exploration.
  table = send(table, { type: 'examine', clueId: first.clueId });
  table = send(table, { type: 'enter', clueId: first.clueId, wording: 1 });
  const rest = state.clues.slice(1, B.steps);
  for (const clue of rest) {
    table = await play(
      page,
      table,
      { type: 'visit', ort: clue.ort },
      { type: 'examine', clueId: clue.clueId },
    );
  }
  await expect(page.getByTestId('erk-back')).toBeVisible();
  await page.getByTestId('erk-back').click();
  await expect(steps(page)).toHaveAttribute('data-value', '0');
  const left = state.clues[B.steps] as ClueState;
  await play(page, table, { type: 'visit', ort: left.ort });
  await expect(page.getByTestId(`erk-examine-${left.clueId}`)).toBeDisabled();
  await expect(page.getByTestId(`erk-examine-${left.clueId}`)).toHaveText('Keine Schritte mehr');
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'overview');
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'review');
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-screen="situation"]')).toBeVisible();
});

test('fits the phone and the laptop without sideways scrolling', async ({ page }) => {
  let table = await toExploration(page);
  const clue = clues(table, true)[0] as ClueState;
  const fits = () =>
    page.evaluate(() => {
      const panel = document.querySelector('.panel');
      return panel ? panel.scrollWidth <= panel.clientWidth : false;
    });
  expect(await fits()).toBe(true);
  table = await play(page, table, { type: 'visit', ort: clue.ort });
  expect(await fits()).toBe(true);
  table = await play(page, table, { type: 'examine', clueId: clue.clueId });
  expect(await fits()).toBe(true);
  table = await play(page, table, { type: 'overview' }, { type: 'ai' }, { type: 'brainstorm' });
  expect(await fits()).toBe(true);
  await play(page, table, { type: 'finish' });
  expect(await fits()).toBe(true);
});
