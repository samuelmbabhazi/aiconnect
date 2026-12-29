// The TensorPass credit a module draws at its foot when the site sets `credit`: shown with a wallet in a
// browser extension, with the TensorPass app answering Chrome over the local connection (host 'local'), with a
// wallet older than its `host` and without a wallet; left out inside the TensorPass app, whose browser gives
// pages a wallet with host 'app', in the React modules and in the Web Components.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const CREDIT = 'Powered by TensorPass';
const CREDIT_URL = 'https://tensorpass.app/?utm_source=localhost&utm_medium=referral&utm_campaign=ai_credit';

// A wallet on the page before the site's code, as the extension and the app's browser give it, or one that
// announces itself a moment later. `host` is left out for a wallet older than the field.
async function stubWallet(page: Page, { host, late = false }: { host?: string; late?: boolean }) {
  await page.addInitScript(({ host, late }) => {
    const wallet = {
      isAIWallet: true,
      ...(host ? { host } : {}),
      request: async (method: string) => (method === 'status' ? { connected: false } : {}),
      onLink: () => () => undefined,
    };
    if (!late) {
      Object.assign(window, { aiwallet: wallet });
      return;
    }
    window.addEventListener('aiwallet:request', () => setTimeout(() => {
      window.dispatchEvent(new CustomEvent('aiwallet:announce', { detail: wallet }));
    }, 100));
  }, { host, late });
}

const creditOf = (page: Page) => page.locator('.aic-module-foot').getByRole('link', { name: CREDIT });

const SHOWN = [
  { name: 'an extension', host: 'extension' },
  { name: 'the TensorPass app answering Chrome over the local connection', host: 'local' },
  { name: 'an older wallet' },
];

for (const { name, host } of SHOWN) {
  test(`with ${name} the credit shows, linked to TensorPass with the site as its source`, async ({ page }) => {
    await stubWallet(page, { host });
    await page.goto('/?module=inline');
    const credit = creditOf(page);
    await expect(credit).toHaveAttribute('href', CREDIT_URL);
    await expect(credit).toHaveAttribute('target', '_blank');
    await expect(credit).toHaveAttribute('rel', 'noopener');
    const sizes = await credit.evaluate((link) => ({
      mark: link.querySelector('svg')!.getBoundingClientRect().height,
      font: parseFloat(getComputedStyle(link).fontSize),
    }));
    expect(sizes.mark).toBeLessThanOrEqual(sizes.font * 0.86);
  });
}

test('without a wallet the credit shows', async ({ page }) => {
  await page.goto('/?module=inline');
  await expect(creditOf(page)).toBeVisible();
  await expect(page.locator('.aic-mistakes')).toHaveText('AI can make mistakes.');
});

test('inside the TensorPass app the credit is never drawn', async ({ page }) => {
  await stubWallet(page, { host: 'app' });
  await page.goto('/?module=inline');
  await expect(page.getByRole('textbox', { name: 'Ask a question' })).toBeVisible();
  await expect(page.locator('.aic-credit')).toHaveCount(0);
});

test('a wallet that announces itself late in the app takes the credit away', async ({ page }) => {
  await stubWallet(page, { host: 'app', late: true });
  await page.goto('/?module=inline');
  await expect(page.locator('.aic-choice').first()).toBeVisible();
  await expect(page.locator('.aic-choice-tag')).toHaveCount(0);
  await expect(page.locator('.aic-credit')).toHaveCount(0);
});

test('the Web Components draw the credit from their attribute, and leave it out in the app', async ({ page }) => {
  await page.goto('/elements.html');
  const inline = page.locator('aiconnect-chat[variant="inline"]');
  await expect(inline.locator('.aic-credit')).toHaveAttribute('href', CREDIT_URL);
  await expect(page.locator('aiconnect-search .aic-credit')).toHaveText(CREDIT);

  await stubWallet(page, { host: 'app' });
  await page.goto('/elements.html');
  await expect(inline.getByRole('textbox', { name: 'Ask a question' })).toBeVisible();
  await expect(page.locator('aiconnect-chat .aic-credit, aiconnect-search .aic-credit')).toHaveCount(0);
});
