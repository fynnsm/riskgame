import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { BALANCE } from '../../src/core/balance.ts';
import { openWith } from './support/progress.ts';
import type { Table } from './support/project.ts';
import { carefulInput, open, progressWith, projectAfter, send } from './support/project.ts';

/** K-11, K-12: costs are concrete: a preview on the gauges, and the values a phase starts with. */

const B = BALANCE.project.phases;
const gauge = (page: Page, key: string) => page.getByTestId(`gauge-${key}`);
const previewOf = (page: Page, key: string) => page.getByTestId(`gauge-preview-${key}`);

function tableAt(phaseNr: number, stage: string): Table {
  let table = open(projectAfter(phaseNr - 1));
  for (let guard = 0; table.run.stage !== stage; guard++) {
    if (guard > 2000) throw new Error(`phase ${phaseNr} does not reach ${stage}`);
    table = send(table, table.run.stage === 'game' ? carefulInput(table) : { type: 'continue' });
  }
  return table;
}

async function show(page: Page, table: Table): Promise<void> {
  await openWith(page, '/?renderer=none', progressWith(table.save));
  await page.getByTestId('project-begin').click();
}

test('shows on the gauges what a check in the team would cost, while it has the focus (K-11)', async ({
  page,
}) => {
  await show(page, tableAt(2, 'game'));
  await expect(page.locator('.gauge-preview')).toHaveCount(0);
  const before = await gauge(page, 'zeit').getAttribute('data-value');
  await page.getByTestId('matrix-check').focus();
  await expect(previewOf(page, 'zeit')).toHaveText(`−${B.matrix.checkCostTime}`);
  await expect(gauge(page, 'zeit')).toHaveAttribute('data-preview', `-${B.matrix.checkCostTime}`);
  // Only what the move touches is previewed, and nothing is charged for looking.
  await expect(previewOf(page, 'budget')).toHaveCount(0);
  await expect(previewOf(page, 'stabilitaet')).toHaveCount(0);
  await expect(gauge(page, 'zeit')).toHaveAttribute('data-value', before ?? '');
  // A button without a cost takes the preview away again.
  await page.getByTestId('matrix-accept').focus();
  await expect(page.locator('.gauge-preview')).toHaveCount(0);
  await expect(gauge(page, 'zeit')).not.toHaveAttribute('data-preview', /./);
});

test('previews the cost of a decision under the pointer, as the line below it says (K-11)', async ({
  page,
}, info) => {
  // A finger does not hover: on the phone the focus stands in for the pointer.
  const point = (testId: string) =>
    info.project.name === 'phone'
      ? page.getByTestId(testId).focus()
      : page.getByTestId(testId).hover();
  await show(page, tableAt(4, 'game'));
  await page.getByTestId('check-1').click();
  await point('decide-1-beobachten');
  await expect(previewOf(page, 'zeit')).toHaveText(`−${-B.leitstand.watchCost.zeit}`);
  await point('decide-1-eskalieren');
  const line = (await page.getByTestId('explain-eskalieren-1').textContent()) ?? '';
  for (const [key, name] of [
    ['budget', 'Budget'],
    ['zeit', 'Zeit'],
  ] as const) {
    const cost = new RegExp(`${name} (−\\d+)`).exec(line)?.[1];
    if (cost) await expect(previewOf(page, key)).toHaveText(cost);
    else await expect(previewOf(page, key)).toHaveCount(0);
  }
  await point('decide-1-nichts');
  await expect(page.locator('.gauge-preview')).toHaveCount(0);
});

test('never previews the answers of a situation: that would be the solution (K-11)', async ({
  page,
}) => {
  await show(page, tableAt(1, 'situation'));
  const options = page.locator('[data-screen="situation"] .option');
  await expect(options.first()).toBeVisible();
  await expect(page.locator('[data-screen="situation"] [data-preview]')).toHaveCount(0);
  await options.first().focus();
  await expect(page.locator('.gauge-preview')).toHaveCount(0);
});

test('names the values a phase starts with instead of a tranche «up to» (K-12)', async ({
  page,
}) => {
  await show(page, tableAt(2, 'briefing'));
  const line = page.getByTestId('briefing-gauges');
  const budget = await gauge(page, 'budget').getAttribute('data-value');
  const zeit = await gauge(page, 'zeit').getAttribute('data-value');
  await expect(line).toHaveText(`Du startest diese Phase mit Budget ${budget} und Zeit ${zeit}.`);
  await expect(page.locator('[data-screen="briefing"]')).not.toContainText('Tranche');
});

test('keeps the first phase as it was: its gauges are those of the whole project (K-12)', async ({
  page,
}) => {
  await show(page, tableAt(1, 'briefing'));
  await expect(page.getByTestId('briefing-gauges')).toContainText('gelten für das ganze Projekt');
});
