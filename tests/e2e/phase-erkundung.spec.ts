import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { BALANCE } from '../../src/core/balance.ts';
import type { ClueState } from '../../src/core/phases/erkundung.ts';
import { CLEAN, isLocked } from '../../src/core/phases/erkundung.ts';
import {
  atExploration,
  erkundungState,
  exploreCarefully,
  openAllPlaces,
  play,
} from './support/erkundung.ts';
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

/** The clues of the places that are open, real or apparent. */
const clues = (table: Table, real: boolean): ClueState[] =>
  erkundungState(table).clues.filter(
    (c) => c.real === real && !isLocked(erkundungState(table), c.ort),
  );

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
  // P-118: only the first place is open, and the AI and the extra step are not on offer yet.
  const { route } = erkundungState(start);
  await expect(page.getByTestId('erk-places').locator('button')).toHaveCount(
    CONTENT.project.orte.length - route.length + 1,
  );
  await expect(page.getByTestId('erk-next-place')).toBeVisible();
  await expect(page.getByTestId('erk-ai')).toHaveCount(0);
  await expect(page.getByTestId('erk-buy-step')).toHaveCount(0);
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

test('examines a clue, enters it and gets the answer at once (P-102, P-103)', async ({ page }) => {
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
  await expect(page.getByTestId('erk-answer')).toHaveCount(0);

  const flawed = clue.options.findIndex((key) => key !== CLEAN);
  table = await play(page, table, { type: 'enter', clueId: clue.clueId, wording: flawed });
  // The answer stands where the choice was: right, because the risk is real, and what the
  // wording lacks.
  await expect(view(page)).toHaveAttribute('data-view', 'clue');
  await expect(page.getByTestId('erk-answer')).toHaveAttribute('data-verdict', 'right');
  await expect(page.getByTestId('erk-answer')).toContainText('Das ist ein Risiko.');
  await expect(page.getByTestId('erk-answer')).toContainText('Deine Formulierung');
  await expect(page.locator('.option')).toHaveCount(0);
  await expect(page.getByTestId('erk-back')).toHaveAttribute('data-primary', 'true');
  expect(await registerCount(page)).toBe('1');

  await page.getByTestId('erk-back').click();
  await expect(view(page)).toHaveAttribute('data-view', 'place');
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps - 1));
  await expect(entries(page)).toHaveAttribute('data-value', '1');

  // Looking again is free and shows the answer; the decision stays.
  table = send(table, { type: 'visit', ort: clue.ort });
  await play(page, table, { type: 'open', clueId: clue.clueId });
  await expect(page.getByTestId('erk-answer')).toHaveAttribute('data-verdict', 'right');
  await expect(page.getByTestId('erk-dismiss')).toHaveCount(0);
  await page.getByTestId('erk-back').click();
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps - 1));
});

test('says wrong when a real risk is left out, and opens the next place (P-103, P-118)', async ({
  page,
}) => {
  let table = await toExploration(page);
  const clue = clues(table, true)[0] as ClueState;
  table = await play(
    page,
    table,
    { type: 'visit', ort: clue.ort },
    { type: 'examine', clueId: clue.clueId },
    { type: 'dismiss', clueId: clue.clueId },
  );
  await expect(page.getByTestId('erk-answer')).toHaveAttribute('data-verdict', 'wrong');
  await expect(page.getByTestId('erk-answer')).toContainText('Du hast es nicht aufgenommen.');
  expect(await registerCount(page)).toBe('0');

  const { route } = erkundungState(table);
  const second = CONTENT.project.orte.find((o) => o.id === route[1]);
  await expect(page.getByTestId(`erk-place-${route[1] ?? ''}`)).toHaveCount(0);
  table = await play(page, table, { type: 'overview' });
  await expect(page.getByTestId('erk-next-place')).toHaveText(`Weiter zu: ${second?.name ?? ''}`);
  await play(page, table, { type: 'nextPlace' });
  await expect(view(page)).toHaveAttribute('data-view', 'place');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(second?.name ?? '');
  await page.getByTestId('erk-overview').click();
  await expect(page.getByTestId(`erk-place-${route[1] ?? ''}`)).toBeVisible();
  // From the second place on the AI can be asked (P-105).
  await expect(page.getByTestId('erk-ai')).toBeVisible();
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps - 1));
});

test('takes over the list of the AI unchecked and shows what that was worth (P-105, P-106)', async ({
  page,
}) => {
  let table = await toExploration(page);
  table = await play(page, table, { type: 'nextPlace' }, { type: 'ai' });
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
  let table = await openAllPlaces(page, await toExploration(page));
  const [one, two] = clues(table, true) as [ClueState, ClueState];
  table = await play(
    page,
    table,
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
  await expect(steps(page)).toHaveAttribute('data-value', String(B.steps - 2));
  await expect(entries(page)).toHaveAttribute('data-value', '1');
  // The clue decided before the reload still shows its answer.
  await play(page, table, { type: 'visit', ort: one.ort }, { type: 'open', clueId: one.clueId });
  await expect(page.getByTestId('erk-answer')).toHaveAttribute('data-verdict', 'right');
  const stored = await page.evaluate((key) => {
    const raw = window.localStorage.getItem(key) ?? '{}';
    return (JSON.parse(raw) as { project: { inputs: { type: string }[] } }).project.inputs;
  }, STORAGE_KEY);
  expect(stored.filter((i) => i.type === 'examine')).toHaveLength(2);
});

test('is played by keyboard and ends on Enter only when nothing is left to look at (P-112)', async ({
  page,
}) => {
  let table = await toExploration(page);
  // With a clue to examine, Enter on the overview does nothing.
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'overview');

  const first = clues(table, true)[0] as ClueState;
  await page.getByTestId(`erk-place-${first.ort}`).focus();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  table = send(table, { type: 'visit', ort: first.ort });
  await page.getByTestId(`erk-examine-${first.clueId}`).focus();
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'clue');
  table = send(table, { type: 'examine', clueId: first.clueId });
  // Keys 1 to 3 enter with a wording, 4 says «Kein Risiko»; then the answer is there.
  await page.keyboard.press('2');
  await expect(page.getByTestId('erk-answer')).toHaveAttribute('data-verdict', 'right');
  table = send(table, { type: 'enter', clueId: first.clueId, wording: 1 });
  // A second key changes nothing; Enter leads back to the place and from there to the overview.
  await page.keyboard.press('4');
  await expect(page.getByTestId('erk-answer')).toHaveAttribute('data-verdict', 'right');
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'place');
  await expect(entries(page)).toHaveAttribute('data-value', '1');
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'overview');

  // Examine and decide everything else. Once the steps are used up, the extra step is on offer.
  table = await openAllPlaces(page, table);
  const rest = erkundungState(table).clues.filter((c) => c.clueId !== first.clueId);
  for (const clue of rest) {
    if (erkundungState(table).stepsLeft === 0) {
      await play(page, table, { type: 'visit', ort: clue.ort });
      await expect(page.getByTestId(`erk-examine-${clue.clueId}`)).toBeDisabled();
      await expect(page.getByTestId(`erk-examine-${clue.clueId}`)).toHaveText(
        'Keine Schritte mehr',
      );
      // With a clue still closed, Enter does not end the exploration.
      await page.keyboard.press('Enter');
      await expect(view(page)).toHaveAttribute('data-view', 'overview');
      await page.keyboard.press('Enter');
      await expect(view(page)).toHaveAttribute('data-view', 'overview');
      table = await play(page, table, { type: 'buyStep' });
    } else {
      await play(page, table, { type: 'overview' });
      await expect(page.getByTestId('erk-buy-step')).toHaveCount(0);
    }
    table = await play(
      page,
      table,
      { type: 'visit', ort: clue.ort },
      { type: 'examine', clueId: clue.clueId },
    );
    await page.keyboard.press('4');
    await expect(page.getByTestId('erk-answer')).toHaveAttribute(
      'data-verdict',
      clue.real ? 'wrong' : 'right',
    );
    table = send(table, { type: 'dismiss', clueId: clue.clueId });
  }
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(view(page)).toHaveAttribute('data-view', 'overview');
  await expect(steps(page)).toHaveAttribute('data-value', '0');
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
  table = await play(page, table, { type: 'enter', clueId: clue.clueId, wording: 0 });
  await expect(page.getByTestId('erk-answer')).toBeVisible();
  expect(await fits()).toBe(true);
  table = await play(page, table, { type: 'nextPlace' }, { type: 'ai' }, { type: 'brainstorm' });
  expect(await fits()).toBe(true);
  await play(page, table, { type: 'finish' });
  expect(await fits()).toBe(true);
});
