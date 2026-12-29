// The cards a page without React draws for a turn's tool results, through the `renderToolResults` property of
// <aiconnect-chat> and <aiconnect-search>. The page is the Web Components page, whose `search_books` tool runs on the
// demo's MCP server. A played wallet answers each question with a call to it, then with a text that streams piece by
// piece as the test lets it, so a test reads that the card waits for the end of the answer.

import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';

interface PlayedWindow extends Window {
  // Streams the next piece of the answer, or ends it when no piece is left.
  nextPiece: () => void;
  // What the page's callback received, and the cards it drew.
  calls: { question: string; results: (string | null)[]; attachments: number }[];
}

const PIECES = ['Piranesi ', 'is calm, ', 'and so is Gilead.'];
const ANSWER = PIECES.join('');

async function playWallet(page: Page) {
  await page.addInitScript((pieces) => {
    const waiting: (() => void)[] = [];
    let ready = 0;
    const piece = () => new Promise<void>((resolve) => {
      if (ready > 0) {
        ready -= 1;
        resolve();
      } else {
        waiting.push(resolve);
      }
    });
    const answer = (message: unknown, finishReason: string) => ({ message, finishReason, model: 'claude-test' });
    let asked = 0;
    Object.assign(window, {
      calls: [],
      nextPiece: () => {
        const next = waiting.shift();
        if (next) {
          next();
        } else {
          ready += 1;
        }
      },
      aiwallet: {
        isAIWallet: true,
        host: 'extension',
        onLink: () => () => undefined,
        request: async (method: string, params: { messages: { role: string }[] },
          onEvent?: (event: unknown) => void) => {
          if (method === 'status' || method === 'connect') {
            return { connected: true, providerName: 'Claude', model: 'claude-test' };
          }
          if (method !== 'chat') {
            return {};
          }
          onEvent?.({ kind: 'start', providerName: 'Claude', model: 'claude-test' });
          if (params.messages.at(-1)?.role === 'user') {
            asked += 1;
            const call = { id: `c${asked}`, name: 'search_books', arguments: { mood: 'calm' } };
            return answer({ role: 'assistant', content: '', toolCalls: [call] }, 'toolCalls');
          }
          for (const delta of pieces) {
            await piece();
            onEvent?.({ kind: 'text', delta });
          }
          await piece();
          return answer({ role: 'assistant', content: pieces.join('') }, 'stop');
        },
      },
    });
  }, PIECES);
}

// Sets a callback on the element that draws the books a search found, with a field and a button in the card.
async function drawCards(element: Locator) {
  await element.evaluate((target) => {
    const page = window as unknown as PlayedWindow;
    Object.assign(target, {
      renderToolResults: (
        turn: { question: string; tools: { result: string | null }[] }, context: { attachments: unknown[] },
      ) => {
        page.calls.push({
          question: turn.question, results: turn.tools.map((tool) => tool.result),
          attachments: context.attachments.length,
        });
        const found = turn.tools.find((tool) => tool.result)?.result;
        if (!found) {
          return null;
        }
        const card = document.createElement('section');
        card.className = 'shelf';
        for (const { title } of JSON.parse(found) as { title: string }[]) {
          const line = document.createElement('p');
          line.textContent = title;
          card.append(line);
        }
        const note = document.createElement('input');
        note.setAttribute('aria-label', 'Note');
        const order = document.createElement('button');
        order.textContent = 'Order';
        order.addEventListener('click', () => {
          order.textContent = 'Ordered';
        });
        card.append(note, order);
        return card;
      },
    });
  });
}

const CALM_BOOKS = ['Piranesi', 'Gilead'];
const INLINE = 'aiconnect-chat[variant="inline"]';

async function ask(chat: Locator, question: string) {
  const field = chat.locator('.aic-field-input');
  await field.fill(question);
  await field.press('Enter');
}

const stream = (page: Page, pieces: number) => page.evaluate((count) => {
  for (let piece = 0; piece < count; piece += 1) {
    (window as unknown as PlayedWindow).nextPiece();
  }
}, pieces);

// Every piece, then the end of the answer.
const streamAll = (page: Page) => stream(page, PIECES.length + 1);

// Whether a card shows on the screen: one left out of every slot keeps its place in the page with no box.
const shelves = (element: Locator) => element.locator('.shelf:visible');

async function openChat(page: Page): Promise<Locator> {
  await playWallet(page);
  await page.goto('/elements.html');
  const chat = page.locator(INLINE);
  await drawCards(chat);
  return chat;
}

test('a chat draws the node its renderToolResults returns, under the answer', async ({ page }) => {
  const chat = await openChat(page);
  await ask(chat, 'A calm book');
  await stream(page, PIECES.length);
  await expect(chat.locator('.aic-answer')).toHaveText(ANSWER);
  await expect(chat.locator('.shelf')).toHaveCount(0);
  await stream(page, 1);
  await expect(shelves(chat).locator('p')).toHaveText(CALM_BOOKS);
  const answer = await chat.locator('.aic-answer').boundingBox();
  const shelf = await shelves(chat).boundingBox();
  expect(shelf!.y).toBeGreaterThanOrEqual(answer!.y + answer!.height);
  const calls = await page.evaluate(() => (window as unknown as PlayedWindow).calls);
  expect(calls.map(({ results }) => results.length)).not.toContain(0);
});

test('a search bar draws the node its renderToolResults returns, and a new search replaces it', async ({ page }) => {
  await playWallet(page);
  await page.goto('/elements.html');
  const search = page.locator('aiconnect-search');
  await drawCards(search);
  const field = search.locator('.aic-search-input');
  await field.fill('A calm book');
  await field.press('Enter');
  await streamAll(page);
  await expect(shelves(search).locator('p')).toHaveText(CALM_BOOKS);
  await field.fill('Another calm book');
  await field.press('Enter');
  await streamAll(page);
  await expect(search.locator('.aic-answer')).toHaveText(ANSWER);
  await expect(search.locator('.shelf')).toHaveCount(1);
  await expect(shelves(search)).toHaveCount(1);
});

test('the page\'s own styles reach the card', async ({ page }) => {
  const chat = await openChat(page);
  await page.addStyleTag({ content: '.shelf { border-top: 7px solid rgb(1, 2, 3); }' });
  await ask(chat, 'A calm book');
  await streamAll(page);
  await expect(shelves(chat)).toHaveCSS('border-top', '7px solid rgb(1, 2, 3)');
});

test('the card stays in place while the next answer streams', async ({ page }) => {
  const chat = await openChat(page);
  await ask(chat, 'A calm book');
  await streamAll(page);
  const note = chat.getByRole('textbox', { name: 'Note' });
  await note.fill('for tonight');
  await chat.getByRole('button', { name: 'Order' }).click();
  await ask(chat, 'One more');
  await stream(page, 1);
  await note.focus();
  await stream(page, 1);
  await expect(note).toBeFocused();
  await expect(note).toHaveValue('for tonight');
  await stream(page, PIECES.length - 1);
  await expect(shelves(chat)).toHaveCount(2);
  await expect(note.first()).toHaveValue('for tonight');
  await expect(chat.getByRole('button', { name: 'Ordered' })).toHaveCount(1);
});

test('a card that follows the answer is drawn from the whole answer', async ({ page }) => {
  const chat = await openChat(page);
  await chat.evaluate((target) => Object.assign(target, {
    renderToolResults: (turn: { answer: string }) => {
      const named = document.createElement('ul');
      named.className = 'shelf';
      for (const title of ['Piranesi', 'Gilead'].filter((book) => turn.answer.includes(book))) {
        const line = document.createElement('li');
        line.textContent = title;
        named.append(line);
      }
      return named.childElementCount ? named : null;
    },
  }));
  await ask(chat, 'A calm book');
  await streamAll(page);
  await expect(shelves(chat).locator('li')).toHaveText(CALM_BOOKS);
});

test('a card is drawn again once a tool returns, for the data its markup does not show', async ({ page }) => {
  const chat = await openChat(page);
  await chat.evaluate((target) => Object.assign(target, {
    renderToolResults: (turn: { tools: { result: string | null }[] }) => {
      const count = document.createElement('button');
      count.textContent = 'Count';
      const returned = turn.tools.filter((tool) => tool.result).length;
      count.addEventListener('click', () => {
        count.textContent = `${returned} returned`;
      });
      return count;
    },
  }));
  await ask(chat, 'A calm book');
  await streamAll(page);
  await expect(chat.locator('.aic-answer')).toHaveText(ANSWER);
  await chat.getByRole('button', { name: 'Count' }).click();
  await expect(chat.getByRole('button', { name: '1 returned' })).toBeVisible();
});

test('a node the page keeps and changes itself shows the whole answer\'s words', async ({ page }) => {
  const chat = await openChat(page);
  await chat.evaluate((target) => {
    const card = document.createElement('section');
    const words = document.createElement('p');
    card.append(words);
    Object.assign(target, {
      renderToolResults: (turn: { answer: string }) => {
        words.textContent = `${turn.answer.length} letters`;
        return card;
      },
    });
  });
  await ask(chat, 'A calm book');
  await streamAll(page);
  await expect(chat.getByText(`${ANSWER.length} letters`)).toBeVisible();
});

test('a fragment, a text node and null draw as the page gives them', async ({ page }) => {
  const chat = await openChat(page);
  await chat.evaluate((target) => Object.assign(target, {
    renderToolResults: (turn: { question: string }) => {
      if (turn.question === 'nothing') {
        return null;
      }
      const fragment = document.createDocumentFragment();
      fragment.append('two ', Object.assign(document.createElement('b'), { className: 'shelf', textContent: 'books' }));
      return turn.question === 'fragment' ? fragment : document.createTextNode('plain words');
    },
  }));
  for (const question of ['fragment', 'text', 'nothing']) {
    await ask(chat, question);
    await streamAll(page);
    await expect(chat.locator('.aic-answer').last()).toHaveText(ANSWER);
    await expect(chat.getByRole('button', { name: 'Send' })).toBeVisible();
  }
  await expect(chat.locator('.aic-results')).toHaveCount(2);
  await expect(chat.getByText('two books')).toBeVisible();
  await expect(chat.getByText('plain words')).toBeVisible();
});

test('a callback that throws, or returns anything but a node, draws nothing and the chat goes on', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && message.text().includes('renderToolResults')) {
      errors.push(message.text());
    }
  });
  const chat = await openChat(page);
  await chat.evaluate((target) => Object.assign(target, {
    renderToolResults: (turn: { question: string; tools: { result: string | null }[] }) => {
      if (turn.tools.some((tool) => tool.result) && turn.question === 'throws') {
        throw new Error('no such book');
      }
      return turn.tools.some((tool) => tool.result) ? '<img src=x onerror="document.title = \'ran\'">' : null;
    },
  }));
  for (const question of ['throws', 'markup']) {
    await ask(chat, question);
    // One piece at a time, so the module draws the turn at each of them.
    for (let count = 1; count <= PIECES.length; count += 1) {
      await stream(page, 1);
      await expect(chat.locator('.aic-answer').last()).toHaveText(PIECES.slice(0, count).join('').trim());
    }
    await stream(page, 1);
    await expect(chat.getByRole('button', { name: 'Send' })).toBeVisible();
  }
  await expect(chat.locator('.aic-results')).toHaveCount(0);
  await expect(page).not.toHaveTitle('ran');
  // Once for each turn, however many pieces its answer had.
  expect(errors).toHaveLength(2);
  expect(errors[0]).toContain('no such book');
});

test('a property set before the script loads draws the cards', async ({ page }) => {
  await playWallet(page);
  let serve = () => {};
  const held = new Promise<void>((resolve) => {
    serve = resolve;
  });
  await page.route('**/aiconnect-elements.js', async (route) => {
    await held;
    await route.continue();
  });
  await page.goto('/elements.html', { waitUntil: 'commit' });
  const chat = page.locator(INLINE);
  await drawCards(chat);
  serve();
  await ask(chat, 'A calm book');
  await streamAll(page);
  await expect(shelves(chat).locator('p')).toHaveText(CALM_BOOKS);
});

test('a new callback draws the cards again, and null takes them away', async ({ page }) => {
  const chat = await openChat(page);
  // Both callbacks draw the same markup, so only the click tells their cards apart.
  const drawButton = (clicked: string) => chat.evaluate((target, label) => Object.assign(target, {
    renderToolResults: () => {
      const button = Object.assign(document.createElement('button'), { className: 'shelf', textContent: 'Order' });
      button.addEventListener('click', () => {
        button.textContent = label;
      });
      return button;
    },
  }), clicked);
  await drawButton('first');
  await ask(chat, 'A calm book');
  await streamAll(page);
  await expect(chat.locator('.aic-answer')).toHaveText(ANSWER);
  await drawButton('second');
  await shelves(chat).click();
  await expect(shelves(chat)).toHaveText(['second']);
  await chat.evaluate((target) => Object.assign(target, { renderToolResults: null }));
  await expect(chat.locator('.shelf')).toHaveCount(0);
  await expect(chat.locator('.aic-results')).toHaveCount(0);
});

test('the cards leave with New chat, and come back on the next page and when the element moves', async ({ page }) => {
  const chat = await openChat(page);
  await ask(chat, 'A calm book');
  await streamAll(page);
  await expect(chat.locator('.aic-answer')).toHaveText(ANSWER);
  await expect(chat.getByRole('button', { name: 'Send' })).toBeVisible();
  await page.reload();
  await drawCards(chat);
  await expect(shelves(chat).locator('p')).toHaveText(CALM_BOOKS);
  await chat.evaluate((element) => document.querySelector('header')!.after(element));
  await expect(shelves(chat)).toHaveCount(1);
  await expect(chat.locator('.shelf')).toHaveCount(1);
  await chat.getByRole('button', { name: 'New chat' }).click();
  await expect(chat.locator('.shelf')).toHaveCount(0);
});
