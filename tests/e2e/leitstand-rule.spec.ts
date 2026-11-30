import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { LeitstandState } from '../../src/core/phases/leitstand.ts';
import { findingLabel } from '../../src/core/phases/leitstand.ts';
import { openWith } from './support/progress.ts';
import type { Table } from './support/project.ts';
import { open, progressWith, projectAfter, send } from './support/project.ts';

/** K-08 to K-10: phase 4 shows the rule for its decisions where they are taken. */

const LABELS = {
  fehlalarm: 'Fehlalarm',
  unter: 'Schwelle noch nicht erreicht',
  ueber: 'Schwelle überschritten',
  akut: 'Schwelle überschritten, akut',
};

const stateOf = (table: Table) => table.run.game as LeitstandState;

function toFirstWeek(): Table {
  let table = open(projectAfter(3));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  return table;
}

async function show(page: Page, table: Table): Promise<void> {
  await openWith(page, '/?renderer=none', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  await expect(page.locator('[data-game="leitstand"]')).toHaveAttribute(
    'data-week',
    String(stateOf(table).week),
  );
}

/** Closes weeks, deciding nothing, until a deviation shows its first sign. */
function toEarlySign(start: Table): { table: Table; reportId: string } {
  let table = start;
  for (let guard = 0; guard < 10; guard++) {
    const report = stateOf(table).reports.find((r) => r.stage === 1);
    if (report) return { table, reportId: report.id };
    table = send(table, { type: 'endWeek' });
  }
  throw new Error('no early sign in this run');
}

test('labels every checked report and explains the three decisions (K-08, K-09)', async ({
  page,
}) => {
  let table = toFirstWeek();
  await show(page, table);
  // Before the check there is neither a label nor a line to a button.
  await expect(page.getByTestId('label-1')).toHaveCount(0);
  await expect(page.getByTestId('explain-nichts-1')).toHaveCount(0);

  for (const n of [1, 2]) {
    const report = stateOf(table).reports[n - 1];
    if (!report) throw new Error('the week has too few reports');
    await page.getByTestId(`check-${n}`).click();
    table = send(table, { type: 'check', reportId: report.id });
    const checked = stateOf(table).reports[n - 1];
    const label = checked ? findingLabel(checked) : null;
    if (!label) throw new Error('a checked report has no label');
    await expect(page.getByTestId(`label-${n}`)).toHaveAttribute('data-label', label);
    await expect(page.getByTestId(`label-${n}`)).toHaveText(LABELS[label]);
    await expect(page.getByTestId(`explain-nichts-${n}`)).toContainText('erledigt');
    await expect(page.getByTestId(`explain-beobachten-${n}`)).toContainText(
      'Kommt nächste Woche wieder',
    );
    await expect(page.getByTestId(`explain-beobachten-${n}`)).toContainText('Kostet 1 Zeit');
    await expect(page.getByTestId(`explain-eskalieren-${n}`)).toContainText(
      /Löst eine Massnahme aus\. Kostet: (Budget|Zeit|Stabilität) −\d+/,
    );
    await page.getByTestId(`decide-${n}-nichts`).click();
    table = send(table, { type: 'decide', reportId: report.id, action: 'nichts' });
    // The label stays with the decided report.
    await expect(page.getByTestId(`label-${n}`)).toHaveText(LABELS[label]);
  }
});

test('charges exactly what the line below «Eskalieren» says (K-09)', async ({ page }) => {
  const table = toFirstWeek();
  await show(page, table);
  await page.getByTestId('check-1').click();
  const line = (await page.getByTestId('explain-eskalieren-1').textContent()) ?? '';
  const cost = (name: string) => Number(new RegExp(`${name} −(\\d+)`).exec(line)?.[1] ?? 0);
  const value = async (key: string) =>
    Number(await page.getByTestId(`gauge-${key}`).getAttribute('data-value'));
  const before = { budget: await value('budget'), zeit: await value('zeit') };
  await page.getByTestId('decide-1-eskalieren').click();
  await expect(page.getByTestId('feedback-1')).toBeVisible();
  expect(await value('budget')).toBe(before.budget - cost('Budget'));
  expect(await value('zeit')).toBe(before.zeit - cost('Zeit'));
});

test('marks a report that comes from a watch with the week it began (K-10)', async ({ page }) => {
  const early = toEarlySign(toFirstWeek());
  const week = stateOf(early.table).week;
  let table = send(early.table, { type: 'check', reportId: early.reportId });
  table = send(table, { type: 'decide', reportId: early.reportId, action: 'beobachten' });
  table = send(table, { type: 'endWeek' });
  await show(page, table);

  const reports = stateOf(table).reports;
  const index = reports.findIndex((r) => r.free);
  expect(index).toBeGreaterThanOrEqual(0);
  const mark = page.getByTestId(`watched-${index + 1}`);
  await expect(mark).toHaveText(`Beobachtet seit Woche ${week}`);
  await expect(mark).toHaveAttribute('data-since', String(week));
  // Only the watched report carries the mark, and its finding is there without a check.
  await expect(page.locator('[data-testid^="watched-"]')).toHaveCount(1);
  await expect(page.getByTestId(`label-${index + 1}`)).toHaveText(LABELS.ueber);

  // Renewed, it keeps the week the watch began in.
  await page.getByTestId(`decide-${index + 1}-beobachten`).click();
  await page.getByTestId('next').click();
  await expect(page.locator('[data-game="leitstand"]')).toHaveAttribute(
    'data-week',
    String(week + 2),
  );
  await expect(page.locator('[data-testid^="watched-"]')).toHaveText(
    `Beobachtet seit Woche ${week}`,
  );
});
