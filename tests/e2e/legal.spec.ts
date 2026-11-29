import { expect, test } from '@playwright/test';

/** The earlier game in simple mode (CLAUDE.md, rule 8); the project is what the address opens (P-01). */
const SIMPLE = '/?klassik=1&renderer=none';

test('the menu links to the legal page, which opens in a new tab (S-13)', async ({
  page,
  context,
}) => {
  await page.goto(SIMPLE);
  await page.getByTestId('menu').click();
  const link = page.getByTestId('legal-link');
  await expect(link).toBeVisible();
  const box = await link.boundingBox();
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);

  const [legal] = await Promise.all([context.waitForEvent('page'), link.click()]);
  await legal.waitForLoadState();
  await expect(legal.getByRole('heading', { level: 1, name: 'Rechtliches' })).toBeVisible();
  // The game stays where it was.
  await expect(page.locator('[data-screen="menu"]')).toBeVisible();
});

test('the menu of the project links to the legal page too (S-13)', async ({ page }) => {
  await page.goto('/?renderer=none');
  await page.getByTestId('menu').click();
  await expect(page.getByTestId('legal-link')).toHaveAttribute('href', './rechtliches.html');
});

test('the legal page is readable without JavaScript and leads back to the game (S-11)', async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  const requests: string[] = [];
  page.on('request', (request) => requests.push(new URL(request.url()).origin));
  await page.goto(`${baseURL}/rechtliches.html`);

  for (const name of ['Datenschutz', 'Haftungsausschluss', 'Erfundene Fälle']) {
    await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  }
  // S-03: nothing is loaded from anywhere but the site itself.
  expect(new Set(requests)).toEqual(new Set([baseURL]));
  // No sideways scrolling in either window size.
  const overflow = await page
    .locator('html')
    .evaluate((node) => node.scrollWidth - node.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);

  await page.getByTestId('legal-back').click();
  await expect(page).toHaveURL(`${baseURL}/`);
  await context.close();
});
