import type { Locator } from '@playwright/test';
import { expect, test } from '@playwright/test';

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
  // With the picture: the panel lies over the scene, so nothing may shine through.
  await page.goto('/?quality=0');
  const panel = page.locator('.panel');
  await expect(page.getByTestId('project-begin')).toBeVisible();
  expect((await drawn(panel)).background).toBe('rgb(255, 255, 255)');
});
