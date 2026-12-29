// Arabic glyphs can extend below the title's line box. Clipping them drops the dots of a final ي, which then reads as
// ى, a different letter. Long titles must still truncate with an ellipsis.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

type Form = 'inline' | 'page';

// Extra room for glyphs above and below the line, with no change to the layout.
const ROOM = 'padding-block: 20px; margin-block: -20px;';

async function openChat(page: Page, form: Form) {
  await page.goto(`/?module=${form}&lang=ar`);
  if (form === 'page') {
    await page.getByRole('button', { name: 'وضع الذكاء الاصطناعي' }).click();
  }
  const title = page.locator('.aic-head-title');
  await expect(title).toContainText('الاصطناعي');
  // The demo bundles this font, whose glyphs extend below the line. A fallback font might not, and would hide the bug.
  await expect.poll(() => page.evaluate(() => [...document.fonts].some(
    ({ family, status }) => family.includes('Noto Sans Arabic') && status === 'loaded',
  ))).toBe(true);
  // The full page slides in, so wait for the animations that move the title.
  await title.evaluate(async (element) => {
    await document.fonts.ready;
    const moving = document.getAnimations().filter(
      ({ effect }) => effect instanceof KeyframeEffect && effect.target?.contains(element),
    );
    await Promise.all(moving.map((animation) => animation.finished));
  });
}

// Whether the header renders the same once `style` applies to its title. Repainting can shift a color by 1 of 255,
// while a clipped or covered glyph shifts it by far more, so small differences are ignored.
async function headerMatchesWithTitleStyle(page: Page, style: string) {
  const head = page.locator('.aic-head');
  const before = await head.screenshot({ animations: 'disabled' });
  await page.addStyleTag({ content: `.aic-head .aic-head-title { ${style} }` });
  const after = await head.screenshot({ animations: 'disabled' });
  return page.evaluate(async (shots) => {
    const [first, second] = await Promise.all(shots.map(async (shot) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      return context.getImageData(0, 0, image.width, image.height).data;
    }));
    return first!.length === second!.length && first!.every((value, index) => Math.abs(value - second![index]!) <= 16);
  }, [before.toString('base64'), after.toString('base64')]);
}

for (const form of ['inline', 'page'] as const) {
  test(`the Arabic title of the ${form} chat is not clipped`, async ({ page }) => {
    await openChat(page, form);
    expect(await headerMatchesWithTitleStyle(page, ROOM)).toBe(true);
  });
}

test('the model label does not cover the Arabic title', async ({ page }) => {
  await page.route('https://openrouter.ai/**', (route) => route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('aiconnect:web-account', JSON.stringify({ account: 'openrouter', key: 'sk-or-v1-played' }));
  });
  await openChat(page, 'page');
  await expect(page.locator('.aic-account-model')).toBeVisible();
  // Raising the title above everything reveals any glyph that was covered.
  expect(await headerMatchesWithTitleStyle(page, `position: relative; z-index: 1; ${ROOM}`)).toBe(true);
});

test('a long Arabic title truncates with an ellipsis within the header', async ({ page }) => {
  await openChat(page, 'inline');
  const layout = await page.locator('.aic-head-title').evaluate((element) => {
    element.textContent = 'اسأل الذكاء الاصطناعي '.repeat(12);
    const box = element.getBoundingClientRect();
    const head = element.closest('.aic-head-text')?.getBoundingClientRect();
    return {
      truncated: getComputedStyle(element).overflowX !== 'visible' && element.scrollWidth > element.clientWidth,
      inside: head !== undefined && box.left >= head.left - 1 && box.right <= head.right + 1,
    };
  });
  expect(layout).toEqual({ truncated: true, inside: true });
  // Without the ellipsis the header renders differently, so the browser does draw one.
  expect(await headerMatchesWithTitleStyle(page, 'text-overflow: clip;')).toBe(false);
});
