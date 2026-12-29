// TensorPass's free answers on a site with its site key, the gateway played: a visitor signed in to nothing gets
// the free answers with the count left under each, then the invitation to sign in, TensorPass first; a page opened
// later shows the invitation at once; free answers that end in the middle of an answer show the invitation alone,
// and the answer ends once the visitor signs in; a site without a key keeps the connection step; a browser a program
// drives gets no free answer; and a TensorPass account whose week of free answers is used gets the plans.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { asVisitorBrowser, CORS, playFreeAnswers, playGateway, signedIn, SITE_KEY } from './playedGateway.ts';
import type { PlayedAnswer, PlayedRequest } from './playedGateway.ts';

// A desktop Chrome's user agent, in place of the headless one Playwright's Chromium gives.
const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) '
  + 'Chrome/143.0.0.0 Safari/537.36';
const SHOTS = process.env.FREE_SHOTS;

async function ask(page: Page, question: string) {
  await page.getByRole('textbox', { name: 'Ask a question' }).fill(question);
  await page.getByRole('button', { name: 'Send' }).click();
}

async function shot(page: Page, name: string) {
  if (SHOTS) {
    await page.locator('.aic-module').first().screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
  }
}

// Keeps each streamed answer open after its words, until the test calls `endAnswer` in the page.
async function holdTheAnswersEnd(page: Page) {
  await page.addInitScript(() => {
    const fetched = window.fetch.bind(window);
    const ended = new Promise<void>((resolve) => Object.assign(window, { endAnswer: resolve }));
    window.fetch = async (input, init) => {
      const response = await fetched(input, init);
      if (!response.headers.get('content-type')?.includes('text/event-stream')) {
        return response;
      }
      const [words, end] = (await response.text()).split(/(?=data: \[DONE\])/);
      const held = new TransformStream<Uint8Array, Uint8Array>({
        flush: async (stream) => {
          await ended;
          stream.enqueue(new TextEncoder().encode(end));
        },
      });
      const body = new Blob([words]).stream().pipeThrough(held);
      return new Response(body, { status: response.status, headers: response.headers });
    };
  });
}

// The three answers, each with the count left under it, the last one with none.
async function useTheFreeAnswers(page: Page) {
  await ask(page, 'A calm book');
  await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
  await expect(page.locator('.aic-free-left')).toHaveText('2 free answers left on this site');
  await shot(page, 'left');
  await ask(page, 'Another one');
  await expect(page.locator('.aic-free-left')).toHaveText('1 free answer left on this site');
  await ask(page, 'And a last one');
  await expect(page.locator('.aic-answer')).toHaveCount(3);
  await expect(page.locator('.aic-free-left')).toHaveCount(0);
}

test.describe('a visitor signed in to nothing', () => {
  test.use({ userAgent: CHROME });

  test('gets the free answers with the count left, then the invitation to sign in, TensorPass first', async ({
    page, context,
  }) => {
    await playFreeAnswers(context, { left: 3 });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await expect(page.locator('.aic-free-intro')).toHaveText(
      'This site answers your first few questions for free, with no sign in. Free AI models write the answers, and '
      + 'their providers may use your question for training.');
    await shot(page, 'empty');
    await useTheFreeAnswers(page);

    const invitation = page.locator('.aic-invite');
    await expect(invitation).toContainText('Keep the conversation going');
    await expect(invitation.locator('button, a').first())
      .toHaveText('Continue with TensorPassFree answers when available');
    await expect(invitation.getByRole('button', { name: 'Continue with OpenRouter' })).toBeVisible();
    await shot(page, 'invitation');

    await ask(page, 'One more');
    await expect(page.locator('.aic-question')).toHaveCount(4);
    await expect(page.locator('.aic-invite')).toHaveCount(1);
    await expect(page.locator('.aic-answer')).toHaveCount(3);
    await shot(page, 'invitation-pending');
  });

  test('a page opened after the free answers ended shows the invitation under the question at once', async ({
    page, context,
  }) => {
    const free = { left: 0, calls: [] as string[] };
    await playFreeAnswers(context, free);
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-invite')).toContainText('You have used the free answers of this site.');
    await expect(page.locator('.aic-question')).toHaveCount(1);
    await expect(page.locator('.aic-error')).toHaveCount(0);

    free.calls.length = 0;
    await page.reload();
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-invite')).toBeVisible();
    expect(free.calls).toEqual([]);
  });

  test('free answers paused for the day say so in the invitation', async ({ page, context }) => {
    await playFreeAnswers(context, { left: 3, busy: true });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-invite')).toContainText('Free answers are paused on this site for today.');
  });

});

test.describe('a visitor whose free answers ended', () => {
  test.use({ userAgent: CHROME });

  test('a page loaded again after the last free answer shows the conversation, with that answer', async ({
    page, context,
  }) => {
    await playFreeAnswers(context, { left: 3 });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await useTheFreeAnswers(page);
    await expect(page.locator('.aic-answer').last()).toHaveText('Try Piranesi.');
    await page.reload();
    await expect(page.locator('.aic-question')).toContainText(['A calm book', 'Another one', 'And a last one']);
    await expect(page.locator('.aic-answer')).toHaveCount(3);
    await expect(page.locator('.aic-invite')).toContainText('Keep the conversation going');
    await shot(page, 'reloaded');
  });
});

test.describe('a visitor whose last free answer still streams', () => {
  test.use({ userAgent: CHROME });

  test('the invitation waits for the end of the last free answer', async ({ page, context }) => {
    await playFreeAnswers(context, { left: 1 });
    await asVisitorBrowser(page);
    await holdTheAnswersEnd(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-answer')).toContainText('Try Piranesi.');
    await expect(page.getByRole('button', { name: 'Stop' })).toBeVisible();
    await expect(page.locator('.aic-invite')).toHaveCount(0);
    await page.evaluate(() => (window as unknown as { endAnswer: () => void }).endAnswer());
    await expect(page.locator('.aic-invite')).toBeVisible();
    await expect(page.locator('.aic-error')).toHaveCount(0);
  });
});

test.describe('a visitor whose free answers end in the middle of an answer', () => {
  test.use({ userAgent: CHROME });

  // The last free answer goes to the step that asks for the tool, and the gateway refuses the step that brings its
  // result, as an answer on tensorpass.app met it on 22 December 2026.
  test('free answers that end after a tool ran show the invitation alone, and the answer ends once signed in', async ({
    page, context,
  }) => {
    // The role of the last message of each request the model answered: the free answer's first step, then the
    // step that the sign in continues, with the tool's result.
    const asked: string[] = [];
    const search = { id: 's1', name: 'search_books', arguments: { mood: 'calm' } };
    const script = (request: PlayedRequest): PlayedAnswer => {
      const last = request.messages.at(-1)?.role ?? '';
      asked.push(last);
      return last === 'tool' ? 'Try Piranesi.' : { calls: [search] };
    };
    await playGateway(context, { active: true, script, signIn: true });
    await playFreeAnswers(context, { left: 1, script });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-invite')).toContainText('You have used the free answers of this site.');
    await shot(page, 'ended-after-tool');
    await expect(page.locator('.aic-invite')).toHaveCount(1);
    await expect(page.locator('.aic-error')).toHaveCount(0);

    const popup = page.waitForEvent('popup');
    await page.locator('.aic-invite').getByRole('button', { name: 'Continue with TensorPass' }).click();
    await (await popup).waitForEvent('close');
    await expect(page.locator('.aic-answer')).toHaveText('Try Piranesi.');
    await shot(page, 'ended-after-tool-signed-in');
    await expect(page.locator('.aic-question')).toHaveCount(1);
    await expect(page.locator('.aic-invite')).toHaveCount(0);
    await expect(page.locator('.aic-error')).toHaveCount(0);
    expect(asked).toEqual(['user', 'tool']);
  });
});

test.describe('a visitor signed in to nothing, in another language or on a site without a key', () => {
  test.use({ userAgent: CHROME });

  test('the invitation reads in Hebrew from right to left', async ({ page, context }) => {
    await playFreeAnswers(context, { left: 0 });
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}&lang=he&theme=dark`);
    await page.getByRole('textbox').first().fill('ספר רגוע');
    await page.keyboard.press('Enter');
    await expect(page.locator('.aic-invite')).toContainText('המשך עם TensorPass');
    await shot(page, 'invitation-he');
  });

  test('a site without a site key offers the accounts, with no free answer', async ({ page, context }) => {
    const free = { left: 3, calls: [] as string[] };
    await playFreeAnswers(context, free);
    await asVisitorBrowser(page);
    await page.goto('/?module=inline');
    await expect(page.locator('.aic-free-intro')).toHaveCount(0);
    await ask(page, 'A calm book');
    await expect(page.locator('.aic-answer')).toHaveCount(0);
    await expect(page.locator('.aic-invite')).toContainText('Connect your AI');
    await expect(page.getByRole('button', { name: 'Continue with TensorPass' })).toHaveCount(0);
    expect(free.calls).toEqual([]);
  });
});

test.describe('a script on the page', () => {
  test.use({ userAgent: CHROME });

  test('that fills the field and sends with no key, paste, tap or click of a person gets no free answer', async ({
    page, context,
  }) => {
    const free = { left: 3, calls: [] as string[] };
    await playFreeAnswers(context, free);
    await asVisitorBrowser(page);
    await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
    await expect(page.locator('.aic-free-intro')).toBeVisible();
    await page.evaluate(() => {
      const field = document.querySelector<HTMLTextAreaElement>('textarea')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, 'A calm book');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.evaluate(() => document.querySelector<HTMLButtonElement>('button[aria-label="Send"]')!.click());
    await expect(page.locator('.aic-question')).toContainText('A calm book');
    await expect(page.locator('.aic-invite')).toContainText('Free answers are not available here.');
    await expect(page.locator('.aic-question')).toHaveCount(1);
    await expect(page.locator('.aic-answer')).toHaveCount(0);
    expect(free.calls).toEqual([]);
    expect(await page.evaluate(() => localStorage.getItem('aiconnect:free-answers'))).toBeNull();
  });
});

test('a browser a program drives gets no free answer', async ({ page, context }) => {
  const free = { left: 3, calls: [] as string[] };
  await playFreeAnswers(context, free);
  await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
  await expect(page.locator('.aic-free-intro')).toHaveCount(0);
  await ask(page, 'A calm book');
  await expect(page.locator('.aic-answer')).toHaveCount(0);
  expect(free.calls).toEqual([]);
});

test('a TensorPass account whose week of free answers is used gets the plans', async ({ page, context }) => {
  await playGateway(context, { active: false });
  await context.route('https://plan.tensorpass.app/v1/chat/completions', (route) => (
    route.request().method() === 'OPTIONS' ? route.fulfill({ status: 204, headers: CORS })
      : route.fulfill({ status: 402, headers: CORS, json: { error: { type: 'plan_error', code: 'plan_free_week_used',
        message: 'The free answers of this week are used.' } } })));
  await signedIn(page);
  await page.goto(`/?module=inline&siteKey=${SITE_KEY}`);
  await ask(page, 'A calm book');
  const offer = page.locator('.aic-plan-offer');
  await expect(offer).toContainText('You have used this week\'s free answers');
  await expect(page.locator('.aic-error')).toHaveCount(0);
});
