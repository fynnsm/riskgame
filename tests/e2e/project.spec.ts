import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { Rating } from '../../src/content/schema.ts';
import { BALANCE } from '../../src/core/balance.ts';
import { phaseStartGauges } from '../../src/core/project/project.ts';
import { emptyRegister, standardRegister } from '../../src/core/project/register.ts';
import { drawRisks } from '../../src/core/project/register.ts';
import { exploreCarefully } from './support/erkundung.ts';
import { playLeitstandCarefully } from './support/leitstand.ts';
import { playMatrix } from './support/phase-matrix.ts';
import { playMassnahmen } from './support/phase-massnahmen.ts';
import { openWith, STORAGE_KEY } from './support/progress.ts';
import {
  CONTENT,
  open,
  playPhase,
  progressWith,
  projectAfter,
  withCheckpoint,
} from './support/project.ts';
import { investigate } from './support/untersuchung.ts';

/**
 * The project in five phases is what the address opens (P-01). These tests play it as text
 * (G-06); `project-3d.spec.ts` checks the tower in the 3D view.
 */
const PROJECT = '/?renderer=none';
const SEED = 4711;

const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const gauge = (page: Page, key: string) => page.getByTestId(`gauge-${key}`);
const next = (page: Page) => page.getByTestId('next').click();

async function begin(page: Page): Promise<void> {
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'briefing')).toBeVisible();
}

/**
 * From the briefing of a phase to its first situation: theory, then the game or its
 * placeholder. Phase 1 is explored carefully; it must be the first phase of a project
 * started with SEED. `careful` false plays the matrix badly, for the tests that need a failure.
 */
async function toFirstSituation(page: Page, phaseNr: number, careful = true): Promise<void> {
  await expect(screen(page, 'briefing')).toBeVisible();
  await next(page);
  const cards = CONTENT.phases[phaseNr - 1]?.theorie.length ?? 0;
  for (let i = 0; i < cards; i++) {
    await expect(screen(page, 'theory')).toBeVisible();
    await next(page);
  }
  await expect(screen(page, 'game')).toBeVisible();
  // Phases 1, 2, 3 and 5 have their games; the others still show their placeholder.
  if (phaseNr === 1) await exploreCarefully(page, projectAfter(0, SEED));
  else if (phaseNr === 2) await playMatrix(page, careful ? 'truth' : 'ai');
  else if (phaseNr === 3) await playMassnahmen(page);
  else if (phaseNr === 4) await playLeitstandCarefully(page);
  else if (phaseNr === 5) await investigate(page);
  else {
    await expect(page.getByTestId('placeholder')).toBeVisible();
    await next(page);
  }
  await expect(screen(page, 'situation')).toBeVisible();
}

async function choose(page: Page, phaseNr: number, rating: Rating): Promise<void> {
  const id = await screen(page, 'situation').getAttribute('data-situation');
  const situation = CONTENT.phases[phaseNr - 1]?.situationen.find((s) => s.id === id);
  const option = situation?.optionen.find((o) => o.einstufung === rating);
  if (!option) throw new Error(`No ${rating} option in ${id}`);
  await page.locator('.option', { hasText: option.text }).click();
  await expect(screen(page, 'feedback')).toBeVisible();
}

/** Decides all situations of the phase with this rating and stops at its evaluation. */
async function decideAll(page: Page, phaseNr: number, rating: Rating): Promise<void> {
  const rounds = CONTENT.phases[phaseNr - 1]?.situationenProDurchgang ?? 0;
  for (let i = 0; i < rounds; i++) {
    await choose(page, phaseNr, rating);
    await next(page);
  }
  await expect(screen(page, 'phase-result')).toBeVisible();
}

async function gaugeValues(page: Page): Promise<Record<string, number>> {
  const values: Record<string, number> = {};
  for (const key of ['budget', 'zeit', 'stabilitaet']) {
    values[key] = Number(await gauge(page, key).getAttribute('data-value'));
  }
  return values;
}

async function storedProject(page: Page): Promise<Record<string, unknown> | null> {
  return page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { project: Record<string, unknown> | null }).project : null;
  }, STORAGE_KEY);
}

test('leads through all five phases to the end of the project', async ({ page }) => {
  // The games of the phases are played click by click; the whole project needs more than the default time.
  test.slow();
  await page.goto(`${PROJECT}&seed=${SEED}`);
  await expect(page.locator('#app')).toHaveAttribute('data-mode', 'project');
  await expect(page.locator('#app')).toHaveAttribute('data-renderer', 'none');
  await expect(screen(page, 'project-start')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(CONTENT.project.titel);
  await expect(page.getByTestId('phase-list').locator('li')).toHaveText(
    CONTENT.phases.map((p) => p.titel),
  );
  // Before the project starts there is no register to open.
  await expect(page.getByTestId('register-open')).toBeHidden();
  await begin(page);

  const draw = drawRisks(CONTENT.project, SEED);
  for (let phaseNr = 1; phaseNr <= 5; phaseNr++) {
    await expect(page.locator('#app')).toHaveAttribute('data-phase', String(phaseNr));
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      CONTENT.phases[phaseNr - 1]?.titel ?? '',
    );
    await toFirstSituation(page, phaseNr);
    await decideAll(page, phaseNr, 'gut');
    await expect(screen(page, 'phase-result')).toHaveAttribute('data-outcome', 'completed');
    await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', '3');

    // The register grows with the phases and stays reachable all the time (P-11).
    await page.getByTestId('register-open').click();
    await expect(screen(page, 'register')).toBeVisible();
    await expect(page.getByTestId('register-count')).toHaveAttribute(
      'data-count',
      String(standardRegister(CONTENT.project, draw, phaseNr).entries.length),
    );
    await page.getByTestId('register-close').click();
    await expect(screen(page, 'phase-result')).toBeVisible();
    await next(page);
  }

  await expect(screen(page, 'project-final')).toBeVisible();
  await expect(page.getByTestId('project-stars')).toHaveAttribute('data-stars', '15');
  await expect(page.getByTestId('phase-results').locator('li')).toHaveCount(5);
  await expect(page.getByTestId('lifecycle').locator('li')).toHaveCount(draw.echt.length);

  // The finished project survives a reload and can be started anew.
  await page.reload();
  await expect(screen(page, 'project-start')).toBeVisible();
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'project-final')).toBeVisible();
  await page.getByTestId('project-restart').click();
  await expect(screen(page, 'project-start')).toBeVisible();
  expect(await storedProject(page)).toBeNull();
});

test('carries gauges into the next phase and adds the tranche (P-20)', async ({ page }) => {
  await page.goto(`${PROJECT}&seed=${SEED}`);
  await begin(page);
  await toFirstSituation(page, 1);
  await decideAll(page, 1, 'gut');
  const closing = await gaugeValues(page);
  await next(page);
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '2');
  const expected = phaseStartGauges(
    { budget: closing.budget ?? 0, zeit: closing.zeit ?? 0, stabilitaet: closing.stabilitaet ?? 0 },
    2,
  );
  expect(await gaugeValues(page)).toEqual(expected);
  expect(closing).toEqual(playPhase(open(projectAfter(0, SEED))).run.gauges);
});

test('starts only the phase again when the acceptance fails (P-22, P-24)', async ({ page }) => {
  const before = projectAfter(1);
  await openWith(page, PROJECT, progressWith(before));
  await page.getByTestId('project-begin').click();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '2');
  const start = await gaugeValues(page);
  await toFirstSituation(page, 2, false);
  await decideAll(page, 2, 'vertretbar');
  await expect(screen(page, 'phase-result')).toHaveAttribute('data-outcome', 'rejected');
  await expect(page.getByTestId('result-lead')).toContainText('Die Phase beginnt neu');
  await next(page);

  // Phase 2 again, with the gauges it started with; phase 1 stays passed.
  await expect(screen(page, 'briefing')).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '2');
  expect(await gaugeValues(page)).toEqual(start);
  expect(await storedProject(page)).toMatchObject({ phaseNr: 2, attempt: 1, inputs: [] });
  // Seen once, the theory can be skipped on the second attempt.
  await next(page);
  await page.getByTestId('skip-theory').click();
  await expect(screen(page, 'game')).toBeVisible();
});

test('lets a section collapse and restarts that phase, not the project (P-22)', async ({
  page,
}) => {
  const weak = withCheckpoint(projectAfter(2), {
    gauges: { budget: 60, zeit: 60, stabilitaet: BALANCE.project.phaseStartFloor },
  });
  const expected = playPhase(open(weak), 'riskant').run;
  expect(expected.outcome).toBe('collapsed');
  await openWith(page, PROJECT, progressWith(weak));
  await page.getByTestId('project-begin').click();
  await toFirstSituation(page, 3);
  for (let i = 0; i < expected.history.length; i++) {
    await choose(page, 3, 'riskant');
    await next(page);
  }
  await expect(screen(page, 'phase-result')).toHaveAttribute('data-outcome', 'collapsed');
  await expect(gauge(page, 'stabilitaet')).toHaveAttribute('data-value', '0');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Abschnitt eingestürzt');
  await next(page);
  await expect(screen(page, 'briefing')).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '3');
  await expect(gauge(page, 'stabilitaet')).toHaveAttribute(
    'data-value',
    String(BALANCE.project.phaseStartFloor),
  );
  expect(await storedProject(page)).toMatchObject({
    phaseNr: 3,
    attempt: 1,
    results: { length: 2 },
  });
});

test('offers missed risks at the start of phase 2 for some time (P-23)', async ({ page }) => {
  const forgetful = withCheckpoint(projectAfter(1), { register: emptyRegister() });
  await openWith(page, PROJECT, progressWith(forgetful));
  await page.getByTestId('project-begin').click();
  const zeit = (await gaugeValues(page)).zeit ?? 0;
  await next(page);
  await expect(screen(page, 'late-report')).toBeVisible();
  const { maxRisks, costTime } = BALANCE.project.lateReport;
  await expect(page.getByTestId('late-risks').locator('li')).toHaveCount(maxRisks);
  await page.getByTestId('late-add-1').click();
  await expect(page.getByTestId('late-added')).toHaveCount(1);
  await expect(gauge(page, 'zeit')).toHaveAttribute('data-value', String(zeit - costTime));
  await page.getByTestId('register-open').click();
  await expect(page.getByTestId('register-count')).toHaveAttribute('data-count', '1');
  await page.getByTestId('register-close').click();
  await next(page);
  await expect(screen(page, 'theory')).toBeVisible();
});

test('continues exactly where a reload interrupted the phase (P-50, P-51)', async ({ page }) => {
  await page.goto(`${PROJECT}&seed=${SEED}`);
  await begin(page);
  await toFirstSituation(page, 1);
  await choose(page, 1, 'gut');
  const before = await gaugeValues(page);
  const explanation = await page.getByTestId('explanation').textContent();

  await page.reload();
  await expect(screen(page, 'project-start')).toBeVisible();
  await expect(page.getByTestId('project-begin')).toHaveText('Weiterspielen');
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'feedback')).toBeVisible();
  await expect(page.getByTestId('explanation')).toHaveText(explanation ?? '');
  expect(await gaugeValues(page)).toEqual(before);

  // The second situation is the one the seed drew, not a new one.
  await next(page);
  const expected = open(projectAfter(0, SEED)).run.situationIds[1];
  await expect(screen(page, 'situation')).toHaveAttribute('data-situation', expected ?? '');
});

test('gives up a stored project that no longer fits and says so (F-704)', async ({ page }) => {
  const stale = { ...projectAfter(1), projectId: 'projekt-99' };
  await openWith(page, PROJECT, progressWith(stale));
  await expect(screen(page, 'project-start')).toBeVisible();
  await expect(page.getByTestId('notices')).toContainText('Projekt');
  await expect(page.getByTestId('project-begin')).toHaveText('Projekt starten');
  expect(await storedProject(page)).toBeNull();
});

test('gives up only the attempt if its inputs cannot be played again (F-704)', async ({ page }) => {
  const odd = { ...projectAfter(1), inputs: [{ type: 'choose', optionId: 'A' }] };
  await openWith(page, PROJECT, progressWith(odd));
  await expect(page.getByTestId('notices')).toBeVisible();
  await page.getByTestId('project-begin').click();
  await expect(screen(page, 'briefing')).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '2');
  expect(await storedProject(page)).toMatchObject({
    phaseNr: 2,
    inputs: [],
    results: { length: 1 },
  });
});

test('starts cleanly with a hint if the stored progress is damaged (F-704)', async ({ page }) => {
  await page.goto(PROJECT);
  // The project loads on demand: wait for it, or it would read and replace the damaged state at once.
  await expect(screen(page, 'project-start')).toBeVisible();
  await page.evaluate((key) => {
    window.localStorage.setItem(key, '{"version":4,"project":"<img onerror=alert(1)>"');
  }, STORAGE_KEY);
  await page.reload();
  await expect(screen(page, 'project-start')).toBeVisible();
  await expect(page.getByTestId('notices')).toContainText('beschädigt');
  await begin(page);
});

test('is playable by keyboard alone (N-104)', async ({ page }) => {
  await page.goto(`${PROJECT}&seed=${SEED}`);
  await expect(screen(page, 'project-start')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(screen(page, 'briefing')).toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  for (const stage of ['theory', 'theory', 'game']) {
    await page.keyboard.press('Enter');
    await expect(page.locator('#app')).toHaveAttribute('data-stage', stage);
  }
  // Enter does not end the exploration by accident (P-112); its own keys are tested in
  // phase-erkundung.spec.ts. Here the keyboard leaves it the direct way.
  await page.getByTestId('erk-finish').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-view="review"]')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.locator('#app')).toHaveAttribute('data-stage', 'situation');
  await page.keyboard.press('2');
  await expect(screen(page, 'feedback')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(screen(page, 'situation')).toBeVisible();
  await page.keyboard.press('1');
  await page.keyboard.press('Enter');
  await expect(screen(page, 'phase-result')).toBeVisible();
});

test('shows the error report with the replay of the project and copies it (L-07)', async ({
  page,
}) => {
  await page.goto(`${PROJECT}&seed=${SEED}`);
  await begin(page);
  await toFirstSituation(page, 1);
  await choose(page, 1, 'gut');

  await page.getByTestId('menu').click();
  const report = page.getByTestId('report');
  await expect(report).toBeVisible();
  const text = await report.inputValue();
  expect(text).toContain('Risk Tower Fehlerbericht');
  expect(text).toContain('Projekt: projekt-1, Phase 1, Versuch 1, Abschnitt feedback');
  expect(text).toContain(`PROJEKT-REPLAY: {"projectId":"projekt-1","seed":${SEED},"phaseNr":1`);
  expect(text).toContain('choice.made');
  expect(text).toContain('phase.game.finish');

  await page.getByTestId('copy-report').click();
  await expect(page.getByTestId('copy-status')).toContainText('Zwischenablage');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(text);
  await page.getByTestId('menu-back').click();
  await expect(screen(page, 'feedback')).toBeVisible();
});

test('resets the project only after asking, and leaves the levels alone', async ({ page }) => {
  await openWith(page, PROJECT, progressWith(projectAfter(1)));
  await page.getByTestId('project-begin').click();
  await page.getByTestId('menu').click();
  await page.getByTestId('project-reset').click();
  await expect(screen(page, 'confirm-reset')).toBeVisible();
  await page.getByTestId('reset-no').click();
  await expect(screen(page, 'menu')).toBeVisible();
  expect(await storedProject(page)).not.toBeNull();
  await page.getByTestId('project-reset').click();
  await page.getByTestId('reset-yes').click();
  await expect(screen(page, 'project-start')).toBeVisible();
  await expect(page.getByTestId('project-begin')).toHaveText('Projekt starten');
  expect(await storedProject(page)).toBeNull();
});

test('keeps the game with five levels under its own address and links both ways (P-01)', async ({
  page,
}) => {
  await page.goto('/?klassik=1&renderer=none');
  await expect(screen(page, 'city')).toBeVisible();
  await expect(page.locator('#app')).not.toHaveAttribute('data-mode', 'project');
  await page.getByTestId('menu').click();
  await page.getByTestId('project-link').click();
  await expect(screen(page, 'project-start')).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-mode', 'project');
  await page.getByTestId('menu').click();
  await page.getByTestId('classic-link').click();
  await expect(screen(page, 'city')).toBeVisible();
});

test('still opens the project under the address it had while it was built (P-01)', async ({
  page,
}) => {
  await page.goto('/?projekt=1&renderer=none');
  await expect(screen(page, 'project-start')).toBeVisible();
  await expect(page.getByTestId('tower-hint')).toBeVisible();
});

test('shows every column of the register without sideways scrolling (P-11)', async ({ page }) => {
  await openWith(page, PROJECT, progressWith(projectAfter(3)));
  await page.getByTestId('project-begin').click();
  await page.getByTestId('register-open').click();
  const table = page.getByTestId('register-table');
  await expect(table).toBeVisible();
  const first = table.locator('tbody tr').first();
  // Rating, measure and status of an entry are all within the visible width.
  const width = page.viewportSize()?.width ?? 0;
  for (const cell of await first.locator('th, td').all()) {
    await expect(cell).toBeVisible();
    const box = await cell.boundingBox();
    expect(box).not.toBeNull();
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width);
  }
  expect(
    await page.evaluate(() => {
      const panel = document.querySelector('.panel');
      return panel ? panel.scrollWidth <= panel.clientWidth : false;
    }),
  ).toBe(true);
});
