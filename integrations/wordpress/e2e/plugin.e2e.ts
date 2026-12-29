// The plugin on a real WordPress: its MCP server serves the published posts to an MCP client, with the text a
// membership plugin hides from a visitor hidden from the tools too, the editor inserts the chat block with its
// settings, and a page with the chat answers a visitor through AI Wallet, the visitor's model calling search_posts
// on the site. Only the provider is played by the test: Mistral asks for a
// search, then answers with the post the search returned.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { expect, test } from '@playwright/test';
import type { BrowserContext, Page } from '@playwright/test';
import { logInAsAdmin } from './adminLogin.ts';

const SITE = 'http://localhost:5046';
const MCP_URL = `${SITE}/wp-json/aiconnect/v1/mcp`;
const MISTRAL_CHAT = 'https://api.mistral.ai/v1/chat/completions';
const POST_TITLE = 'Feeding a sourdough starter';
// The developer ID that scripts/e2e.sh saves in the plugin's settings.
const DEV_ID = 'CkGjwUJL7S9F2FYyvFnh1ShgznwmoafdqD2BXZMzNnca';
const QUESTION = 'How often should I feed my starter?';
const ANSWER = 'Twice a day, with equal weights of flour and water.';

// The built wallet: the aiwallet repository next to this one, or the folder AIWALLET_DIST names.
const WALLET_DIR = process.env.AIWALLET_DIST
  ?? path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../aiwallet/dist');

interface WireRequest {
  messages: { role: string; content?: unknown }[];
  tools?: { function: { name: string } }[];
}

const chunk = (delta: Record<string, unknown>, finish?: string) => (
  `data: ${JSON.stringify({ choices: [{ index: 0, delta, finish_reason: finish ?? null }] })}\n\n`
);

const SEARCH_STREAM = [
  chunk({ tool_calls: [{ index: 0, id: 'call_posts', type: 'function', function: { name: 'search_posts' } }] }),
  chunk({ tool_calls: [{ index: 0, function: { arguments: '{"query":"sourdough starter"}' } }] }),
  chunk({}, 'tool_calls'),
  'data: [DONE]\n\n',
].join('');

const ANSWER_STREAM = [chunk({ content: ANSWER }), chunk({}, 'stop'), 'data: [DONE]\n\n'].join('');

async function mcpClient(): Promise<Client> {
  const client = new Client({ name: 'plugin-e2e', version: '0.1.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(MCP_URL)));
  return client;
}

function toolText(result: Awaited<ReturnType<Client['callTool']>>): string {
  return (result.content as { type: string; text: string }[]).map((part) => part.text).join('');
}

async function createWallet(context: BrowserContext): Promise<void> {
  const worker = context.serviceWorkers()[0] ?? await context.waitForEvent('serviceworker');
  const wallet = await context.newPage();
  await wallet.goto(`chrome-extension://${new URL(worker.url()).host}/wallet.html`);
  await wallet.getByLabel('Password', { exact: true }).fill('e2e wordpress password');
  await wallet.getByLabel('Repeat the password').fill('e2e wordpress password');
  await wallet.getByRole('button', { name: 'Create my wallet' }).click();
  await wallet.getByRole('button', { name: /^Mistral/ }).click();
  await wallet.getByLabel('Mistral API key').fill('e2e-mistral-key');
  await wallet.getByRole('button', { name: 'Connect' }).click();
  await expect(wallet.getByRole('heading', { name: 'Mistral is connected' })).toBeVisible();
  await wallet.close();
}

async function playMistral(context: BrowserContext): Promise<WireRequest[]> {
  const received: WireRequest[] = [];
  await context.route(MISTRAL_CHAT, async (route) => {
    const body = route.request().postDataJSON() as WireRequest;
    received.push(body);
    const searched = body.messages.some((message) => message.role === 'tool');
    await route.fulfill({
      status: 200, contentType: 'text/event-stream', body: searched ? ANSWER_STREAM : SEARCH_STREAM,
    });
  });
  return received;
}

test('the MCP server serves the published posts and pages only', async () => {
  const client = await mcpClient();
  const { tools } = await client.listTools();
  expect(tools.map((tool) => tool.name)).toEqual(['search_posts', 'get_post']);

  const found = JSON.parse(toolText(await client.callTool({ name: 'search_posts', arguments: { query: 'starter' } })));
  expect(found.map((post: { title: string }) => post.title)).toEqual([POST_TITLE]);
  expect(found[0].url).toBe(`${SITE}/feeding-a-sourdough-starter/`);

  const post = JSON.parse(toolText(await client.callTool({ name: 'get_post', arguments: { id: found[0].id } })));
  expect(post.content).toBe('Feed the starter twice a day with equal weights of flour and water.');

  // Each block's words stay apart, an attribute's `&gt;`, as the block editor writes a `>`, leaves no markup, and
  // `&apos;` is decoded.
  const [shaping] = JSON.parse(toolText(await client.callTool({ name: 'search_posts', arguments: { query: 'loaf' } })));
  const shaped = JSON.parse(toolText(await client.callTool({ name: 'get_post', arguments: { id: shaping.id } })));
  expect(shaped.content).toBe('Shaping Fold the dough\'s edges in. Fold Roll');

  // WordPress writes the apostrophe of a title as the entity &#8217;, which the title gives as a character.
  const proof = await client.callTool({ name: 'search_posts', arguments: { query: 'autolyse' } });
  const [note] = JSON.parse(toolText(proof));
  expect(note.title).toBe('Don’t rush the proof');

  const draft = await client.callTool({ name: 'search_posts', arguments: { query: 'rye' } });
  expect(toolText(draft)).toContain('No post or page matches');
  const missing = await client.callTool({ name: 'get_post', arguments: { id: 999999 } });
  expect(missing.isError).toBe(true);
  const noId = await client.callTool({ name: 'get_post', arguments: {} });
  expect(noId.isError).toBe(true);
  await client.close();
});

test('the MCP tools refuse arguments of the wrong type instead of casting them', async ({ request }) => {
  // Sent as raw JSON-RPC, since the MCP client refuses these arguments itself. PHP casts true and a
  // non-empty array to 1, so get_post used to answer with post 1, and an array query warned and searched
  // for "Array".
  const call = async (name: string, args: Record<string, unknown>) => {
    const response = await request.post(MCP_URL, {
      data: { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } },
    });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).result;
  };
  expect((await call('get_post', { id: [1] })).isError).toBe(true);
  expect((await call('get_post', { id: true })).isError).toBe(true);
  expect((await call('get_post', { id: 1.9 })).isError).toBe(true);
  expect((await call('search_posts', { query: ['starter'] })).isError).toBe(true);
  expect((await call('search_posts', { query: 'starter', limit: [1] })).isError).toBe(true);

  // JSON Schema reads 5.0 as the integer 5, and json_decode() reads it as a float. JSON.stringify writes 5.0 as 5,
  // so these calls are sent as text.
  const [starter] = JSON.parse((await call('search_posts', { query: 'starter' })).content[0].text);
  const callText = async (name: string, args: string) => {
    const response = await request.post(MCP_URL, {
      headers: { 'Content-Type': 'application/json' },
      data: `{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"${name}","arguments":${args}}}`,
    });
    expect(response.ok()).toBeTruthy();
    return JSON.parse((await response.json()).result.content[0].text);
  };
  expect((await callText('get_post', `{"id":${starter.id}.0}`)).title).toBe(POST_TITLE);
  expect((await call('get_post', { id: starter.id, start: true })).isError).toBe(true);
  expect(await callText('search_posts', '{"query":"starter","limit":1.0}')).toHaveLength(1);
});

test('the MCP server gives a post for members only the text its page shows a visitor', async ({ request }) => {
  const client = await mcpClient();
  const [members] = JSON.parse(
    toolText(await client.callTool({ name: 'search_posts', arguments: { query: 'proofing' } })),
  );
  expect(members.title).toBe('Cold proofing for members');
  expect(members.excerpt).toBe('Members only.');
  const post = JSON.parse(toolText(await client.callTool({ name: 'get_post', arguments: { id: members.id } })));
  expect(post.content).toBe('Members only.');
  await client.close();

  // The members only plugin hides the post on its page too, so the tools show what the page shows.
  const page = await (await request.get(members.url)).text();
  expect(page).toContain('Members only.');
  expect(page).not.toContain('14 hours');
});

test('the MCP tools bound their arguments and refuse a query longer than WP_Query searches', async ({ request }) => {
  // Sent as raw JSON-RPC, so the server's own checks answer.
  const rpc = async (method: string, params: Record<string, unknown>) => {
    const response = await request.post(MCP_URL, { data: { jsonrpc: '2.0', id: 1, method, params } });
    expect(response.ok()).toBeTruthy();
    return (await response.json()).result;
  };
  const [search, read] = (await rpc('tools/list', {})).tools;
  expect(search.inputSchema.properties.query.maxLength).toBe(400);
  expect(read.inputSchema.properties.id).toMatchObject({ minimum: 1, maximum: expect.any(Number) });

  // WP_Query drops a search longer than 1,600 bytes and lists the newest posts, which the tool gave as matches.
  const long = await rpc('tools/call', { name: 'search_posts', arguments: { query: `starter ${'x'.repeat(1600)}` } });
  expect(long.isError).toBe(true);
  expect(long.content[0].text).toBe('Give a query of 400 characters at most.');
  // 400 characters of 4 bytes each, 1,600 bytes, are still searched.
  const longest = await rpc('tools/call', { name: 'search_posts', arguments: { query: '😀'.repeat(400) } });
  expect(longest.isError).toBeUndefined();
  expect(longest.content[0].text).toContain('No post or page matches');
});

test('the block writes the chat with the site\'s MCP server, return page and dev-id, and loads its script', async ({
  page,
}) => {
  await page.goto(`${SITE}/ask-block/`);
  const element = page.locator('aiconnect-chat');
  await expect(element).toHaveAttribute('variant', 'popup');
  await expect(element).toHaveAttribute('mcp', MCP_URL);
  await expect(element).toHaveAttribute('launcher-label', 'Ask the club');
  await expect(element).toHaveAttribute('sign-in-callback', `${SITE}/wp-content/plugins/aiconnect/sign-in.html`);
  await expect(element).toHaveAttribute('dev-id', DEV_ID);
  await expect(page.getByRole('button', { name: 'Ask the club', exact: true })).toBeVisible();
  await expect(page.locator('script[src*="aiconnect-elements.js"]')).toHaveAttribute('defer', '');
});

test('the chat names the user signed in to the site by a hash, and says when nobody is', async ({ page }) => {
  const element = page.locator('aiconnect-chat');
  await page.goto(`${SITE}/ask-block/`);
  await expect(element).toHaveAttribute('visitor', '');
  await logInAsAdmin(page, SITE);
  await page.goto(`${SITE}/ask-block/`);
  await expect(element).toHaveAttribute('visitor', /^[0-9a-f]{12}$/);
});

test('the editor inserts the chat block and shows its settings', async ({ page }) => {
  await logInAsAdmin(page, SITE);
  await page.goto(`${SITE}/wp-admin/post-new.php`);
  const welcome = page.getByRole('dialog', { name: /Welcome/ });
  if (await welcome.isVisible({ timeout: 5000 }).catch(() => false)) {
    await welcome.getByRole('button', { name: 'Close' }).click();
  }
  await page.getByRole('button', { name: 'Block Inserter', exact: true }).click();
  await page.getByRole('searchbox', { name: 'Search' }).fill('AI Connect');
  await page.getByRole('option', { name: 'AI Connect Chat' }).click();
  const canvas = page.frameLocator('iframe[name="editor-canvas"]');
  await expect(canvas.getByText('Popup, opened from a button')).toBeVisible();
  await page.getByRole('radio', { name: 'Panel at the page edge' }).check();
  await expect(canvas.getByText('Panel at the page edge')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Button label' })).toBeVisible();
});

test('a visitor with AI Wallet asks the chat and their model answers from the posts', async ({ playwright }) => {
  const context = await playwright.chromium.launchPersistentContext('', {
    channel: 'chromium',
    args: [`--disable-extensions-except=${WALLET_DIR}`, `--load-extension=${WALLET_DIR}`],
  });
  await createWallet(context);
  const received = await playMistral(context);
  const site: Page = await context.newPage();
  await site.goto(`${SITE}/ask/`);

  const chat = site.locator('aiconnect-chat[variant="inline"]');
  await chat.getByRole('textbox', { name: 'Ask a question' }).fill(QUESTION);
  // A question asked before the connection opens the wallet's window at once.
  const approval = context.waitForEvent('page', { predicate: (page) => page.url().includes('/wallet.html#') });
  await chat.getByRole('button', { name: 'Send' }).click();
  await (await approval).getByRole('button', { name: 'Approve' }).click();

  await expect(chat.locator('.aic-answer').last()).toHaveText(ANSWER);
  await expect(chat.locator('.aic-tool').last()).toHaveAttribute('data-status', 'done');
  await expect(chat.locator('.aic-account')).toContainText('Answers with Mistral');
  expect(received[0].tools?.map((tool) => tool.function.name)).toEqual(['search_posts', 'get_post']);
  const toolResult = received[1].messages.find((message) => message.role === 'tool');
  expect(JSON.stringify(toolResult?.content)).toContain(POST_TITLE);
  await context.close();
});

test('get_post gives a long page in parts, each saying where the next one starts', async () => {
  const client = await mcpClient();
  const read = async (args: Record<string, unknown>) => client.callTool({ name: 'get_post', arguments: args });
  const [page] = JSON.parse(toolText(await client.callTool({ name: 'search_posts', arguments: { query: 'refund' } })));
  expect(page.title).toBe('Class questions');

  const first = JSON.parse(toolText(await read({ id: page.id })));
  expect(first.content).toHaveLength(8000);
  expect(first.content).not.toContain('refund');
  expect(first.next_start).toBe(8000);
  // The numbers and the note come before the text, and the note says in words that the text goes on.
  expect(Object.keys(first).slice(-4)).toEqual(['length', 'next_start', 'note', 'content']);
  expect(first.note).toBe(`This part holds characters 0 to 8000 of ${first.length}. The text goes on: call get_post `
    + `with id ${page.id} and start 8000 to read the next part before you answer from this text.`);
  const last = JSON.parse(toolText(await read({ id: page.id, start: first.next_start })));
  expect(last.content).toMatch(/Cancel up to 48 hours before a class for a full refund\.$/);
  expect(last.next_start).toBeUndefined();
  expect(last.note).toBeUndefined();
  expect(first.length).toBe(last.length);
  expect(first.content.length + last.content.length).toBe(first.length);

  const past = await read({ id: page.id, start: first.length });
  expect(past.isError).toBe(true);
  expect(toolText(past)).toBe(`This text has ${first.length} characters. Give a start below it.`);

  // A text that fits in one part reads as before.
  const search = await client.callTool({ name: 'search_posts', arguments: { query: 'starter' } });
  const [starter] = JSON.parse(toolText(search));
  expect(Object.keys(JSON.parse(toolText(await read({ id: starter.id }))))).not.toContain('length');
  expect(starter.passage).toBeUndefined();
  await client.close();
});

// Chinese writes most words in two characters, such as 退款, a refund, which the search for some of a query's words
// left out with the words of one or two letters, such as "of" and "to", so it found nothing for a Chinese query.
test('a search for some of its words keeps the two character words of Chinese', async () => {
  const client = await mcpClient();
  const result = await client.callTool({ name: 'search_posts', arguments: { query: '退款 政策' } });
  const pages: { title: string }[] = JSON.parse(toolText(result));
  expect(pages.map((page) => page.title)).toContain('退课须知');
  // です, "is", stands on the page as on most Japanese pages, and says nothing about its subject.
  const japanese = await client.callTool({ name: 'search_posts', arguments: { query: '返品 です' } });
  expect(toolText(japanese)).toBe('No post or page matches "返品 です". Try other words.');
  const none = await client.callTool({ name: 'search_posts', arguments: { query: 'of to' } });
  expect(toolText(none)).toBe('No post or page matches "of to". Try other words.');
  await client.close();
});

// On 18 December 2026 a visitor's model searched "classes cancellation refund", which WordPress found nowhere since
// no page holds all three words, and answered that the site has no refund policy. Another time it found the page,
// read its first 8,000 characters and gave the same answer, the refund being in the part after.
test('a search finds the pages with some of its words, and a long page\'s passage where they appear', async () => {
  const client = await mcpClient();
  const search = async (query: string) => JSON.parse(toolText(
    await client.callTool({ name: 'search_posts', arguments: { query } }),
  ));
  const [page] = await search('classes cancellation refund');
  expect(page.title).toBe('Class questions');
  expect(page.passage).toBe('Can I get a refund? Cancel up to 48 hours before a class for a full refund.');

  const read = JSON.parse(toolText(
    await client.callTool({ name: 'get_post', arguments: { id: page.id, start: page.passage_start } }),
  ));
  // The refund's sentence ends the page, so the part read from the passage's start is the passage.
  expect(read.content).toBe(page.passage);
  expect(page.passage_start + page.passage.length).toBe(read.length);

  // A word alone, or words no page holds, find as before.
  expect((await search('refund'))[0].title).toBe('Class questions');
  const none = await client.callTool({ name: 'search_posts', arguments: { query: 'croissant lamination' } });
  expect(toolText(none)).toBe('No post or page matches "croissant lamination". Try other words.');
  await client.close();
});

// Burmese, Hindi, Bengali, Tamil and Thai write their vowels as combining marks, and the search cut each word at its
// marks, so a Burmese query of three words, two of them on the page, found nothing.
test('a search keeps the combining marks of a word, so a Burmese query finds a page with two words', async () => {
  const client = await mcpClient();
  const [page] = JSON.parse(toolText(
    await client.callTool({ name: 'search_posts', arguments: { query: 'အတန်း ပယ်ဖျက် မူဝါဒ' } }),
  ));
  expect(page.title).toBe('အတန်း မေးခွန်းများ');
  await client.close();
});
