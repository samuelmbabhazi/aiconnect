// The rows a visitor without AI Wallet picks from line up: a row that signs in on the page, one that links to the
// extension or to the app, and the one that opens the TensorPass app on Android start and end at the same edges. The
// test reads them in the popup, the side panel, the full page mode, the inline chat and the search bar, in the five
// languages with Hebrew and Arabic from right to left, in the connect window, on phones, and in the Web Components.

import { devices, expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const COMPUTER = { width: 1280, height: 800 };
const CHROME_IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) '
  + 'CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1';
const LANGUAGES = ['en', 'fr', 'he', 'ar', 'zh'];

type Form = 'popup' | 'panel' | 'page' | 'inline' | 'search';

// Phones are emulated in Chromium, whatever browser the device list names.
const phone = (device: typeof devices['iPhone 15'], userAgent = device.userAgent) => ({
  userAgent, viewport: device.viewport, deviceScaleFactor: device.deviceScaleFactor, isMobile: device.isMobile,
  hasTouch: device.hasTouch,
});

// Opens the module and shows its connection step. The search bar shows it once a question is sent.
async function openStep(page: Page, form: Form, lang = 'en'): Promise<Locator> {
  await page.goto(`/?module=${form}&lang=${lang}`);
  const opener = { popup: '.aic-fab', panel: '.aic-launcher', page: '.aic-launcher', inline: null, search: null }[form];
  if (opener) {
    await page.locator(opener).click();
  }
  if (form === 'search') {
    await page.locator('.aic-search-input').fill('A calm book');
    await page.keyboard.press('Enter');
  }
  const card = page.locator(`.aic-${form} .aic-invite`);
  await expect(card).toBeVisible();
  return card;
}

// Where each of the card's `buttons` starts and ends, from the card's own edges, since the module slides in.
const edges = (card: Locator, buttons: string) => card.evaluate((element, selector) => {
  const frame = element.getBoundingClientRect();
  return [...element.querySelectorAll(selector)].map((button) => {
    const box = button.getBoundingClientRect();
    return [Math.round(box.left - frame.left), Math.round(frame.right - box.right)];
  });
}, buttons);

// Every row starts and ends where the first does, and ChatGPT's is a link, or a button where the page opens the app.
async function expectOneColumn(card: Locator, tag = 'A') {
  await expect(card.locator('.aic-choice')).toHaveCount(3);
  const [column, ...rows] = await edges(card, '.aic-choice');
  expect(rows).toEqual([column, column]);
  const chatGpt = card.locator('[data-provider="chatgpt"]');
  expect(await chatGpt.evaluate((element) => element.tagName)).toBe(tag);
  await expect(chatGpt).toHaveCSS('text-decoration-line', 'none');
}

test.describe('on a computer', () => {
  test.use({ viewport: COMPUTER });

  for (const form of ['popup', 'panel', 'page', 'inline', 'search'] as const) {
    test(`${form}: the rows line up`, async ({ page }) => {
      const card = await openStep(page, form);
      await expectOneColumn(card);
    });
  }

  for (const lang of LANGUAGES) {
    test(`${lang}: the panel's rows line up, and so do the ones shown for a question`, async ({ page }) => {
      const card = await openStep(page, 'panel', lang);
      await expectOneColumn(card);
      await page.locator('.aic-field-input').fill('A calm book');
      await page.keyboard.press('Enter');
      const asked = page.locator('.aic-panel .aic-turn .aic-invite');
      await expect(asked).toBeVisible();
      await expectOneColumn(asked);
    });
  }

  test('the rows of the connect window line up', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Connect your AI' }).click();
    const dialog = page.getByRole('dialog', { name: 'Connect your AI' });
    await expectOneColumn(dialog.locator('.aic-choices'));
  });

  test('the Web Components line the rows up in their shadow root', async ({ page }) => {
    await page.goto('/elements.html');
    const card = page.locator('aiconnect-chat[variant="inline"] .aic-invite');
    await expect(card).toBeVisible();
    await expectOneColumn(card);
  });
});

test.describe('in Chrome on an iPhone', () => {
  test.use(phone(devices['iPhone 15'], CHROME_IOS));

  for (const lang of ['en', 'he']) {
    test(`${lang}: the rows line up`, async ({ page }) => {
      await expectOneColumn(await openStep(page, 'inline', lang));
    });
  }
});

test.describe('in Chrome on Android', () => {
  test.use(phone(devices['Pixel 7']));

  test('the rows line up', async ({ page }) => {
    await expectOneColumn(await openStep(page, 'panel'), 'BUTTON');
  });
});
