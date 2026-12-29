// The conversation a chat keeps on a site with its own accounts, which `visitor` names (siteVisitor.ts), read from
// `useAiChat` on the stand-ins of React (chatHook.testing.ts): it goes back to the visitor it was kept for alone, waits
// while the site does not tell who is signed in, and goes with the visitor who leaves.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conversationKey } from './savedConversation.ts';
import type { SiteVisitor } from './siteVisitor.ts';
import type { ChatTurn } from './useAiChat.ts';
import { bookSession, cells, connect, runCleanups, useAiChat } from './chatHook.testing.ts';

const BANK = 'You answer the customers of a bank.';
const KEY = conversationKey({ variant: 'hook', system: BANK });

// What an earlier page kept: a balance the bank gave, for `visitor` when it names one.
const keptFor = (visitor?: string, fields: object = {}) => JSON.stringify({
  format: 2, account: null, open: true, ...(visitor && { visitor }), ...fields,
  turns: [{ question: 'My balance?', answer: 'You have 18,240.55.', tools: [] }],
  exchanges: [[{ role: 'user', content: 'My balance?' }, { role: 'assistant', content: 'You have 18,240.55.' }]],
});

// A page's tab, whose sessionStorage a test reads and writes in the map it returns.
function openTab(t: { after: (cleanup: () => void) => void }, kept?: string): Map<string, string> {
  const values = new Map<string, string>(kept ? [[KEY, kept]] : []);
  const sessionStorage = {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => void values.set(key, value),
    removeItem: (key: string) => void values.delete(key),
  };
  Object.assign(globalThis, { window: { sessionStorage, addEventListener() {}, removeEventListener() {} } });
  t.after(() => {
    runCleanups();
    Reflect.deleteProperty(globalThis, 'window');
  });
  return values;
}

// Starts a render of the hook from its first cell, as React does once its state changed.
function nextRender(): void {
  runCleanups();
  cells.cursor = 0;
  cells.effects = [];
}

// Renders the chat for `visitor` and runs the effects of that render, as React does.
function useRenderedChat(visitor: SiteVisitor) {
  nextRender();
  const chat = useAiChat({ system: BANK, visitor });
  for (const effect of cells.effects) {
    const cleanup = effect();
    if (typeof cleanup === 'function') {
      cells.cleanups.push(cleanup as () => void);
    }
  }
  return chat;
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// The questions the chat shows: its turns are the sixth cell the hook asks for.
const shown = () => (cells.values[5] as ChatTurn[]).map(({ question }) => question);
const visitorKept = (tab: Map<string, string>) => (JSON.parse(tab.get(KEY)!) as { visitor?: string }).visitor;

test('a page gives a conversation back to the visitor it was kept for', async (t) => {
  const tab = openTab(t, keptFor('ana'));
  connect(bookSession().session);
  useRenderedChat('ana');
  await settle();
  assert.deepEqual(shown(), ['My balance?']);
  assert.equal(visitorKept(tab), 'ana');
});

for (const [who, visitor] of [['another visitor', 'ben'], ['nobody', null], ['nobody, as an empty ID', '']] as const) {
  test(`a page where ${who} is signed in forgets it, and its model reads none of it`, async (t) => {
    const tab = openTab(t, keptFor('ana'));
    const { session, requests } = bookSession();
    connect(session);
    const chat = useRenderedChat(visitor);
    await settle();
    assert.deepEqual(shown(), []);
    assert.equal(tab.size, 0);
    await chat.send('Hello');
    assert.doesNotMatch(JSON.stringify(requests), /18,240/);
  });
}

test('a page the free answers answer forgets another visitor\'s conversation too', async (t) => {
  const free = { status: 'noWallet', free: { session: bookSession().session, left: 2 } };
  const tab = openTab(t, keptFor('ana', { account: 'tensorpass', free: true }));
  connect(bookSession().session, free as never);
  useRenderedChat('ben');
  await settle();
  assert.deepEqual(shown(), []);
  assert.equal(tab.size, 0);
});

test('a page that does not tell who is signed in shows, sends and writes over nothing, until it tells', async (t) => {
  const kept = keptFor('ana');
  const tab = openTab(t, kept);
  const { session, requests } = bookSession('Hi.');
  connect(session);
  const chat = useRenderedChat(undefined);
  await settle();
  assert.deepEqual(shown(), []);
  await chat.send('Hello');
  useRenderedChat(undefined);
  assert.doesNotMatch(JSON.stringify(requests), /18,240/);
  assert.equal(tab.get(KEY), kept);
  useRenderedChat('ana');
  await settle();
  assert.deepEqual(shown(), ['My balance?', 'Hello']);
});

test('a conversation started before the sign in goes on with the visitor, and is kept as theirs', async (t) => {
  const tab = openTab(t, keptFor());
  connect(bookSession().session);
  useRenderedChat(null);
  await settle();
  assert.deepEqual(shown(), ['My balance?']);
  useRenderedChat('ana');
  await settle();
  assert.deepEqual(shown(), ['My balance?']);
  assert.equal(visitorKept(tab), 'ana');
});

for (const [change, next] of [['another one signs in', 'ben'], ['they sign out', null],
  ['the page no longer names them', undefined]] as const) {
  test(`the chat of a page that stays starts again as its visitor leaves: ${change}`, async (t) => {
    const tab = openTab(t, keptFor('ana'));
    connect(bookSession().session);
    useRenderedChat('ana');
    await settle();
    assert.deepEqual(shown(), ['My balance?']);
    useRenderedChat(next);
    await settle();
    assert.deepEqual(shown(), []);
    assert.equal(tab.size, 0);
  });
}
