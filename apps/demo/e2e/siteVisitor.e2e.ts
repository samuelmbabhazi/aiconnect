// Two people who use one computer after each other, with the same AI Wallet, on a site with its own accounts. The page
// is a pretend bank that writes who is signed in, kept in a cookie, in the `visitor` of its chat. A played wallet asks
// for the balance or for a transfer, and says whether what it was sent holds the first customer's balance. The next
// customer finds nothing of the conversation or of the approvals: after a sign out, in a second tab, after a session
// that ended with no sign out, and on a page that stays.

import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';

const BALANCE = '18,240.55';

function playBank(context: BrowserContext) {
  return context.addInitScript((balance) => {
    let calls = 0;
    const text = (content: string) => ({ message: { role: 'assistant', content }, finishReason: 'stop', model: 'm' });
    const call = (name: string) => ({ finishReason: 'toolCalls', model: 'm', message: { role: 'assistant', content: '',
      toolCalls: [{ id: `c${Date.now()}${calls++}`, name, arguments: {} }] } });
    const answer = (messages: { role: string; content: string }[]) => {
      const last = messages.at(-1)!;
      if (last.role === 'tool') {
        return text(last.content.includes(balance) ? `You have ${balance}.` : 'Sent.');
      }
      if (/balance/.test(last.content)) {
        return call('get_balance');
      }
      return /Send/.test(last.content) ? call('send_money')
        : text(JSON.stringify(messages).includes(balance) ? 'I read a balance.' : 'I read no balance.');
    };
    Object.assign(window, { aiwallet: { isAIWallet: true, host: 'extension', onLink: () => () => undefined,
      request: async (method: string, params: { messages: { role: string; content: string }[] },
        onEvent?: (event: unknown) => void) => {
        if (method !== 'chat') {
          return { connected: true, providerName: 'Claude', model: 'm' };
        }
        onEvent?.({ kind: 'start', providerName: 'Claude', model: 'm' });
        const reply = answer(params.messages);
        onEvent?.({ kind: 'text', delta: reply.message.content });
        return reply;
      } } });
    addEventListener('DOMContentLoaded', () => {
      const tool = (name: string, readOnlyHint: boolean) => (
        { name, description: name, inputSchema: { type: 'object' }, annotations: { readOnlyHint } });
      Object.assign(document.querySelector('aiconnect-chat')!, { tools: {
        listTools: async () => [tool('get_balance', true), tool('send_money', false)],
        callTool: async (name: string) => (name === 'get_balance' ? balance : 'sent'),
      } });
    });
  }, BALANCE);
}

// Opens the bank as the customer its cookie names, or as nobody.
async function openBank(page: Page, customer: string) {
  await page.context().addCookies([{ name: 'customer', value: customer, url: 'http://localhost:4615' }]);
  await page.goto('/bank.html');
  await expect(page.locator('.aic-account')).toContainText('Claude');
}

test.beforeEach(async ({ context }) => {
  await playBank(context);
  await context.route('**/bank.html', async (route) => {
    const cookie = (await route.request().allHeaders()).cookie ?? '';
    const customer = /customer=(\w*)/.exec(cookie)?.[1] ?? '';
    await route.fulfill({ contentType: 'text/html', body: `<!doctype html><html lang="en"><title>Bank</title>
      <script src="/aiconnect-elements.js" defer></script>
      <aiconnect-chat system="You help the customers of a bank." approval="ask" visitor="${customer}"></aiconnect-chat>
      </html>` });
  });
});

async function ask(page: Page, question: string) {
  await page.getByRole('textbox', { name: 'Ask a question' }).fill(question);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
}

const lastAnswer = (page: Page) => page.locator('.aic-answer').last();

async function readBalance(page: Page) {
  await ask(page, 'What is my balance?');
  await expect(lastAnswer(page)).toHaveText(`You have ${BALANCE}.`);
}

async function findsNothing(page: Page) {
  await expect(page.locator('.aic-question')).toHaveCount(0);
  await ask(page, 'Hello');
  await expect(lastAnswer(page)).toHaveText('I read no balance.');
}

test('a customer finds their conversation on the next page, and a sign out leaves none of it', async ({ page }) => {
  await openBank(page, 'ana');
  await readBalance(page);
  await openBank(page, 'ana');
  await expect(lastAnswer(page)).toHaveText(`You have ${BALANCE}.`);
  await ask(page, 'Hello');
  await expect(lastAnswer(page)).toHaveText('I read a balance.');
  await openBank(page, '');
  await findsNothing(page);
  await openBank(page, 'ben');
  await expect(page.locator('.aic-question')).toHaveCount(1);
  await expect(page.locator('body')).not.toContainText(BALANCE);
});

test('the next customer finds nothing after a session that ended with no sign out', async ({ page }) => {
  await openBank(page, 'ana');
  await readBalance(page);
  await openBank(page, 'ben');
  await findsNothing(page);
});

test('a second tab the first customer left finds nothing once the next customer loads it', async ({ context }) => {
  const [first, second] = [await context.newPage(), await context.newPage()];
  await openBank(first, 'ana');
  await readBalance(first);
  await openBank(second, '');
  await openBank(second, 'ben');
  await first.reload();
  await findsNothing(first);
});

test('on a page that stays, the next customer finds no conversation, no typed question and no approval', async ({
  page,
}) => {
  await openBank(page, 'ana');
  await ask(page, 'Send 20 to Rent');
  await page.getByRole('button', { name: 'Always approve in this chat' }).click();
  await expect(lastAnswer(page)).toHaveText('Sent.');
  await ask(page, 'Send 30 to Rent');
  await expect(page.locator('.aic-answer')).toHaveText(['Sent.', 'Sent.']);
  await page.getByRole('textbox', { name: 'Ask a question' }).fill('My code is 4411');
  await page.locator('aiconnect-chat').evaluate((chat) => chat.setAttribute('visitor', 'ben'));
  await expect(page.locator('.aic-question')).toHaveCount(0);
  await expect(page.getByRole('textbox', { name: 'Ask a question' })).toHaveValue('');
  await ask(page, 'Send 900 to Carl');
  await expect(page.getByRole('button', { name: 'Always approve in this chat' })).toBeVisible();
  await expect(page.locator('.aic-answer')).toHaveCount(0);
});

test('a conversation started before the sign in goes on after it', async ({ page }) => {
  await openBank(page, '');
  await readBalance(page);
  await openBank(page, 'ana');
  await expect(lastAnswer(page)).toHaveText(`You have ${BALANCE}.`);
});
