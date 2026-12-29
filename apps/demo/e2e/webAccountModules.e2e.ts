// A module's chat with a web account, the gateway played: a TensorPass account without a plan gets the offer
// to subscribe in the chat and in the search bar's answer, and is answered once the plan is active, the badge
// names the plan's level in full on a phone, the account menu's sign out brings the connection step back, the
// question box grows without a scrollbar for one line, an answer's addresses become short links above the site's own
// line under the question box, an answer's code block scrolls inside the module on a phone and copies its code, and
// an OpenRouter account with no credit left reads the address of its credits page beside Try again, then signs out
// to another account.

import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { BILLING_PAGE, CORS, playGateway, signedIn, SITE_KEY } from './playedGateway.ts';

async function ask(page: Page, question: string) {
  await page.getByRole('textbox', { name: 'Ask a question' }).fill(question);
  await page.getByRole('button', { name: 'Send' }).click();
}

test('an account without a plan gets the plans, and the question is answered once the plan is active', async ({
  page, context,
}) => {
  const plan = { active: false };
  await playGateway(context, plan);
  await signedIn(page);
  await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
  await ask(page, 'A calm book');
  const offer = page.locator('.aic-plan-offer');
  await expect(offer).toContainText('Your TensorPass account has no plan yet');
  await expect(offer.locator('.aic-plan-price')).toHaveText(['$5.00 a month', '$20.00 a month', '$50.00 a month']);
  await expect(offer.locator('.aic-plan-levels').nth(2)).toHaveText('Quick, Smart, Expert');
  await expect(page.locator('.aic-error')).toHaveCount(0);

  const billing = context.waitForEvent('page');
  await offer.getByRole('button', { name: 'Choose Pro' }).click();
  await expect(await billing).toHaveURL(BILLING_PAGE);
  plan.active = true;
  await page.bringToFront();
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
  await expect(page.locator('.aic-question')).toHaveCount(1);
  await expect(offer).toHaveCount(0);
});

test('the search bar offers the plans to an account without one, and answers once the plan is active', async ({
  page, context,
}) => {
  const plan = { active: false };
  await playGateway(context, plan);
  await signedIn(page);
  await page.goto(`/?module=search&siteKey=${SITE_KEY}`);
  await page.getByRole('searchbox', { name: 'Ask this site' }).fill('A calm book');
  await page.getByRole('button', { name: 'Send' }).click();
  const offer = page.locator('.aic-search-result .aic-plan-offer');
  await expect(offer).toContainText('Your TensorPass account has no plan yet');
  await expect(offer.locator('.aic-plan-price')).toHaveText(['$5.00 a month', '$20.00 a month', '$50.00 a month']);
  await expect(page.locator('.aic-error')).toHaveCount(0);

  plan.active = true;
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(page.locator('.aic-search-result .aic-answer')).toHaveText('Try Piranesi.');
  await expect(offer).toHaveCount(0);
});

test('on a phone the badge names the level in full, and Sign out brings the connection step back', async ({
  page, context,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await playGateway(context, { active: true });
  await signedIn(page);
  await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
  const model = page.locator('.aic-account-model');
  await expect(model).toHaveText('Quick');
  expect(await model.evaluate((chip) => chip.scrollWidth <= chip.clientWidth)).toBe(true);
  await ask(page, 'A calm book');
  await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
  await ask(page, 'Another one');
  await expect(page.locator('.aic-answer')).toHaveCount(2);

  await page.getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Sign out of TensorPass' }).click();
  await expect(page.locator('.aic-question')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue with TensorPass' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Continue with OpenRouter' })).toBeVisible();
  await ask(page, 'A third question');
  await expect(page.locator('.aic-question')).toContainText('A third question');
  await expect(page.locator('.aic-turn').getByRole('button', { name: 'Continue with OpenRouter' }))
    .toBeVisible();
});

test('the question box shows no scrollbar for one line, grows to six, then scrolls', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/?module=inline');
  const field = page.getByRole('textbox', { name: 'Ask a question' });
  const measure = () => field.evaluate((box) => ({
    height: box.clientHeight, scrolls: box.scrollHeight > box.clientHeight, overflow: getComputedStyle(box).overflowY,
  }));
  await field.fill('One line');
  const one = await measure();
  expect(one).toMatchObject({ scrolls: false, overflow: 'hidden' });
  await field.fill(Array.from({ length: 6 }, (_, line) => `Line ${line + 1}`).join('\n'));
  const six = await measure();
  expect(six.height).toBeGreaterThan(one.height);
  expect(six.overflow).toBe('hidden');
  await field.fill(Array.from({ length: 14 }, (_, line) => `Line ${line + 1}`).join('\n'));
  expect(await measure()).toMatchObject({ scrolls: true, overflow: 'auto' });
  const send = await page.getByRole('button', { name: 'Send' }).boundingBox();
  const box = await page.locator('.aic-field').boundingBox();
  expect(send!.x + send!.width).toBeLessThanOrEqual(box!.x + box!.width);
});

test('an answer\'s bare address, path and bold link become links, above the site\'s line under the box', async ({
  page, context,
}) => {
  const answer = 'Read it at http://localhost:4615/books/piranesi. Or open **[Gilead](/books/gilead)**, on /books/new.';
  await playGateway(context, { active: true, answer });
  await signedIn(page);
  await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
  await ask(page, 'A calm book');
  const links = page.locator('.aic-answer a');
  await expect(links).toHaveText(['this page', 'Gilead', 'this page']);
  await expect(links.first()).toHaveAttribute('href', 'http://localhost:4615/books/piranesi');
  await expect(links.last()).toHaveAttribute('href', '/books/new');
  await expect(page.locator('.aic-answer strong a')).toHaveAttribute('href', '/books/gilead');

  const credit = page.locator('.aic-module-foot').getByRole('link', { name: 'Powered by TensorPass' });
  await expect(credit).toHaveAttribute('href', /utm_source=localhost&utm_medium=referral&utm_campaign=ai_credit/);
  const composer = await page.locator('.aic-composer').boundingBox();
  const foot = await page.locator('.aic-module-foot').boundingBox();
  expect(foot!.y).toBeGreaterThanOrEqual(composer!.y + composer!.height);
});

test('an answer\'s code block shows its language, scrolls inside the module on a phone and copies its code', async ({
  page, context,
}) => {
  const install = 'npm install @tensorpass/aiconnect @tensorpass/aiconnect-react';
  const mount = 'export const Help = () => <AiChatPanel siteKey="tpk_live_0123456789" suggestions={["Shipping"]} />;';
  const fence = (language: string, code: string) => `\x60\x60\x60${language}\n${code}\n\x60\x60\x60`;
  const answer = `Install both packages:\n\n${fence('bash', install)}\n\nThen:\n${fence('tsx', mount)}`;
  await page.setViewportSize({ width: 320, height: 720 });
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await playGateway(context, { active: true, answer });
  await signedIn(page);
  await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
  await ask(page, 'How do I install it?');
  const blocks = page.locator('.aic-answer .aic-code');
  await expect(blocks.locator('pre code')).toHaveText([install, mount]);
  await expect(blocks.locator('.aic-code-language')).toHaveText(['bash', 'tsx']);
  await expect(page.locator('.aic-answer')).not.toContainText('\x60\x60\x60');
  const pre = blocks.nth(1).locator('pre');
  expect(await pre.evaluate((box) => box.scrollWidth > box.clientWidth)).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);

  const copyMount = blocks.nth(1).getByRole('button', { name: 'Copy code' });
  await copyMount.click();
  await expect(blocks.nth(1).getByRole('button', { name: 'Copied' })).toBeVisible();
  await expect(blocks.nth(1).getByRole('status')).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(mount);
  await expect(copyMount).toBeVisible({ timeout: 4000 });
});

// OpenRouter refuses every chat with the 402 it gives an account with no credit left.
async function playOpenRouterWithoutCredit(context: BrowserContext) {
  await context.route('https://openrouter.ai/api/v1/models/**', (route) => route.fulfill({
    headers: CORS, json: { data: { id: 'openrouter/auto', architecture: { input_modalities: ['text'] } } },
  }));
  await context.route('https://openrouter.ai/api/v1/chat/completions', (route) => (
    route.request().method() === 'OPTIONS'
      ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({ status: 402, headers: CORS, json: { error: { code: 402, message: 'Insufficient credits' } } })
  ));
}

test('an OpenRouter account with no credit left reads where to add credit and signs out to another', async ({
  page, context,
}) => {
  await playOpenRouterWithoutCredit(context);
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('e2e-seeded')) {
      sessionStorage.setItem('e2e-seeded', '1');
      localStorage.setItem('aiconnect:web-account', JSON.stringify({ account: 'openrouter', key: 'sk-or-v1-played' }));
    }
  });
  await page.goto('/?module=inline');
  await ask(page, 'A calm book');
  const error = page.locator('.aic-error');
  await expect(error).toContainText('Your OpenRouter account has no credit left. Add credit at '
    + 'https://openrouter.ai/settings/credits, or sign out to connect another account.');
  await expect(error.getByRole('button')).toHaveText(['Try again']);
  // A credit used up is no failure: the words come without the red.
  await expect(error).toHaveAttribute('data-spent', 'true');
  await expect(error).toHaveRole('status');

  await page.locator('.aic-head').getByRole('button', { name: 'Account' }).click();
  await page.getByRole('menuitem', { name: 'Sign out of OpenRouter' }).click();
  await expect(page.locator('.aic-question')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Continue with OpenRouter' })).toBeVisible();
});
