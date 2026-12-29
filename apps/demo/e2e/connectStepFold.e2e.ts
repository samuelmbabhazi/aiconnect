// A visitor without AI Wallet sees the connection step's buttons without scrolling the conversation: on a
// laptop's screen (1366 by 657 pixels of page, 1280 by 720, 1440 by 900) in the popup, the side panel, the full
// page mode and the inline chat, and on an iPhone. The compact step comes before the suggested questions, and the
// questions appear with it once the wallet check ends, so they never move down when the step arrives.
// The demo's web fonts can land after the questions show, and the step's title takes two lines in the fallback
// font and one in Reddit Sans, which moves the questions up by 22 pixels. The test that reads the questions from
// the page's first frame loads the page without its web fonts, so the module alone can move them.

import { devices, expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

const IPHONE = devices['iPhone 15'];

const CHOICES = ['Continue with ChatGPT', 'Continue with Claude', 'Continue with OpenRouter'];

type Form = 'popup' | 'panel' | 'page' | 'inline';

const LAPTOPS = [{ width: 1366, height: 657 }, { width: 1280, height: 720 }, { width: 1440, height: 900 }];

// Opens the module and waits for its entrance to end, so the boxes read are where they rest.
async function openModule(page: Page, form: Form, tap = false) {
  await page.goto(`/?module=${form}`);
  const opener = { popup: '.aic-fab', panel: '.aic-launcher', page: '.aic-launcher', inline: null }[form];
  if (opener) {
    await (tap ? page.locator(opener).tap() : page.locator(opener).click());
  }
  const module = page.locator(`.aic-${form}`);
  await module.evaluate((element) => Promise.all(element.getAnimations().map((animation) => animation.finished)));
  return module;
}

// Every button of the step lies inside the conversation's visible box.
async function expectStepInView(module: Locator, buttons: string[]) {
  const log = (await module.locator('.aic-log').boundingBox())!;
  for (const name of buttons) {
    const button = (await module.locator('.aic-choice', { hasText: name }).boundingBox())!;
    expect(button.y, name).toBeGreaterThanOrEqual(log.y);
    expect(button.y + button.height, name).toBeLessThanOrEqual(log.y + log.height);
  }
}

for (const viewport of LAPTOPS) {
  for (const form of ['popup', 'panel', 'page', 'inline'] as const) {
    test(`${form} at ${viewport.width} by ${viewport.height}: the connect buttons show without scrolling`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      const module = await openModule(page, form);
      await expectStepInView(module, CHOICES);
      await expect(module.locator('.aic-suggestion').first()).toBeVisible();
    });
  }
}

test('the suggested questions never move once they show', async ({ page }) => {
  // The page draws in its fallback fonts from its first frame to its last, so only the module can move the
  // questions.
  await page.route('**/*', (route) => (route.request().resourceType() === 'font' ? route.abort() : route.fallback()));
  // Every frame from the page's start, the place of the first question, while it shows.
  await page.addInitScript(() => {
    const places: number[] = [];
    Object.assign(window, { questionPlaces: places });
    const read = () => {
      const question = document.querySelector('.aic-inline .aic-suggestion');
      if (question) {
        const log = question.closest('.aic-log')!;
        places.push(Math.round(question.getBoundingClientRect().top - log.getBoundingClientRect().top));
      }
      requestAnimationFrame(read);
    };
    requestAnimationFrame(read);
  });
  await page.goto('/?module=inline');
  await expect(page.locator('.aic-inline .aic-choice').first()).toBeVisible();
  // The places once the page's fonts settled and a frame passed with the step drawn.
  const places = await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise(requestAnimationFrame);
    return (window as unknown as { questionPlaces: number[] }).questionPlaces;
  });
  expect(places.length).toBeGreaterThan(0);
  expect(new Set(places).size).toBe(1);
});

test.describe('on an iPhone', () => {
  // Phones are emulated in Chromium, whatever browser the device list names.
  test.use({
    userAgent: IPHONE.userAgent, viewport: IPHONE.viewport, deviceScaleFactor: IPHONE.deviceScaleFactor,
    isMobile: IPHONE.isMobile, hasTouch: IPHONE.hasTouch,
  });

  test('the popup shows the accounts without scrolling', async ({ page }) => {
    const module = await openModule(page, 'popup', true);
    await expectStepInView(module, CHOICES);
  });
});
