// The playground writes its settings into the page's address so a link opens the same view. The address's other
// parameters stay as they are: the site key, the developer's id and freeAnswers=false, which main.tsx reads when the
// page loads, so a reload after a change of theme still offers TensorPass beside OpenRouter. The
// fragment and the history state stay too.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { GATEWAY, SITE_KEY } from './playedGateway.ts';

const KEPT = { freeAnswers: 'false', siteKey: SITE_KEY, devId: 'qa-demo' };

// Each control of the playground's bar, with a choice other than the one the page opens with.
const CONTROLS = [
  { group: 'Form', choice: 'Popup' },
  { group: 'Language', choice: 'Français' },
  { group: 'Theme', choice: 'Dark' },
  { group: 'Approval', choice: 'Auto' },
  { group: 'Second factor', choice: 'Passkey' },
];

// The demo with the site key, the developer's id and no free answers, its calls to the gateway refused.
async function openDemo(page: Page) {
  await page.route(`${GATEWAY}/**`, (route) => route.abort());
  await page.goto(`/?module=inline&${new URLSearchParams(KEPT)}`);
}

function keptParameters(address: string) {
  const params = new URL(address).searchParams;
  return Object.fromEntries(Object.keys(KEPT).map((name) => [name, params.get(name)]));
}

for (const { group, choice } of CONTROLS) {
  test(`${group} ${choice} keeps the site key, the developer's id and freeAnswers in the address`, async ({ page }) => {
    await openDemo(page);
    const option = page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: choice });
    await option.click();
    await expect(option).toBeChecked();
    expect(keptParameters(page.url())).toEqual(KEPT);
  });
}

test('after Dark and a reload the inline chat still offers TensorPass', async ({ page }) => {
  await openDemo(page);
  const signIn = page.getByRole('button', { name: 'Continue with TensorPass' });
  await expect(signIn).toBeVisible();

  await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).click();
  await expect(page).toHaveURL(/theme=dark/);
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-aic-theme', 'dark');
  await expect(signIn).toBeVisible();
});

test('a change of theme keeps a parameter of the site, the fragment and the history state', async ({ page }) => {
  await page.route(`${GATEWAY}/**`, (route) => route.abort());
  await page.goto('/?module=inline&utm_source=mail#reviews');
  await page.evaluate(() => window.history.replaceState({ shelf: 'reviews' }, ''));

  await page.getByRole('radiogroup', { name: 'Theme' }).getByRole('radio', { name: 'Dark' }).click();
  await expect(page).toHaveURL(/theme=dark/);
  const address = new URL(page.url());
  expect([address.searchParams.get('utm_source'), address.hash]).toEqual(['mail', '#reviews']);
  expect(await page.evaluate(() => window.history.state)).toEqual({ shelf: 'reviews' });
});
