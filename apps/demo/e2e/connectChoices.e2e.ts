// The view a visitor picks their AI in. In a browser without AI Wallet, OpenRouter signs in on the page and ChatGPT
// goes straight to the extension's page in a new tab, and the page's reload brings the waiting question back as a
// draft. With the wallet on the page, a row opens the wallet on the AI picked. The free answers' invitation and the
// site's cards come once the answer ended, and a used up credit shows without the red of a failure.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

const row = (page: Page, id: string) => page.locator(`.aic-choice[data-provider="${id}"]`);

// A wallet in the page that this site has not connected yet. It keeps what the page asks it for.
async function walletNotConnected(page: Page, opensOnAccount = true) {
  await page.addInitScript((opens) => {
    const asked: unknown[] = [];
    Object.assign(window, {
      asked,
      aiwallet: {
        isAIWallet: true,
        host: 'extension',
        opensOnAccount: opens,
        onLink: () => () => undefined,
        request: async (method: string, params: unknown) => {
          asked.push([method, params]);
          return method === 'status' ? { connected: false } : new Promise(() => undefined);
        },
      },
    });
  }, opensOnAccount);
}

test('without the wallet, the AIs that need the extension say so, and the others sign in on the page', async ({
  page,
}) => {
  await page.goto('/?module=inline');
  await expect(page.locator('.aic-choice-name')).toHaveText([
    'Continue with ChatGPT', 'Continue with Claude', 'Continue with OpenRouter',
  ]);
  await expect(row(page, 'chatgpt').locator('.aic-choice-tag')).toHaveText('Extension');
  await expect(row(page, 'openrouter').locator('.aic-choice-tag')).toHaveCount(0);
  await page.getByRole('button', { name: 'More providers' }).click();
  await expect(row(page, 'gemini')).toBeVisible();
  await expect(row(page, 'mistral-key')).toBeVisible();
});

test('ChatGPT goes straight to the extension\'s page, and the rows stay with the line on the reload', async ({
  page, context,
}) => {
  await context.route(/chromewebstore|tensorpass\.app\/wallet/, (route) => route.fulfill({ body: 'The extension' }));
  await page.goto('/?module=inline');
  await expect(page.getByText('After you add the extension, reload this page.')).toHaveCount(0);
  const [store] = await Promise.all([context.waitForEvent('page'), row(page, 'chatgpt').click()]);
  await expect(store).toHaveURL(/chromewebstore|tensorpass\.app\/wallet/);
  await expect(page.locator('.aic-choice')).toHaveCount(3);
  await expect(page.getByRole('status').getByText('After you add the extension, reload this page.')).toBeVisible();
});

test('the reload after the installation brings the waiting question back once', async ({ page, context }) => {
  await context.route(/chromewebstore|tensorpass\.app\/wallet/, (route) => route.fulfill({ body: 'The extension' }));
  await page.goto('/?module=inline');
  const field = page.getByRole('textbox', { name: 'Ask a question' });
  await field.fill('A calm book');
  await field.press('Enter');
  await row(page, 'claude').click();
  await page.getByRole('button', { name: 'Reload the page' }).click();
  await expect(page.getByRole('button', { name: 'Reload the page' })).toHaveCount(0);
  await expect(field).toHaveValue('A calm book');
  await page.reload();
  await expect(field).toHaveValue('');
});

test('with the wallet on the page, a row opens the wallet on the AI picked', async ({ page }) => {
  await walletNotConnected(page);
  await page.goto('/?module=inline');
  await expect(page.locator('.aic-choice-tag')).toHaveCount(0);
  await expect(page.locator('.aic-choice').first()).toContainText('Continue with AI Wallet');
  await row(page, 'claude').click();
  await expect(page.locator('.aic-note')).toBeVisible();
  const asked = await page.evaluate(() => (window as unknown as { asked: unknown[] }).asked);
  expect(asked.at(-1)).toEqual(['connect', { provider: 'claude' }]);
});

test('a wallet that does not open on an account shows its own row alone, and connects with none named', async ({
  page,
}) => {
  await walletNotConnected(page, false);
  await page.goto('/?module=inline');
  await expect(page.locator('.aic-choice')).toHaveText(['Continue with AI WalletThe accounts you added there']);
  await expect(page.getByRole('button', { name: 'More providers' })).toHaveCount(0);
  await page.locator('.aic-choice').click();
  await expect(page.locator('.aic-note')).toBeVisible();
  const asked = await page.evaluate(() => (window as unknown as { asked: unknown[] }).asked);
  expect(asked.at(-1)).toEqual(['connect', undefined]);
});

test('the connect window offers the same choices', async ({ page }) => {
  await walletNotConnected(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Connect your AI' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Connect your AI' });
  await dialog.getByRole('button', { name: 'Continue with ChatGPT' }).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { asked: unknown[] }).asked.at(-1)))
    .toEqual(['connect', { provider: 'chatgpt' }]);
});
