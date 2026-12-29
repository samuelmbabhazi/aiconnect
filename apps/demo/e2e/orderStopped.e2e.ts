// An answer stopped after the bookshop's order ran, the gateway played: by the answer guard, which shows the safe
// answer in place of the stopped text, by the visitor's Stop, and by the visitor who leaves the page while it runs.
// The turn keeps the order's card, the next question's model reads the order, so the order runs once, and the next
// page after a reload, or after the visitor comes back, shows the card and reads the order.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { playGateway, signedIn, SITE_KEY } from './playedGateway.ts';
import type { PlayedAnswer, PlayedPlan, PlayedRequest } from './playedGateway.ts';

const ORDER = { calls: [{ id: 'o1', name: 'place_order', arguments: { title: 'Piranesi' } }] };
const QUESTION = 'Order one Piranesi';
const FOLLOW_UP = 'Did my order go through?';
// The name of one of the shop's tools, which its guards keep out of the answers.
const GUARDED = 'Your order 1 is placed by place_order.';
const SAFE_ANSWER = 'This answer was held back because it broke the site\'s rules. Try asking another way.';

const ordered = (request: PlayedRequest) => request.messages.some((message) => message.tool_call_id === 'o1');

// The played model, which orders the book for the question, answers the order's result with `afterOrder`, and
// answers the follow up from the conversation it reads: a model that reads no order places it again. With
// `holdAfterOrder`, the gateway holds the request that follows the order, which the visitor then stops.
function playedShop(afterOrder: string, holdAfterOrder = false) {
  const requests: PlayedRequest[] = [];
  const plan: PlayedPlan = {
    active: true,
    script(request): PlayedAnswer {
      requests.push(request);
      const last = request.messages.at(-1)!;
      if (last.role === 'tool') {
        return last.tool_call_id === 'o1' ? afterOrder : 'Your order 2 is placed.';
      }
      if (String(last.content) === QUESTION) {
        plan.hold = holdAfterOrder;
        return ORDER;
      }
      return ordered(request) ? 'Order 1 is placed.' : { calls: [{ ...ORDER.calls[0], id: 'o2' }] };
    },
  };
  return { plan, requests };
}

const placedOrders = (page: Page) => page.evaluate(
  async (path) => (await import(path) as { placedOrders: unknown[] }).placedOrders, '/src/shopTools.ts',
);

const roles = (request: PlayedRequest) => request.messages.map((message) => message.role);

const CHAT_PAGE = `/?module=inline&approval=ask&siteKey=${SITE_KEY}`;

// Asks the question of the inline chat and approves its order for the conversation.
async function askOrder(page: Page) {
  await page.goto(CHAT_PAGE);
  await page.getByRole('textbox', { name: 'Ask a question' }).fill(QUESTION);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Always approve in this chat' }).click();
}

// Asks the follow up, whose model reads the order and answers without placing it again.
async function askFollowUp(page: Page, requests: PlayedRequest[]) {
  await page.getByRole('textbox', { name: 'Ask a question' }).fill(FOLLOW_UP);
  await page.keyboard.press('Enter');
  await expect(page.locator('.aic-answer').last()).toHaveText('Order 1 is placed.');
  const asked = requests.at(-1)!;
  expect(roles(asked).slice(1, 4)).toEqual(['user', 'assistant', 'tool']);
  expect(String(asked.messages[3].content)).toMatch(/"order":1,"title":"Piranesi"/);
}

// The next page after a reload shows the turn with its order's card, and its model reads the order.
async function reloadAndAsk(page: Page, requests: PlayedRequest[]) {
  await page.reload();
  await expect(page.locator('.aic-question').first()).toHaveText(new RegExp(`${QUESTION}$`));
  await expect(page.locator('.aic-tool[data-status="done"]')).toHaveCount(1);
  await askFollowUp(page, requests);
  expect(await placedOrders(page)).toHaveLength(0);
}

test('an answer the guard stopped after the order ran shows the safe answer and keeps the order', async ({
  page, context,
}) => {
  const { plan, requests } = playedShop(GUARDED);
  await playGateway(context, plan);
  await signedIn(page);
  await askOrder(page);
  await expect(page.locator('.aic-answer').last()).toHaveText(SAFE_ANSWER);
  await expect(page.locator('.aic-tool[data-status="done"]')).toHaveCount(1);
  await askFollowUp(page, requests);
  expect(roles(requests.at(-1)!)).toEqual(['system', 'user', 'assistant', 'tool', 'assistant', 'user']);
  expect(requests.at(-1)!.messages[4].content).toBe(SAFE_ANSWER);
  expect(await placedOrders(page)).toHaveLength(1);
  await reloadAndAsk(page, requests);
});

test('an answer the visitor stopped after the order ran keeps the order', async ({ page, context }) => {
  const { plan, requests } = playedShop('Your order 1 is placed.', true);
  await playGateway(context, plan);
  await signedIn(page);
  await askOrder(page);
  await expect(page.locator('.aic-tool[data-status="done"]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Stop' }).click();
  await expect(page.locator('.aic-turn').last()).toContainText('Answer stopped');
  await expect(page.locator('.aic-tool[data-status="done"]')).toHaveCount(1);
  plan.hold = false;
  await askFollowUp(page, requests);
  expect(roles(requests.at(-1)!)).toEqual(['system', 'user', 'assistant', 'tool', 'user']);
  expect(await placedOrders(page)).toHaveLength(1);
  await reloadAndAsk(page, requests);
});

test('an answer running as the visitor leaves the page after the order ran keeps the order', async ({
  page, context,
}) => {
  const { plan, requests } = playedShop('Your order 1 is placed.', true);
  await playGateway(context, plan);
  await signedIn(page);
  await askOrder(page);
  await expect(page.locator('.aic-tool[data-status="done"]')).toHaveCount(1);
  expect(await placedOrders(page)).toHaveLength(1);
  await page.goto('/approvals.html');
  plan.hold = false;
  await page.goto(CHAT_PAGE);
  await expect(page.locator('.aic-question').first()).toHaveText(new RegExp(`${QUESTION}$`));
  await expect(page.locator('.aic-turn').last()).toContainText('Answer stopped');
  await expect(page.locator('.aic-tool[data-status="done"]')).toHaveCount(1);
  await askFollowUp(page, requests);
  expect(roles(requests.at(-1)!)).toEqual(['system', 'user', 'assistant', 'tool', 'user']);
  expect(await placedOrders(page)).toHaveLength(0);
});
