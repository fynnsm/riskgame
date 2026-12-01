import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { ErkundungState } from '../../src/core/phases/erkundung.ts';
import { isLocked } from '../../src/core/phases/erkundung.ts';
import type { LeitstandState } from '../../src/core/phases/leitstand.ts';
import type { MatrixState } from '../../src/core/phases/matrix.ts';
import type { MassnahmenState } from '../../src/core/phases/massnahmen.ts';
import type { UntersuchungState } from '../../src/core/phases/untersuchung.ts';
import { TUNING } from '../../src/render/tuning.ts';
import { decodePng } from './support/png.ts';
import { openWith, STORAGE_KEY } from './support/progress.ts';
import type { Table } from './support/project.ts';
import {
  carefulInput,
  CONTENT,
  open,
  playPhase,
  progressWith,
  projectAfter,
  send,
  withCheckpoint,
} from './support/project.ts';

/**
 * P-72: the tower of the project in the 3D view. The whole project is played click by click
 * as text in `project.spec.ts`; here the states that matter for the picture are opened from
 * a stored project, because a software renderer draws only a few frames per second.
 */

const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const app = (page: Page) => page.locator('#app');
const host = (page: Page) => page.locator('.canvas-host');

/** The current phase, played carefully up to its first situation. */
function toSituation(table: Table): Table {
  let current = table;
  for (let guard = 0; current.run.stage !== 'situation'; guard++) {
    if (guard > 2000) throw new Error('phase does not reach its situations');
    current = send(
      current,
      current.run.stage === 'game' ? carefulInput(current) : { type: 'continue' },
    );
  }
  return current;
}

async function floors(page: Page): Promise<number> {
  return Number(await page.getByTestId('debug').getAttribute('data-floors'));
}

async function chooseRated(page: Page, phaseNr: number, rating: string): Promise<void> {
  const id = await screen(page, 'situation').getAttribute('data-situation');
  const situation = CONTENT.phases[phaseNr - 1]?.situationen.find((s) => s.id === id);
  const option = situation?.optionen.find((o) => o.einstufung === rating);
  if (!option) throw new Error(`No ${rating} option in ${id}`);
  await page.locator('.option', { hasText: option.text }).click();
  await expect(screen(page, 'feedback')).toBeVisible();
}

async function next(page: Page): Promise<void> {
  await page.getByTestId('next').click();
}

test('opens the project with its tower in 3D at the plain address (P-01, P-72)', async ({
  page,
}) => {
  test.slow();
  await page.goto('/?quality=1');
  await expect(app(page)).toHaveAttribute('data-mode', 'project');
  await expect(app(page)).toHaveAttribute('data-renderer', '3d');
  await expect(host(page).locator('canvas')).toBeVisible();
  await expect(screen(page, 'project-start')).toBeVisible();
  // The start page is at noon, as in the game of five levels.
  await expect(host(page)).toHaveAttribute('data-time-of-day', 'mittag');
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'briefing')).toBeVisible();
  await expect(host(page)).toHaveAttribute('data-time-of-day', 'morgen');
  await expect(page.getByTestId('hud')).toBeVisible();
  await expect(screen(page, 'error')).toHaveCount(0);
});

test('sets a floor for the game and one per decision, and keeps them over a reload (P-70)', async ({
  page,
}) => {
  test.slow();
  const table = toSituation(open(projectAfter(1)));
  await openWith(page, '/?debug=1&quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'situation')).toBeVisible();
  // Three floors of phase 1, and the floor the game of phase 2 has just set.
  await expect.poll(() => floors(page)).toBe(4);
  await expect(host(page)).toHaveAttribute('data-time-of-day', 'mittag');

  await chooseRated(page, 2, 'gut');
  await expect.poll(() => floors(page)).toBe(5);
  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'feedback')).toBeVisible();
  await expect.poll(() => floors(page)).toBe(5);
  await expect(screen(page, 'error')).toHaveCount(0);
});

test('lets the tower fall with a gauge at zero and builds the phase anew (P-22, P-72)', async ({
  page,
}) => {
  test.slow();
  const frail = withCheckpoint(projectAfter(1), {
    gauges: { budget: 60, zeit: 60, stabilitaet: 30 },
  });
  const table = toSituation(open(frail));
  await openWith(page, '/?debug=1&quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  await chooseRated(page, 2, 'riskant');
  await next(page);
  // One risky decision takes 26 points of stability, two bring a gauge that started at 30 to zero.
  await expect(screen(page, 'situation').or(screen(page, 'phase-result'))).toBeVisible();
  if (await screen(page, 'situation').isVisible()) {
    await chooseRated(page, 2, 'riskant');
    await next(page);
  }
  await expect(screen(page, 'phase-result')).toBeVisible();
  await expect(app(page)).toHaveAttribute('data-stage', 'result');
  await expect(page.getByTestId('result-lead')).toBeVisible();
  await expect(screen(page, 'error')).toHaveCount(0);

  await next(page);
  await expect(screen(page, 'briefing')).toBeVisible();
  // The section of phase 1 stands again; the failed attempt left nothing.
  await expect.poll(() => floors(page)).toBe(3);
  await expect(screen(page, 'error')).toHaveCount(0);
});

test('puts the roof on after phase 5 and closes at night, within the budget of triangles (P-72)', async ({
  page,
}) => {
  test.slow();
  const done = playPhase(open(projectAfter(4)));
  // One input before the evaluation: the last «Weiter» is clicked in the browser.
  const save = { ...done.save, inputs: done.save.inputs.slice(0, -1) };
  await openWith(page, '/?debug=1&quality=1', progressWith(save));
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'feedback')).toBeVisible();
  await expect(host(page)).toHaveAttribute('data-time-of-day', 'nacht');
  await next(page);
  await expect(screen(page, 'phase-result')).toBeVisible();
  await expect.poll(() => floors(page)).toBe(15);

  const debug = page.getByTestId('debug');
  await expect
    .poll(async () => Number(await debug.getAttribute('data-draw-calls')))
    .toBeGreaterThan(0);
  await page.waitForTimeout(1200);
  const triangles = Number(await debug.getAttribute('data-triangles'));
  // T-01: the tallest tower the project can build stays within the limit of step 1.
  expect(triangles).toBeLessThanOrEqual(TUNING.budget.triangles[1]);

  await next(page);
  await expect(screen(page, 'project-final')).toBeVisible();
  await expect(app(page)).toHaveAttribute('data-stage', 'final');
  // G-53: evening first, night a few seconds in; generous for machines that draw slowly.
  await expect(host(page)).toHaveAttribute('data-time-of-day', 'nacht', { timeout: 45_000 });
  await expect(screen(page, 'error')).toHaveCount(0);
  const stored = await page.evaluate((key) => window.localStorage.getItem(key), STORAGE_KEY);
  expect(JSON.parse(stored ?? '{}').project.phaseNr).toBe(6);
});

test('folds the text away to show the tower, and remembers the sound switch (G-63, F-802)', async ({
  page,
}) => {
  test.slow();
  await page.goto('/?quality=1');
  await expect(app(page)).toHaveAttribute('data-sheet', 'open');
  await page.getByTestId('sheet-toggle').click();
  await expect(app(page)).toHaveAttribute('data-sheet', 'collapsed');
  await expect(page.getByTestId('sheet-toggle')).toHaveAttribute('aria-expanded', 'false');
  await page.getByTestId('sheet-toggle').click();
  await expect(app(page)).toHaveAttribute('data-sheet', 'open');

  const mute = page.getByTestId('mute');
  await expect(mute).toHaveAttribute('aria-pressed', 'false');
  await mute.click();
  await expect(mute).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(page.getByTestId('mute')).toHaveAttribute('aria-pressed', 'true');
});

test('keeps every control of the top bar inside the window (N-102)', async ({ page }) => {
  await openWith(page, '/?quality=1', progressWith(projectAfter(2)));
  await page.getByTestId('project-begin').click();
  await expect(page.getByTestId('hud')).toBeVisible();
  const width = page.viewportSize()?.width ?? 0;
  for (const id of [
    'menu',
    'mute',
    'register-open',
    'gauge-budget',
    'gauge-zeit',
    'gauge-stabilitaet',
  ]) {
    const box = await page.getByTestId(id).boundingBox();
    expect(box, id).not.toBeNull();
    expect((box?.x ?? 0) + (box?.width ?? 0), id).toBeLessThanOrEqual(width);
  }
  // The register is still named for screen readers where only its symbol is shown.
  await expect(page.getByTestId('register-open')).toHaveText('Risikoregister');
});

test('runs the 3D view of the project with reduced motion and without WebGL as text (G-05, G-06)', async ({
  page,
}) => {
  test.slow();
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const table = toSituation(open(projectAfter(0)));
  await openWith(page, '/?quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  await chooseRated(page, 1, 'gut');
  await expect(screen(page, 'error')).toHaveCount(0);

  // Without a picture the same project is an ordinary page of text.
  await page.goto('/?renderer=none');
  await expect(app(page)).toHaveAttribute('data-renderer', 'none');
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'feedback')).toBeVisible();
  await expect(page.locator('.canvas-host canvas')).toHaveCount(0);
});

/** A button over a pin that nothing else covers, so a real click reaches it. */
async function clickFreeMarker(page: Page, selector = '.tour-marker'): Promise<string> {
  const markers = page.locator(selector);
  await expect.poll(() => markers.count()).toBeGreaterThan(0);
  const id = await page.evaluate((query) => {
    for (const node of document.querySelectorAll<HTMLElement>(query)) {
      const box = node.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (hit === node) return node.dataset.marker ?? null;
    }
    return null;
  }, selector);
  if (!id) throw new Error('every marker is covered');
  await page.locator(`.tour-marker[data-marker="${id}"]`).click();
  return id;
}

test('plays the exploration on the building site: a place is picked in the picture (P-76, P-116)', async ({
  page,
}) => {
  test.slow();
  let table = open(projectAfter(0));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  await openWith(page, '/?quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  const game = screen(page, 'game');
  await expect(game).toHaveAttribute('data-view', 'site');
  await expect(app(page)).toHaveAttribute('data-site', 'true');
  // P-118: one pin per clue of the first place, each with its button.
  const exploration = table.run.game as ErkundungState;
  const drawn = exploration.clues.filter((c) => !isLocked(exploration, c.ort)).length;
  expect(drawn).toBeGreaterThan(1);
  expect(drawn).toBeLessThan(exploration.clues.length);
  await expect(page.locator('.tour-marker')).toHaveCount(drawn);
  await expect(page.getByTestId('erk-place')).toHaveAttribute('data-opened', '1');
  const steps = Number(await page.getByTestId('erk-steps').getAttribute('data-value'));

  const picked = await clickFreeMarker(page);
  await expect(game).toHaveAttribute('data-view', 'clue');
  await page.getByTestId('erk-enter-0').click();
  // P-103: the answer stands on the card, and Enter leads back to the site.
  await expect(page.getByTestId('erk-answer')).toHaveAttribute('data-verdict', /right|wrong/);
  await page.keyboard.press('Enter');
  await expect(game).toHaveAttribute('data-view', 'site');
  await expect(page.getByTestId('erk-steps')).toHaveAttribute('data-value', String(steps - 1));
  await expect(page.getByTestId('erk-entries')).toHaveAttribute('data-value', '1');

  // The same flight by keyboard: the list names every place (M-04).
  // P-116: the list is open without a click, and can be folded away.
  await expect(page.getByTestId('erk-all')).toHaveAttribute('open', '');
  await page.getByTestId('erk-all').locator('summary').click();
  await expect(page.locator('[data-testid^="erk-fly-"]').first()).toBeHidden();
  await page.getByTestId('erk-all').locator('summary').click();
  const other = page.locator(`[data-testid^="erk-fly-"]:not([data-testid="erk-fly-${picked}"])`);
  await other.first().focus();
  await page.keyboard.press('Enter');
  await expect(game).toHaveAttribute('data-view', 'clue');
  await expect(page.getByTestId('erk-steps')).toHaveCount(0);

  // A reload leads back to the open place; the pins are there again.
  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(game).toHaveAttribute('data-view', 'clue');
  await expect(page.locator('.tour-marker')).toHaveCount(drawn);
  await page.getByTestId('erk-back').click();
  await expect(page.getByTestId('erk-steps')).toHaveAttribute('data-value', String(steps - 2));
  // The next place brings its pins; those already there stay.
  await page.getByTestId('erk-next-place').click();
  await expect(page.getByTestId('erk-place')).toHaveAttribute('data-opened', '2');
  await expect.poll(() => page.locator('.tour-marker').count()).toBeGreaterThan(drawn);
  await expect(screen(page, 'error')).toHaveCount(0);
});

test('takes the pins away when the game is over or the register is opened (P-76)', async ({
  page,
}) => {
  test.slow();
  let table = open(projectAfter(0));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  await openWith(page, '/?quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  await expect.poll(() => page.locator('.tour-marker').count()).toBeGreaterThan(0);
  await page.getByTestId('register-open').click();
  await expect(app(page)).toHaveAttribute('data-site', 'false');
  await expect(page.locator('.tour-marker')).toHaveCount(0);
  await page.getByTestId('register-open').click();
  await expect.poll(() => page.locator('.tour-marker').count()).toBeGreaterThan(0);
  await page.getByTestId('erk-finish').click();
  await expect(screen(page, 'game')).toHaveAttribute('data-view', 'review');
  await page.getByTestId('next').click();
  await expect(screen(page, 'situation')).toBeVisible();
  await expect(page.locator('.tour-marker')).toHaveCount(0);
  await expect(screen(page, 'error')).toHaveCount(0);
});

test('plays the matrix on the slab: a field answers both questions, the card sets the crate down (P-78, P-166)', async ({
  page,
}) => {
  test.slow();
  let table = open(projectAfter(1));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  await openWith(page, '/?quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  const game = screen(page, 'game');
  const crates = page.locator('.tour-marker[data-kind="crate"]');
  const fields = page.locator('.tour-marker[data-kind="field"]');
  const note = page.locator('.site-label[data-marker="note:strain"]');
  await expect(game).toHaveAttribute('data-matrix-stage', 'sort');
  await expect(app(page)).toHaveAttribute('data-site', 'true');
  // The slab starts empty: the cards come one at a time.
  await expect(fields).toHaveCount(9);
  await expect(crates).toHaveCount(0);
  await expect(note).toHaveText('Wohin gehört Karte 1?');

  // A field answers both questions: the crate floats there, nothing is set down yet.
  await expect(page.getByTestId('matrix-place')).toBeDisabled();
  await clickFreeMarker(page, '.tour-marker[data-kind="field"]');
  await expect(page.getByTestId('matrix-aim')).toBeVisible();
  await expect(crates).toHaveCount(1);
  await expect(crates).toHaveAttribute('data-state', 'current');
  await expect(page.getByTestId('matrix-answer')).toHaveCount(0);

  // The card sets it down, and the answer comes at once, in the card and at the slab.
  await page.getByTestId('matrix-place').click();
  await expect(page.getByTestId('matrix-answer')).toBeVisible();
  const level = await page.getByTestId('matrix-strain').getAttribute('data-level');
  await expect(note).toHaveAttribute('data-state', level ?? '');
  await expect(fields).toHaveCount(0);
  await page.getByTestId('matrix-next').click();
  await expect(fields).toHaveCount(9);
  await expect(crates).toHaveCount(1);
  await expect(note).toHaveText('Wohin gehört Karte 2?');

  // The same by keyboard: 1 to 3 answer the open question, Enter sets the card down (M-04).
  await page.keyboard.press('1');
  await page.keyboard.press('3');
  await expect(crates).toHaveCount(2);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('matrix-answer')).toBeVisible();

  // After a reload the answer is on show again, with both crates on the slab.
  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(page.getByTestId('matrix-answer')).toBeVisible();
  await expect(crates).toHaveCount(2);
  await expect(fields).toHaveCount(0);
  await expect(screen(page, 'error')).toHaveCount(0);
});

test('builds before the storm: parts are set, changed in the picture and tested by the waves (P-79, P-215)', async ({
  page,
}) => {
  test.slow();
  let table = open(projectAfter(2));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  const top = (table.run.game as MassnahmenState).top;
  await openWith(page, '/?quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  const game = screen(page, 'game');
  // P-201: the game starts at the first risk.
  await expect(game).toHaveAttribute('data-stage', 'risiko');
  await expect(app(page)).toHaveAttribute('data-site', 'true');
  // Nothing can be picked in the picture before the plan stands.
  await expect(page.locator('.tour-marker')).toHaveCount(0);

  const budget = Number(await page.getByTestId('reserve-budget').getAttribute('data-value'));
  // The first part by keyboard (M-04).
  await page.getByTestId('strategy-vermindern').focus();
  await page.keyboard.press('Enter');
  if (top.length > 1) {
    await expect(page.getByTestId('risk-progress')).toHaveText(`Risiko 2 von ${top.length}`);
    // The reserve has shrunk with the part.
    const left = Number(await page.getByTestId('reserve-budget').getAttribute('data-value'));
    expect(left).toBeLessThanOrEqual(budget);
  }
  for (let i = 1; i < top.length; i++) {
    await expect(page.getByTestId('risk-progress')).toHaveText(`Risiko ${i + 1} von ${top.length}`);
    await page.getByTestId('strategy-akzeptieren').click();
  }
  await expect(game).toHaveAttribute('data-stage', 'uebersicht');

  // In the overview every plot has its button; one of them reopens the choice for its risk.
  await expect(page.locator('.tour-marker[data-kind="plot"]')).toHaveCount(top.length);
  const picked = await clickFreeMarker(page, '.tour-marker[data-kind="plot"]');
  await expect(game).toHaveAttribute('data-stage', 'risiko');
  await page.getByTestId('massnahmen-fold').locator('summary').click();
  await expect(page.getByTestId('risk')).toHaveAttribute('data-risk', picked.replace('plot:', ''));
  await page.getByTestId('strategy-akzeptieren').click();
  await expect(game).toHaveAttribute('data-stage', 'uebersicht');

  // After a reload the plan is still there; then the storm comes wave by wave.
  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(page.locator('.tour-marker[data-kind="plot"]')).toHaveCount(top.length);
  await page.getByTestId('launch').click();
  await expect(game).toHaveAttribute('data-stage', 'zeitraffer');
  await expect(page.locator('.tour-marker')).toHaveCount(0);
  await page.getByTestId('next').click();
  await expect(page.getByTestId('wave')).toHaveAttribute('data-section', '1');
  await expect(screen(page, 'error')).toHaveCount(0);
});

test('keeps the crack watch: a sign is tapped, decided, and grows over the weeks (P-80, P-267)', async ({
  page,
}) => {
  test.slow();
  let table = open(projectAfter(3));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  const start = table.run.game as LeitstandState;
  await openWith(page, '/?quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  const game = screen(page, 'game');
  await expect(game).toHaveAttribute('data-week', '1');
  await expect(app(page)).toHaveAttribute('data-site', 'true');
  // One sign per report, each with the number it has in the card.
  const signs = page.locator('.tour-marker[data-kind="sign"]');
  await expect(signs).toHaveCount(start.reports.length);
  await expect(signs.first()).toHaveText(/^[1-4]$/);
  // Every sign lies above the card, also on a phone, so a finger reaches it.
  const panel = await page.locator('.panel').boundingBox();
  const narrow = (page.viewportSize()?.width ?? 0) < 900;
  for (const box of await signs.evaluateAll((nodes) =>
    nodes.map((node) => node.getBoundingClientRect().toJSON() as { top: number; bottom: number }),
  )) {
    expect(box.top).toBeGreaterThanOrEqual(0);
    if (narrow && panel) expect(box.bottom).toBeLessThanOrEqual(panel.y + 8);
  }

  // A tap sends an inspector: the finding is in the card, the decision is made there.
  const picked = await clickFreeMarker(page, '.tour-marker[data-kind="sign"]');
  const n = Number(await page.locator(`.tour-marker[data-marker="${picked}"]`).textContent());
  await expect(page.getByTestId('checks-left')).toHaveAttribute('data-count', '1');
  await expect(page.getByTestId(`finding-${n}`)).toBeVisible();
  await page.getByTestId(`decide-${n}-nichts`).click();
  await expect(page.getByTestId(`feedback-${n}`)).toBeVisible();

  // After a reload the week is as it was; the next week brings new signs.
  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(page.getByTestId('checks-left')).toHaveAttribute('data-count', '1');
  await expect(signs).toHaveCount(start.reports.length);
  await page.getByTestId('next').click();
  await expect(game).toHaveAttribute('data-week', '2');
  await expect.poll(() => signs.count()).toBeGreaterThan(0);
  await expect(screen(page, 'error')).toHaveCount(0);
});

test('inspects the annex with the hammer: a part is knocked on in the picture and judged (P-81, P-312)', async ({
  page,
}) => {
  test.slow();
  let table = open(projectAfter(4));
  while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
  const start = table.run.game as UntersuchungState;
  await openWith(page, '/?quality=1', progressWith(table.save));
  await page.getByTestId('project-begin').click();
  const game = screen(page, 'game');
  await expect(app(page)).toHaveAttribute('data-site', 'true');
  // Nothing to knock on before the case is opened.
  await expect(page.locator('.tour-marker')).toHaveCount(0);
  await page.getByTestId('next').click();
  await expect(game).toHaveAttribute('data-evidence', start.evidenceIds[0] ?? '');

  // Only the part on the table has a button; a tap knocks on it.
  const parts = page.locator('.tour-marker[data-kind="part"]');
  await expect(parts).toHaveCount(1);
  await expect(parts).toHaveAttribute('data-marker', `part:${start.evidenceIds[0]}`);
  const left = Number(await page.getByTestId('check').getAttribute('data-left'));
  await clickFreeMarker(page, '.tour-marker[data-kind="part"]');
  await expect(page.getByTestId('check-result')).toBeVisible();
  await expect(page.getByTestId('check')).toHaveAttribute('data-left', String(left - 1));
  // A part that is knocked on offers no second knock.
  await expect(parts).toHaveCount(0);

  // The finding by keyboard (keys 1 to 4), then the next part is on the table.
  await page.keyboard.press('4');
  await expect(page.getByTestId('verdict-points')).toBeVisible();
  await page.getByTestId('next').click();
  await expect(game).toHaveAttribute('data-evidence', start.evidenceIds[1] ?? '');
  await expect(parts).toHaveAttribute('data-marker', `part:${start.evidenceIds[1]}`);

  await page.reload();
  await page.getByTestId('project-begin').click();
  await expect(game).toHaveAttribute('data-evidence', start.evidenceIds[1] ?? '');
  await expect(parts).toHaveCount(1);
  await expect(screen(page, 'error')).toHaveCount(0);
});

/**
 * Phase 2 at its fullest: every card but the last is rated, so their crates stand on the slab
 * while the fields are still offered for the last one.
 */
function toLastCard(table: Table): Table {
  let current = table;
  for (let guard = 0; guard < 200; guard++) {
    const state = current.run.game as MatrixState;
    if (!state.judged && state.cards.filter((card) => !card.decided).length <= 1) return current;
    current = send(current, carefulInput(current));
  }
  throw new Error('the matrix does not reach its last card');
}

/** What brings a game to the state with the most buttons in the picture; null where they are there at once. */
const TO_BUTTONS: readonly ({ type: string } | ((table: Table) => Table) | null)[] = [
  null,
  toLastCard,
  { type: 'adoptAi' },
  null,
  { type: 'openCase' },
];

/**
 * Projects to try per phase. In phase 2 the seed decides how many crates share a field once
 * they stand on their true fields; with several seeds three or four of them do, which once
 * put a crate over the button of the field behind.
 */
const REACH_SEEDS: readonly (readonly number[])[] = [
  [4711],
  [4711, 2, 3, 4, 6, 7, 12],
  [4711],
  [4711],
  [4711],
];

for (const [index, first, seed] of TO_BUTTONS.flatMap((input, phase) =>
  (REACH_SEEDS[phase] ?? [4711]).map((s) => [phase, input, s] as const),
)) {
  test(`keeps the game of phase ${index + 1} in reach of a finger: every button in the picture is free and above the card (P-76, seed ${seed})`, async ({
    page,
  }) => {
    test.slow();
    let table = open(projectAfter(index, seed));
    while (table.run.stage !== 'game') table = send(table, { type: 'continue' });
    if (typeof first === 'function') table = first(table);
    else if (first) table = send(table, first);
    await openWith(page, '/?quality=1', progressWith(table.save));
    await page.getByTestId('project-begin').click();
    await expect(app(page)).toHaveAttribute('data-site', 'true');
    const markers = page.locator('.tour-marker');
    await expect.poll(() => markers.count()).toBeGreaterThan(0);
    const upright = (page.viewportSize()?.width ?? 0) < (page.viewportSize()?.height ?? 0);
    // The camera may still be moving; the buttons follow it.
    await expect
      .poll(
        () =>
          page.evaluate((narrow) => {
            const panel = document.querySelector('.panel')?.getBoundingClientRect();
            const problems: string[] = [];
            for (const node of document.querySelectorAll<HTMLElement>('.tour-marker')) {
              // P-166: a crate that only shows where a card stands takes no tap; the field
              // below it does, and that one must be free.
              if (getComputedStyle(node).pointerEvents === 'none') continue;
              const box = node.getBoundingClientRect();
              const x = box.left + box.width / 2;
              const y = box.top + box.height / 2;
              const id = node.dataset.marker ?? '';
              if (document.elementFromPoint(x, y) !== node) problems.push(`${id} is covered`);
              if (x < 0 || x > innerWidth || y < 0) problems.push(`${id} is outside`);
              if (narrow && panel && y > panel.top) problems.push(`${id} is under the card`);
            }
            return problems;
          }, upright),
        { timeout: 15_000 },
      )
      .toEqual([]);
    // On a phone the card leaves at least half of the window to the picture.
    if (upright) {
      const panel = await page.locator('.panel').boundingBox();
      expect(panel?.y ?? 0).toBeGreaterThanOrEqual((page.viewportSize()?.height ?? 0) * 0.5);
    }
  });
}

test('shows the building site above the card while a long text is read (G-04, D-04)', async ({
  page,
}) => {
  test.slow();
  // The briefing of phase 1 is longer than the card on a phone: the card scrolls. An opaque
  // card that scrolls once made the browser drop the picture above it and show bare sky.
  await openWith(page, '/?quality=1', progressWith(projectAfter(0)));
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'briefing')).toBeVisible();
  const panel = await page.locator('.panel').boundingBox();
  const bar = await page.locator('.top-bar').boundingBox();
  const size = page.viewportSize() ?? { width: 0, height: 0 };
  const upright = size.width < size.height;
  // The strip of picture that nothing covers: above the card on a phone, beside it otherwise.
  const right = upright ? size.width - 20 : (panel?.x ?? size.width) - 20;
  const top = (bar?.y ?? 0) + (bar?.height ?? 0) + 10;
  const bottom = upright ? (panel?.y ?? size.height) - 10 : size.height - 20;
  const y = Math.round((top + bottom) / 2);
  await expect
    .poll(
      async () => {
        const pixels = decodePng(await page.screenshot());
        const colours = new Set<string>();
        for (let x = 30; x < right; x += 12) colours.add(pixels.at(x, y).join(','));
        // Bare sky is one colour along a row; a street, a lot and houses are many.
        return colours.size;
      },
      { timeout: 20_000 },
    )
    .toBeGreaterThan(4);
});
