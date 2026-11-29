import type { Locator } from '@playwright/test';
import { expect, test } from '@playwright/test';
import { BALANCE } from '../../src/core/balance.ts';
import { gaugeBand, litSegments } from '../../src/core/gauges.ts';
import { openWith, progressWhere } from './support/progress.ts';
import {
  CONTENT,
  open,
  playPhase,
  progressWith,
  projectAfter,
  withCheckpoint,
} from './support/project.ts';

/**
 * The kit «Bautafel» as the browser draws it (D-03, D-04, N-302). The colours themselves are
 * measured in tests/unit/ui/design-tokens.test.ts; here it is about what a rule made of them.
 */
const PROJECT = '/?renderer=none';

interface Drawn {
  height: number;
  fontSize: number;
  background: string;
  outlineStyle: string;
  outlineWidth: number;
}

function drawn(target: Locator): Promise<Drawn> {
  return target.evaluate((node) => {
    const style = getComputedStyle(node);
    return {
      height: node.getBoundingClientRect().height,
      fontSize: Number.parseFloat(style.fontSize),
      background: style.backgroundColor,
      outlineStyle: style.outlineStyle,
      outlineWidth: Number.parseFloat(style.outlineWidth),
    };
  });
}

test('draws the main button in signal yellow, large enough to touch and to read (D-03, N-302)', async ({
  page,
}) => {
  await page.goto(PROJECT);
  const begin = page.getByTestId('project-begin');
  await expect(begin).toBeVisible();
  const style = await drawn(begin);
  expect(style.background).toBe('rgb(255, 198, 26)');
  expect(style.height).toBeGreaterThanOrEqual(44);
  expect(style.fontSize).toBeGreaterThanOrEqual(16);
  // One main button per page.
  await expect(page.locator('.btn-primary:visible')).toHaveCount(1);
});

test('shows the keyboard focus on a button with a frame, and none without it (D-03)', async ({
  page,
}) => {
  await page.goto(PROJECT);
  const menu = page.getByTestId('menu');
  await expect(menu).toBeVisible();
  expect((await drawn(menu)).outlineStyle).toBe('none');
  await page.keyboard.press('Tab');
  const focused = page.locator('.btn:focus-visible');
  await expect(focused).toHaveCount(1);
  const style = await drawn(focused);
  expect(style.outlineStyle).toBe('solid');
  expect(style.outlineWidth).toBeGreaterThanOrEqual(3);
});

test('draws the text panel opaque white over the picture (D-04)', async ({ page }) => {
  // With the picture: text lies over the scene, so nothing may shine through.
  await page.goto('/?quality=0');
  await expect(page.getByTestId('project-begin')).toBeVisible();
  // D-08: on the start page the sign and the card are the boards; the panel steps back.
  expect((await drawn(page.getByTestId('signboard'))).background).toBe('rgb(255, 255, 255)');
  expect((await drawn(page.getByTestId('start-card'))).background).toBe('rgb(255, 255, 255)');
  await page.getByTestId('project-begin').click();
  await expect(page.locator('[data-screen="briefing"]')).toBeVisible();
  expect((await drawn(page.locator('.panel'))).background).toBe('rgb(255, 255, 255)');
});

test('draws each gauge as ten segments that follow its value and band (D-06)', async ({ page }) => {
  const floor = BALANCE.project.phaseStartFloor;
  const save = withCheckpoint(projectAfter(1), {
    gauges: { budget: 90, zeit: 35, stabilitaet: floor },
  });
  await openWith(page, PROJECT, progressWith(save));
  await page.getByTestId('project-begin').click();
  const gauges = page.locator('.gauge');
  await expect(gauges).toHaveCount(3);
  const drawnGauges = await gauges.evaluateAll((nodes) =>
    nodes.map((node) => ({
      value: Number(node.getAttribute('data-value')),
      segments: node.querySelectorAll('.gauge-seg').length,
      lit: node.querySelectorAll('.gauge-seg-on').length,
      classes: node.className.split(' '),
      mark: node.querySelector('.gauge-critical-mark') !== null,
      word: node.querySelector('.gauge-critical-word')?.textContent ?? '',
    })),
  );
  for (const one of drawnGauges) {
    expect(one.segments).toBe(10);
    expect(one.lit).toBe(litSegments(one.value, 10));
    expect(one.classes).toContain(`gauge-${gaugeBand(one.value)}`);
    // N-303: in the critical range a mark for the eye and the word for screen readers.
    const critical = one.value < BALANCE.gauge.criticalBelow;
    expect(one.classes.includes('gauge-critical')).toBe(critical);
    expect(one.mark).toBe(critical);
    expect(one.word.includes('kritisch')).toBe(critical);
  }
  // The save was chosen so that more than one band is on the screen.
  expect(new Set(drawnGauges.map((one) => gaugeBand(one.value))).size).toBeGreaterThan(1);
});

test('gives the gauges of the project a row of their own, with name and number unclipped (D-06)', async ({
  page,
}) => {
  await page.goto(PROJECT);
  await page.getByTestId('project-begin').click();
  const menu = await page.getByTestId('menu').boundingBox();
  const boxes = await page.locator('.gauge').evaluateAll((nodes) =>
    nodes.map((node) => {
      const box = node.getBoundingClientRect();
      const name = node.querySelector('.gauge-name')?.getBoundingClientRect();
      const number = node.querySelector('.gauge-number')?.getBoundingClientRect();
      return {
        top: box.top,
        height: box.height,
        clipped: node.scrollWidth > node.clientWidth + 1,
        nameWidth: name?.width ?? 0,
        // Name and number stand side by side without touching.
        apart: name && number ? number.left - name.right : -1,
      };
    }),
  );
  expect(boxes).toHaveLength(3);
  expect(new Set(boxes.map((box) => Math.round(box.top))).size).toBe(1);
  expect(new Set(boxes.map((box) => Math.round(box.height))).size).toBe(1);
  for (const box of boxes) {
    expect(box.top).toBeGreaterThanOrEqual((menu?.y ?? 0) + (menu?.height ?? 0));
    expect(box.clipped).toBe(false);
    expect(box.nameWidth).toBeGreaterThan(20);
    expect(box.apart).toBeGreaterThanOrEqual(0);
  }
});

test('shows in which phase the project stands, and nothing before it starts (D-06)', async ({
  page,
}) => {
  await page.goto(PROJECT);
  await expect(page.getByTestId('project-begin')).toBeVisible();
  await expect(page.getByTestId('phase-bar')).toHaveCount(0);

  await openWith(page, PROJECT, progressWith(projectAfter(2)));
  await page.getByTestId('project-begin').click();
  const bar = page.getByTestId('phase-bar');
  await expect(bar).toHaveAttribute('data-current', '3');
  await expect(bar).toContainText('Phase 3 von 5');
  await expect(bar.locator('.phase-step')).toHaveCount(5);
  await expect(bar.locator('.phase-step-done')).toHaveCount(2);
  await expect(bar.locator('.phase-step-now')).toHaveCount(1);
  // The steps repeat the line for the eye only.
  await expect(bar.locator('.phase-steps')).toHaveAttribute('aria-hidden', 'true');
});

test('opens with the signboard: name, project, one way in, the long text folded away (D-08)', async ({
  page,
}) => {
  await page.goto(PROJECT);
  const sign = page.getByTestId('signboard');
  await expect(sign).toContainText('Risk Tower');
  await expect(sign.getByRole('heading', { level: 1 })).toHaveText(CONTENT.project.titel);
  await expect(sign).toContainText(`${CONTENT.phases.length} Phasen`);
  await expect(page.getByTestId('phase-list').locator('li')).toHaveCount(CONTENT.phases.length);
  // The description of the project waits behind «Worum es geht».
  const more = page.getByTestId('start-more');
  const description = more.getByText(CONTENT.project.beschreibung);
  await expect(description).toBeHidden();
  await more.locator('summary').click();
  await expect(description).toBeVisible();
});

test('keeps the way in on the first screen of the start page, in the picture too (D-08)', async ({
  page,
}) => {
  await page.goto('/?quality=0');
  const begin = page.getByTestId('project-begin');
  await expect(begin).toBeVisible();
  const size = page.viewportSize();
  const box = await begin.boundingBox();
  const panel = await page.locator('.panel').boundingBox();
  if (!size || !box || !panel) throw new Error('Nothing to measure');
  // Without scrolling: inside the window and inside the part of the panel that shows.
  expect(box.y).toBeGreaterThanOrEqual(panel.y);
  expect(box.y + box.height).toBeLessThanOrEqual(Math.min(size.height, panel.y + panel.height));
  expect(await page.locator('.panel').evaluate((node) => node.scrollTop)).toBe(0);
});

test('keeps the sheet low and the button that leads on in reach (D-07)', async ({ page }) => {
  await page.goto('/?quality=0');
  await page.getByTestId('project-begin').click();
  await expect(page.locator('[data-screen="briefing"]')).toBeVisible();
  const size = page.viewportSize();
  if (!size) throw new Error('No viewport');
  const panel = page.locator('.panel');
  const next = page.getByTestId('next');
  const measure = async () => {
    const outer = await panel.boundingBox();
    const button = await next.boundingBox();
    if (!outer || !button) throw new Error('Nothing to measure');
    return { outer, button };
  };
  const { outer, button } = await measure();
  const upright = size.width < size.height;
  if (upright) {
    // The picture keeps at least half of the window.
    expect(outer.height).toBeLessThanOrEqual(size.height / 2 + 1);
    // The button to fold the sheet sits on its upper edge.
    const toggle = await page.getByTestId('sheet-toggle').boundingBox();
    expect(Math.abs((toggle?.y ?? 0) + (toggle?.height ?? 0) - outer.y)).toBeLessThanOrEqual(20);
  }
  // The text of a briefing is longer than the sheet, yet the button shows without scrolling.
  expect(await panel.evaluate((node) => node.scrollTop)).toBe(0);
  expect(button.y).toBeGreaterThanOrEqual(outer.y);
  expect(button.y + button.height).toBeLessThanOrEqual(outer.y + outer.height);
  // And it stays there when the text is scrolled to its end.
  await panel.evaluate((node) => node.scrollTo(0, node.scrollHeight));
  const after = await measure();
  expect(after.button.y + after.button.height).toBeLessThanOrEqual(
    after.outer.y + after.outer.height,
  );
});

test('names the step above a title and leaves the phase to the phase bar (D-07)', async ({
  page,
}) => {
  await page.goto(PROJECT);
  await page.getByTestId('project-begin').click();
  // The briefing carries the title of the phase itself, so there is no line above it.
  await expect(page.locator('[data-screen="briefing"] .eyebrow')).toHaveCount(0);
  await page.getByTestId('next').click();
  const line = page.locator('[data-screen="theory"] .eyebrow');
  await expect(line).toContainText(CONTENT.phases[0]?.titel ?? '');
  await expect(line).toContainText('Theorie 1 von');
  await expect(line).not.toContainText('von 5');
});

const SIGNAL = 'rgb(255, 198, 26)';
const EDGE = 'rgb(22, 35, 58)';

/** Opens a stored project where it stands; the start page asks first whether to go on. */
async function resume(page: Parameters<typeof openWith>[0], save: ReturnType<typeof projectAfter>) {
  await openWith(page, PROJECT, progressWith(save));
  await page.getByTestId('project-begin').click();
}

test('ends an accepted phase with a yellow sign that names what follows (D-09)', async ({
  page,
}) => {
  await resume(page, playPhase(open(projectAfter(1))).save);
  const result = page.locator('[data-screen="phase-result"]');
  await expect(result).toHaveAttribute('data-outcome', 'completed');
  const head = result.locator('.sign-head');
  await expect(head).toHaveAttribute('data-tone', 'good');
  expect((await drawn(head)).background).toBe(SIGNAL);
  await expect(head.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(head).toContainText(CONTENT.phases[1]?.titel ?? '');
  await expect(page.getByTestId('next-up')).toContainText(CONTENT.phases[2]?.titel ?? '');
  // The warning band is kept for a collapse.
  await expect(page.getByTestId('hazard-band')).toHaveCount(0);
  // The head reaches the edge of the board on both sides.
  const [outer, inner] = await Promise.all([
    page.locator('.panel').boundingBox(),
    head.boundingBox(),
  ]);
  if (!outer || !inner) throw new Error('Nothing to measure');
  expect(inner.x - outer.x).toBeLessThanOrEqual(4);
  expect(outer.x + outer.width - (inner.x + inner.width)).toBeLessThanOrEqual(20);
});

test('shows the warning band only where a section fell (D-09)', async ({ page }) => {
  const weak = withCheckpoint(projectAfter(2), {
    gauges: { budget: 60, zeit: 60, stabilitaet: BALANCE.project.phaseStartFloor },
  });
  const fallen = playPhase(open(weak), 'riskant');
  expect(fallen.run.outcome).toBe('collapsed');
  await resume(page, fallen.save);
  const result = page.locator('[data-screen="phase-result"]');
  await expect(result).toHaveAttribute('data-outcome', 'collapsed');
  await expect(result.locator('.sign-head')).toHaveAttribute('data-tone', 'danger');
  const band = page.getByTestId('hazard-band');
  await expect(band).toBeVisible();
  // Decoration only: the heading says what happened.
  await expect(band).toHaveAttribute('aria-hidden', 'true');
  expect(await band.evaluate((node) => getComputedStyle(node).backgroundImage)).toContain(
    'repeating-linear-gradient',
  );
  // Nothing follows a phase that starts again.
  await expect(page.getByTestId('next-up')).toHaveCount(0);
});

test('closes the project with the acceptance record and its stamp (D-09)', async ({ page }) => {
  await resume(page, projectAfter(5));
  const final = page.locator('[data-screen="project-final"]');
  await expect(final).toBeVisible();
  const head = final.locator('.sign-head');
  expect((await drawn(head)).background).toBe(SIGNAL);
  await expect(head).toContainText(CONTENT.project.titel);
  await expect(page.getByTestId('stamp')).toHaveText('Abgenommen');
  await expect(page.getByTestId('hazard-band')).toHaveCount(0);
  // «Projekt abgeschlossen» is longer than «Phase 3 von 5»; the bar still holds its steps.
  const [bar, steps] = await Promise.all([
    page.getByTestId('phase-bar').boundingBox(),
    page.locator('.phase-steps').boundingBox(),
  ]);
  if (!bar || !steps) throw new Error('Nothing to measure');
  expect(steps.x + steps.width).toBeLessThanOrEqual(bar.x + bar.width);
});

test('heads menu and register as dark boards (D-10)', async ({ page }) => {
  await resume(page, projectAfter(1));
  await page.getByTestId('menu').click();
  const menuHead = page.locator('[data-screen="menu"] .sign-head');
  await expect(menuHead).toHaveAttribute('data-tone', 'board');
  expect((await drawn(menuHead)).background).toBe(EDGE);
  await expect(menuHead.getByRole('heading', { level: 1 })).toBeVisible();
  await page.getByTestId('menu-back').click();
  await page.getByTestId('register-open').click();
  const registerHead = page.locator('[data-screen="register"] .sign-head');
  expect((await drawn(registerHead)).background).toBe(EDGE);
  await expect(registerHead).toContainText(CONTENT.project.titel);
});

const CLASSIC = '/?klassik=1&renderer=none';

test('ends a level of the earlier game with the same signs (D-10)', async ({ page }) => {
  await openWith(
    page,
    CLASSIC,
    progressWhere(1, (run) => run.phase === 'result' && run.outcome === 'completed'),
  );
  const done = page.locator('[data-screen="result"] .sign-head');
  await expect(done).toHaveAttribute('data-tone', 'good');
  expect((await drawn(done)).background).toBe(SIGNAL);
  await expect(done).toContainText('Level 1');
  await expect(page.getByTestId('hazard-band')).toHaveCount(0);
});

test('keeps the warning band for a collapse in the earlier game too (D-10)', async ({ page }) => {
  await openWith(
    page,
    CLASSIC,
    progressWhere(1, (run) => run.phase === 'result' && run.outcome === 'collapsed'),
  );
  await expect(page.locator('[data-screen="result"] .sign-head')).toHaveAttribute(
    'data-tone',
    'danger',
  );
  await expect(page.getByTestId('hazard-band')).toBeVisible();
});

test('draws the legal page as a board of the kit, without scripts (D-10)', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${baseURL}/rechtliches.html`);
  const head = page.getByTestId('legal-head');
  expect((await drawn(head)).background).toBe(SIGNAL);
  await expect(head.getByRole('heading', { level: 1, name: 'Rechtliches' })).toBeVisible();
  expect((await drawn(page.locator('.board'))).background).toBe('rgb(255, 255, 255)');
  // The way back is a button of the kit and large enough for a finger (N-302).
  const back = page.getByTestId('legal-back');
  expect((await drawn(back)).height).toBeGreaterThanOrEqual(44);
  const [board, bar] = await Promise.all([
    page.locator('.board').boundingBox(),
    head.boundingBox(),
  ]);
  if (!board || !bar) throw new Error('Nothing to measure');
  // The head reaches both edges of the board.
  expect(bar.width).toBeGreaterThanOrEqual(board.width - 8);
  await context.close();
});
