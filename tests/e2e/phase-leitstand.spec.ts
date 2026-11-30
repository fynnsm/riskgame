import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { BALANCE } from '../../src/core/balance.ts';
import type { LeitstandState } from '../../src/core/phases/leitstand.ts';
import { cards, game, playLeitstandWeeks } from './support/leitstand.ts';
import { openWith } from './support/progress.ts';
import type { Table } from './support/project.ts';
import { CONTENT, open, progressWith, projectAfter, send } from './support/project.ts';

/** Phase 4, the control room (P-250 to P-264), played as text in both window sizes. */
const PROJECT = '/?renderer=none';
const B = BALANCE.project.phases.leitstand;
const PHASE = CONTENT.phases[3];

const next = (page: Page) => page.getByTestId('next').click();
const gauge = (page: Page, key: string) => page.getByTestId(`gauge-${key}`);

/** Opens a project that stands before phase 4 and walks to the first week of the control room. */
async function toLeitstand(page: Page, seed = 4711): Promise<Table> {
  const save = projectAfter(3, seed);
  await openWith(page, PROJECT, progressWith(save));
  await page.getByTestId('project-begin').click();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '4');
  let table = open(save);
  await next(page);
  table = send(table, { type: 'continue' });
  for (let i = 0; i < (PHASE?.theorie.length ?? 0); i++) {
    await expect(page.locator('[data-screen="theory"]')).toBeVisible();
    await next(page);
    table = send(table, { type: 'continue' });
  }
  await expect(game(page)).toHaveAttribute('data-week', '1');
  return table;
}

const stateOf = (table: Table) => table.run.game as LeitstandState;

async function gaugeValues(page: Page): Promise<Record<string, number>> {
  const values: Record<string, number> = {};
  for (const key of ['budget', 'zeit', 'stabilitaet']) {
    values[key] = Number(await gauge(page, key).getAttribute('data-value'));
  }
  return values;
}

test('shows the first week as the rules drew it (P-251)', async ({ page }) => {
  const table = await toLeitstand(page);
  const state = stateOf(table);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    `Risiken überwachen: Woche 1 von ${B.weeks}`,
  );
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await expect(cards(page)).toHaveCount(state.reports.length);
  expect(state.reports.length).toBeGreaterThanOrEqual(B.reportsPerWeek.min);
  for (const [i, report] of state.reports.entries()) {
    await expect(cards(page).nth(i)).toHaveAttribute('data-report', report.id);
    await expect(cards(page).nth(i)).toHaveAttribute('data-source', report.quelle);
    await expect(page.getByTestId(`check-${i + 1}`)).toBeEnabled();
  }
  await expect(page.getByTestId('checks-left')).toHaveAttribute(
    'data-count',
    String(B.checksPerWeek),
  );
  // Nothing of the control room is wider than the window.
  expect(
    await page.evaluate(() => {
      const panel = document.querySelector('.panel');
      return panel ? panel.scrollWidth <= panel.clientWidth : false;
    }),
  ).toBe(true);
});

test('allows two checks a week and wants a decision for each (P-251, P-255, P-256)', async ({
  page,
}) => {
  const table = await toLeitstand(page);
  const state = stateOf(table);
  const alarm = state.reports.findIndex((r) => r.kind === 'fehlalarm');
  const other = state.reports.findIndex((_r, i) => i !== alarm);
  const before = await gaugeValues(page);

  await page.getByTestId(`check-${alarm + 1}`).click();
  await expect(page.getByTestId(`finding-${alarm + 1}`)).toBeVisible();
  await expect(page.getByTestId('checks-left')).toHaveAttribute('data-count', '1');
  // A checked report must be decided before the week can close.
  await expect(page.getByTestId('next')).toBeDisabled();
  await expect(page.getByTestId('decide-first')).toBeVisible();

  await page.getByTestId(`decide-${alarm + 1}-eskalieren`).click();
  await expect(page.getByTestId(`feedback-${alarm + 1}`)).toHaveAttribute('data-rating', 'riskant');
  await expect(page.getByTestId(`feedback-${alarm + 1}`)).toContainText('Fehlalarm');
  const cost = B.escalation.falseAlarm;
  expect(await gaugeValues(page)).toEqual({
    budget: (before.budget ?? 0) + cost.budget,
    zeit: (before.zeit ?? 0) + cost.zeit,
    stabilitaet: before.stabilitaet,
  });

  await page.getByTestId(`check-${other + 1}`).click();
  await expect(page.getByTestId('checks-left')).toHaveAttribute('data-count', '0');
  for (const [i, report] of state.reports.entries()) {
    if (i !== alarm && i !== other) {
      await expect(page.getByTestId(`check-${i + 1}`)).toBeDisabled();
      await expect(cards(page).nth(i)).toHaveAttribute('data-report', report.id);
    }
  }
  await page.getByTestId(`decide-${other + 1}-nichts`).click();
  await expect(page.getByTestId('next')).toBeEnabled();
  await next(page);
  await expect(game(page)).toHaveAttribute('data-week', '2');
  await expect(page.getByTestId('checks-left')).toHaveAttribute(
    'data-count',
    String(B.checksPerWeek),
  );
});

test('rewards careful play with full points and closed risks (P-258, P-259, P-261)', async ({
  page,
}) => {
  const table = await toLeitstand(page);
  const cases = stateOf(table).cases;
  await playLeitstandWeeks(page);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Überwachung: Bilanz');
  const rows = page.getByTestId('summary').locator('> li');
  await expect(rows).toHaveCount(cases.length);
  for (let i = 0; i < cases.length; i++) {
    await expect(rows.nth(i)).toHaveAttribute('data-outcome', 'rechtzeitig');
  }
  // Those the AI never reported are marked as such.
  await expect(rows.filter({ hasText: 'hat die AI nie gemeldet' })).toHaveCount(
    cases.filter((c) => c.silent).length,
  );
  const max = String(cases.length * B.points.rechtzeitig);
  await expect(page.getByTestId('leitstand-points')).toHaveAttribute('data-points', max);
  await expect(page.getByTestId('leitstand-points')).toHaveAttribute('data-max', max);
  await expect(page.getByTestId('false-escalations')).toHaveAttribute('data-count', '0');
  await next(page);
  await expect(page.locator('[data-screen="situation"]')).toBeVisible();

  await page.getByTestId('register-open').click();
  // Every deviation was escalated in time: its risk is closed. What phase 3 left as
  // happened stays so, unless it was one of these risks.
  const entries = page.getByTestId('register-table').locator('tbody tr');
  const caseRisks = cases.map((c) => c.riskId);
  for (const riskId of caseRisks) {
    const title = CONTENT.project.risiken.find((r) => r.id === riskId)?.titel ?? riskId;
    await expect(entries.filter({ hasText: title })).toContainText('erledigt');
  }
  const happenedBefore = table.save.checkpoint.register.entries.filter(
    (e) => e.status === 'eingetreten' && !caseRisks.includes(e.riskId),
  );
  await expect(entries.filter({ hasText: 'eingetreten' })).toHaveCount(happenedBefore.length);
  await page.getByTestId('register-close').click();

  await page.getByTestId('menu').click();
  expect(await page.getByTestId('report').inputValue()).toContain('phase.leitstand.close');
});

test('lets ignored deviations happen and shows it in the summary (P-257, P-261)', async ({
  page,
}) => {
  let table = await toLeitstand(page);
  for (let week = 1; week <= B.weeks; week++) {
    table = send(table, { type: 'endWeek' });
    await next(page);
    if (table.run.stage !== 'game') break;
    const state = stateOf(table);
    if (state.occurred.length > 0) {
      await expect(page.getByTestId('occurred').locator('li')).toHaveCount(state.occurred.length);
    }
    // P-265: what shows at the same place for more than a week says so, also as text.
    for (const [i, report] of state.reports.entries()) {
      const again = page.getByTestId(`again-${i + 1}`);
      if (report.stage > 1) await expect(again).toHaveAttribute('data-weeks', String(report.stage));
      else await expect(again).toHaveCount(0);
    }
  }
  expect(await gaugeValues(page)).toEqual(table.run.gauges);
  if (table.run.stage === 'result') {
    // So much was ignored that the section collapsed before the summary (P-22).
    await expect(page.locator('[data-screen="phase-result"]')).toHaveAttribute(
      'data-outcome',
      'collapsed',
    );
    return;
  }
  const state = stateOf(table);
  await expect(game(page)).toHaveAttribute('data-step', 'bilanz');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Überwachung: Bilanz');
  const rows = page.getByTestId('summary').locator('> li');
  await expect(rows).toHaveCount(state.cases.length);
  for (const [i, item] of state.cases.entries()) {
    await expect(rows.nth(i)).toHaveAttribute('data-outcome', 'eingetreten');
    await expect(rows.nth(i)).toHaveAttribute('data-case', item.id);
  }
  await expect(page.getByTestId('leitstand-points')).toHaveAttribute('data-points', '0');
  await expect(page.getByTestId('leitstand-points')).toHaveAttribute(
    'data-max',
    String(state.cases.length * B.points.rechtzeitig),
  );
  await expect(page.getByTestId('false-escalations')).toHaveAttribute('data-count', '0');
  await page.getByTestId('register-open').click();
  await expect(page.getByTestId('register-table')).toContainText('eingetreten');
});

test('continues in the same week after a reload (P-51)', async ({ page }) => {
  const table = await toLeitstand(page);
  const [first] = stateOf(table).reports;
  await page.getByTestId('check-1').click();
  const finding = await page.getByTestId('finding-1').textContent();
  await page.getByTestId('decide-1-beobachten').click();
  const before = await gaugeValues(page);

  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(game(page)).toHaveAttribute('data-week', '1');
  await expect(cards(page).first()).toHaveAttribute('data-report', first?.id ?? '');
  await expect(page.getByTestId('finding-1')).toHaveText(finding ?? '');
  await expect(page.getByTestId('feedback-1')).toBeVisible();
  await expect(page.getByTestId('checks-left')).toHaveAttribute(
    'data-count',
    String(B.checksPerWeek - 1),
  );
  expect(await gaugeValues(page)).toEqual(before);
});

test('is playable by keyboard alone (P-263)', async ({ page }) => {
  await toLeitstand(page);
  await page.keyboard.press('2');
  await expect(page.getByTestId('finding-2')).toBeVisible();
  // With a decision pending, the keys choose the decision: 1 is «nichts tun».
  await page.keyboard.press('1');
  await expect(page.getByTestId('feedback-2')).toContainText('nichts tun');
  await page.keyboard.press('Enter');
  await expect(game(page)).toHaveAttribute('data-week', '2');
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
});
