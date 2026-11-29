import type { Page } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { Rating } from '../../src/content/schema.ts';
import { BALANCE } from '../../src/core/balance.ts';
import type { ProjectSave } from '../../src/core/project/project.ts';
import {
  addEntry,
  drawRisks,
  emptyRegister,
  flagAiUnchecked,
  rateEntry,
  standardRegister,
} from '../../src/core/project/register.ts';
import { openWith, STORAGE_KEY } from './support/progress.ts';
import { CONTENT, progressWith, projectAfter, withCheckpoint } from './support/project.ts';
import {
  EVIDENCE,
  expectStage,
  game,
  investigate,
  judgeAll,
  nameCause,
  SPIEL,
  truthOnTable,
} from './support/untersuchung.ts';

/** Phase 5, «Untersuchung» (P-300 ff.): the expert opinion on the failed neighbouring project. */
const PROJECT = '/?renderer=none';
const B = BALANCE.project.phases.untersuchung;
const PHASE = CONTENT.phases[4];

const screen = (page: Page, name: string) => page.locator(`[data-screen="${name}"]`);
const next = (page: Page) => page.getByTestId('next').click();
const gaugeValue = async (page: Page, key: string) =>
  Number(await page.getByTestId(`gauge-${key}`).getAttribute('data-value'));

/** Opens a stored project at phase 5 and goes through briefing and theory to the game. */
async function toGame(
  page: Page,
  save: ProjectSave = projectAfter(4),
  url = PROJECT,
): Promise<void> {
  await openWith(page, url, progressWith(save));
  await page.getByTestId('project-begin').click();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '5');
  await expect(screen(page, 'briefing')).toBeVisible();
  await next(page);
  for (let i = 0; i < (PHASE?.theorie.length ?? 0); i++) {
    await expect(screen(page, 'theory')).toBeVisible();
    await next(page);
  }
  await expectStage(page, 'brief');
}

async function decideAll(page: Page, rating: Rating): Promise<void> {
  for (let i = 0; i < (PHASE?.situationenProDurchgang ?? 0); i++) {
    const id = await screen(page, 'situation').getAttribute('data-situation');
    const option = PHASE?.situationen
      .find((s) => s.id === id)
      ?.optionen.find((o) => o.einstufung === rating);
    if (!option) throw new Error(`No ${rating} option in ${id}`);
    await page.locator('.option', { hasText: option.text }).click();
    await expect(screen(page, 'feedback')).toBeVisible();
    await next(page);
  }
}

test('leads through the whole investigation to the end of the project (P-300)', async ({
  page,
}) => {
  // The register a careful player keeps still follows the AI where the checks of phase 2 ran
  // out, so the clean report needs the register in which every rating was checked.
  const base = projectAfter(4);
  const register = standardRegister(CONTENT.project, drawRisks(CONTENT.project, base.seed), 4);
  await toGame(page, withCheckpoint(base, { register }));
  await expect(page.getByTestId('case')).toContainText(SPIEL.fall.titel);
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
  await next(page);

  await expectStage(page, 'evidence');
  await expect(page.locator('.eyebrow')).toContainText(`Beweisstück 1 von ${EVIDENCE}`);
  // Players do not see which content is a draft; authors do (F-906).
  await expect(page.getByTestId('draft')).toHaveCount(0);
  await judgeAll(page);

  // The file at a glance: every piece with its true finding.
  await expect(page.getByTestId('summary').locator('li[data-result="right"]')).toHaveCount(
    EVIDENCE,
  );
  await nameCause(page, 'gut');
  await expect(page.getByTestId('cause-points')).toContainText(
    `${B.causePoints.gut} von ${B.causePoints.gut}`,
  );
  await next(page);

  await expectStage(page, 'report');
  const max = EVIDENCE * B.points.right + B.causePoints.gut;
  await expect(page.getByTestId('game-score')).toHaveAttribute('data-points', String(max));
  // The standard register is clean: nothing rests on an unchecked statement of the AI.
  await expect(page.getByTestId('own-closing')).toHaveAttribute('data-found', '0');
  await next(page);

  await expect(screen(page, 'situation')).toBeVisible();
  await decideAll(page, 'gut');
  await expect(screen(page, 'phase-result')).toHaveAttribute('data-outcome', 'completed');
  await expect(page.getByTestId('stars')).toHaveAttribute('data-stars', '3');
  await next(page);
  await expect(screen(page, 'project-final')).toBeVisible();
});

test('marks draft evidence for authors (F-906)', async ({ page }) => {
  await toGame(page, projectAfter(4), `${PROJECT}&debug=1`);
  await next(page);
  await expectStage(page, 'evidence');
  await expect(page.getByTestId('draft')).toBeVisible();
});

test('a check shows what is behind a piece, costs time and runs out (P-303)', async ({ page }) => {
  await toGame(page);
  await next(page);
  const zeit = await gaugeValue(page, 'zeit');
  for (let i = 0; i < B.checks; i++) {
    await expectStage(page, 'evidence');
    await expect(page.getByTestId('check-result')).toHaveCount(0);
    await expect(page.getByTestId('check')).toHaveAttribute('data-left', String(B.checks - i));
    const id = await game(page).getAttribute('data-evidence');
    await page.getByTestId('check').click();
    const piece = SPIEL.beweisstuecke.find((p) => p.id === id);
    await expect(page.getByTestId('check-result')).toContainText(piece?.pruefung ?? '');
    await expect(page.getByTestId('check')).toBeDisabled();
    await expect(page.getByTestId('gauge-zeit')).toHaveAttribute(
      'data-value',
      String(zeit + (i + 1) * B.checkDelta.zeit),
    );
    await page.getByTestId(`verdict-${await truthOnTable(page)}`).click();
    await next(page);
  }
  await expectStage(page, 'evidence');
  await expect(page.getByTestId('check')).toBeDisabled();
  await expect(page.getByTestId('check')).toContainText('aufgebraucht');
});

test('a wrong finding is explained and costs stability (P-302)', async ({ page }) => {
  await toGame(page);
  await next(page);
  const before = await gaugeValue(page, 'stabilitaet');
  const truth = await truthOnTable(page);
  const id = await game(page).getAttribute('data-evidence');
  await page
    .getByTestId(`verdict-${truth === 'in_ordnung' ? 'datenschutz' : 'in_ordnung'}`)
    .click();
  await expectStage(page, 'verdict');
  await expect(game(page)).toHaveAttribute('data-result', 'wrong');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Falsch eingeordnet');
  await expect(page.getByTestId('explanation')).toHaveText(
    SPIEL.beweisstuecke.find((p) => p.id === id)?.erklaerung ?? '',
  );
  await expect(page.getByTestId('verdict-cost')).toBeVisible();
  await expect(page.getByTestId('gauge-stabilitaet')).toHaveAttribute(
    'data-value',
    String(before + B.wrongVerdictDelta.stabilitaet),
  );
});

test('waving everything through does not pass the phase (P-302, P-24)', async ({ page }) => {
  await toGame(page);
  await next(page);
  await judgeAll(page, () => 'in_ordnung');
  await nameCause(page, 'riskant');
  await expect(page.getByTestId('cause-cost')).toBeVisible();
  await next(page);
  await expect(page.getByTestId('game-score')).toHaveAttribute(
    'data-points',
    String(B.mix.in_ordnung * B.points.right),
  );
  await next(page);
  await decideAll(page, 'gut');
  await expect(screen(page, 'phase-result')).toHaveAttribute('data-outcome', 'rejected');
  await next(page);
  await expect(screen(page, 'briefing')).toBeVisible();
  await expect(page.locator('#app')).toHaveAttribute('data-phase', '5');
});

test('continues at the same piece after a reload (P-51)', async ({ page }) => {
  await toGame(page);
  await next(page);
  for (let i = 0; i < 3; i++) {
    await page.getByTestId(`verdict-${await truthOnTable(page)}`).click();
    await next(page);
  }
  await page.getByTestId('check').click();
  const id = await game(page).getAttribute('data-evidence');
  const zeit = await gaugeValue(page, 'zeit');

  await page.reload();
  await page.getByTestId('project-begin').click();
  await expectStage(page, 'evidence');
  await expect(game(page)).toHaveAttribute('data-evidence', id ?? '');
  await expect(page.locator('.eyebrow')).toContainText(`Beweisstück 4 von ${EVIDENCE}`);
  await expect(page.getByTestId('check-result')).toBeVisible();
  expect(await gaugeValue(page, 'zeit')).toBe(zeit);
});

test('the report shows where the own register followed the AI unchecked (P-305)', async ({
  page,
}) => {
  const base = projectAfter(4);
  const draw = drawRisks(CONTENT.project, base.seed);
  const [first, second, third] = draw.echt;
  const [apparent] = draw.schein;
  if (!first || !second || !third || !apparent) throw new Error('the draw is too small');
  let register = emptyRegister();
  for (const riskId of [first, second, third, apparent]) {
    register = addEntry(register, { riskId, origin: 'erkundung', phase: 1 });
  }
  register = flagAiUnchecked(register, first);
  register = flagAiUnchecked(register, apparent);
  const rating = { wahrscheinlichkeit: 'hoch', auswirkung: 'hoch' } as const;
  register = rateEntry(register, second, { ...rating, geprueft: false });
  register = rateEntry(register, third, { ...rating, geprueft: true });

  await toGame(page, withCheckpoint(base, { register }));
  await next(page);
  await judgeAll(page);
  await nameCause(page, 'gut');
  await next(page);
  await expectStage(page, 'report');
  const title = (riskId: string) => CONTENT.project.risiken.find((r) => r.id === riskId)?.titel;
  await expect(page.getByTestId('own-ai-unchecked').locator('li')).toHaveText([
    title(first) ?? '',
    title(apparent) ?? '',
  ]);
  await expect(page.getByTestId('own-unchecked-ratings').locator('li')).toHaveText([
    title(second) ?? '',
  ]);
  await expect(page.getByTestId('own-apparent').locator('li')).toHaveText([title(apparent) ?? '']);
  await expect(page.getByTestId('own-closing')).toHaveAttribute('data-found', '4');

  // The report only reads: the register still has its four entries, unchanged.
  await page.getByTestId('register-open').click();
  await expect(page.getByTestId('register-count')).toHaveAttribute('data-count', '4');
  await page.getByTestId('register-close').click();
  await next(page);
  await expect(screen(page, 'situation')).toBeVisible();
  const stored = await page.evaluate((key) => {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as { project: ProjectSave }).project : null;
  }, STORAGE_KEY);
  expect(stored?.checkpoint.register).toEqual(register);
});

test('says so when the own register is empty (P-305)', async ({ page }) => {
  await toGame(page, withCheckpoint(projectAfter(4), { register: emptyRegister() }));
  await investigateToReport(page);
  await expect(page.getByTestId('own-closing')).toContainText('Dein Register ist leer');
  await expect(page.getByTestId('own-ai-unchecked')).toHaveCount(0);
});

async function investigateToReport(page: Page): Promise<void> {
  await next(page);
  await judgeAll(page);
  await nameCause(page, 'gut');
  await next(page);
  await expectStage(page, 'report');
}

test('is playable by keyboard alone (N-104)', async ({ page }) => {
  const keys = { halluzination: '1', datenschutz: '2', verantwortung: '3', in_ordnung: '4' };
  await toGame(page);
  await page.keyboard.press('Enter');
  for (let i = 0; i < EVIDENCE; i++) {
    await expectStage(page, 'evidence');
    await expect(page.getByRole('heading', { level: 1 })).toBeFocused();
    await page.keyboard.press(keys[await truthOnTable(page)]);
    await expectStage(page, 'verdict');
    await expect(game(page)).toHaveAttribute('data-result', 'right');
    await page.keyboard.press('Enter');
  }
  await expectStage(page, 'cause');
  const right = SPIEL.hauptursachen.find((c) => c.einstufung === 'gut');
  const key = await game(page)
    .locator(`button[data-cause="${right?.id}"]`)
    .getAttribute('data-key');
  await page.keyboard.press(key ?? '1');
  await expectStage(page, 'causeResult');
  await expect(game(page)).toHaveAttribute('data-result', 'gut');
  await page.keyboard.press('Enter');
  await expectStage(page, 'report');
  await page.keyboard.press('Enter');
  await expect(screen(page, 'situation')).toBeVisible();
});

test('logs its moves and puts them into the error report (P-53, P-54)', async ({ page }) => {
  await toGame(page);
  await next(page);
  await page.getByTestId('check').click();
  await page.getByTestId(`verdict-${await truthOnTable(page)}`).click();
  await page.getByTestId('menu').click();
  const text = await page.getByTestId('report').inputValue();
  expect(text).toContain('phase.untersuchung.open');
  expect(text).toContain('phase.untersuchung.check');
  expect(text).toContain('phase.untersuchung.classify');
  expect(text).toMatch(/PROJEKT-REPLAY: .*"phaseNr":5.*"type":"classify"/);
  // Only ids and numbers: no text of the evidence leaves the game (L-06).
  expect(text).not.toContain(SPIEL.fall.titel);
});

test('uses investigate() as other specs do, from the game to the first situation', async ({
  page,
}) => {
  await toGame(page);
  await investigate(page);
  await expect(screen(page, 'situation')).toBeVisible();
});
