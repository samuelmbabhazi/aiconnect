// What a visitor without AI Wallet is offered on a phone, in the connect window and in a module: Safari on an
// iPhone gets the AI Wallet app, another iPhone browser opens the page in the app, Firefox for
// Android adds the wallet from Firefox Add-ons, and a web view on Android keeps the wallet's page. Chrome on
// Android uses the TensorPass app (androidLocalConnection.e2e.ts). A row links straight there. A question that a link
// to the page carries in its fragment comes back as a draft the visitor sends.

import { devices, expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const IPHONE = devices['iPhone 15'];
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) '
  + 'CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1';
const APP_LINK = 'https://tensorpass.app/open?url=';
const ORIGIN = 'http://localhost:4615';
const DRAFT = 'Cancel my last order';

// Phones are emulated in Chromium, whatever browser the device list names.
const phone = (device: typeof IPHONE, userAgent = device.userAgent) => ({
  userAgent,
  viewport: device.viewport,
  deviceScaleFactor: device.deviceScaleFactor,
  isMobile: device.isMobile,
  hasTouch: device.hasTouch,
});

// ChatGPT's row, which goes through AI Wallet, in the connect window or in a module.
const chatGpt = (scope: Page | Locator, name = 'Continue with ChatGPT') => scope.getByRole('link', { name }).first();

async function openConnectWindow(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Connect your AI' }).click();
  return page.getByRole('dialog', { name: 'Connect your AI' });
}

test.describe('Safari on an iPhone', () => {
  test.use(phone(IPHONE));

  test('the connect window offers the TensorPass app', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    await expect(chatGpt(dialog)).toHaveAttribute('href', 'https://tensorpass.app/wallet?browser=safari');
    await expect(chatGpt(dialog)).toHaveAttribute('target', '_blank');
    await expect(chatGpt(dialog).locator('.aic-choice-tag')).toHaveText('App');
  });

  test('a hand over\'s question waits in the question box, and nothing asks it', async ({ page }) => {
    for (const module of ['inline', 'search']) {
      await page.goto(`/?module=${module}#aiconnect-draft=${encodeURIComponent(DRAFT)}`);
      const box = page.locator('textarea[name=question], input[type=search]').first();
      await expect(box).toHaveValue(DRAFT);
      expect(page.url()).toBe(`${ORIGIN}/?module=${module}`);
      await expect(page.locator('p, li, span').filter({ hasText: DRAFT })).toHaveCount(0);
    }
  });
});

test.describe('Safari on an iPad with a desktop user agent', () => {
  const userAgent = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) '
    + 'Version/17.4 Safari/605.1.15';
  test.use(phone(devices['iPad Pro 11'], userAgent));

  test('the connect window offers the TensorPass app', async ({ page }) => {
    // Chromium emulation does not report the iPad's five touch points.
    await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
    const dialog = await openConnectWindow(page);
    await expect(chatGpt(dialog))
      .toHaveAttribute('href', 'https://tensorpass.app/wallet?browser=safari');
  });
});

test.describe('Chrome on an iPhone', () => {
  test.use(phone(IPHONE, CHROME_IOS));

  test('the connect window opens the page in TensorPass, in the same tab', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    await expect(chatGpt(dialog)).toHaveAttribute('href', `${APP_LINK}${encodeURIComponent(`${ORIGIN}/`)}`);
    await expect(chatGpt(dialog)).not.toHaveAttribute('target');
  });

  test('a module does the same in its language, and a question sent stays out of the link', async ({ page }) => {
    const address = `${ORIGIN}/?module=inline&lang=fr`;
    await page.goto(address);
    await page.locator('textarea[name=question]').fill(DRAFT);
    // On a phone Return adds a line, and the send button sends.
    await page.getByRole('button', { name: 'Envoyer' }).tap();
    await expect(chatGpt(page, 'Continuer avec ChatGPT'))
      .toHaveAttribute('href', `${APP_LINK}${encodeURIComponent(address)}`);
  });

  test('a Web Components module does the same', async ({ page }) => {
    await page.goto('/elements.html');
    await expect(chatGpt(page.locator('aiconnect-chat[variant=inline]')))
      .toHaveAttribute('href', `${APP_LINK}${encodeURIComponent(`${ORIGIN}/elements.html`)}`);
  });
});

const FIREFOX_ANDROID = 'Mozilla/5.0 (Android 15; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0';
const WEBVIEW_ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9 Build/AP4A.250105.002; wv) AppleWebKit/537.36 '
  + '(KHTML, like Gecko) Version/4.0 Chrome/142.0.7444.102 Mobile Safari/537.36';

test.describe('Firefox on Android', () => {
  test.use(phone(devices['Pixel 7'], FIREFOX_ANDROID));

  test('the connect window adds the wallet from Firefox Add-ons', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    const install = chatGpt(dialog);
    await expect(install).toHaveAttribute('href', 'https://addons.mozilla.org/en-US/firefox/addon/ai-wallet/');
    await expect(install).toHaveAttribute('target', '_blank');
  });
});

test.describe('A web view on Android', () => {
  test.use(phone(devices['Pixel 7'], WEBVIEW_ANDROID));

  test('the connect window keeps the wallet\'s page', async ({ page }) => {
    const dialog = await openConnectWindow(page);
    await expect(chatGpt(dialog)).toHaveAttribute('href', 'https://tensorpass.app/wallet');
  });
});
