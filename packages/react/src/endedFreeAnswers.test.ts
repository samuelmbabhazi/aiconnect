// The conversation TensorPass's free answers answered, once they ended (useKeptConversation.ts), read from `useAiChat`
// on the stand-ins of React (chatHook.testing.ts): the last answer is kept with it, a page loaded after it shows it
// above the invitation to sign in, and a sign in on that page goes on with it.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { AiConnect, ConnectionState } from '@tensorpass/aiconnect';
import { conversationKey } from './savedConversation.ts';
import type { ChatTurn, UseAiChatOptions } from './useAiChat.ts';
import { bookSession, cells, connect, runCleanups, useAiChat } from './chatHook.testing.ts';

const options: UseAiChatOptions = { system: 'You answer about books.' };
const SHOP = conversationKey({ variant: 'hook', system: 'You answer about books.' });
const ENDED: ConnectionState = { status: 'noWallet', free: { left: 0, ended: 'free_used' } };

// A page's tab, whose sessionStorage the test reads in the map it returns.
function openTab(t: { after: (cleanup: () => void) => void }): Map<string, string> {
  const values = new Map<string, string>();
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

// A page that loads in `state`, whose client `tell` moves to another one.
function openPage(state: ConnectionState) {
  connect(bookSession().session);
  const { client } = cells.context as { client: AiConnect & { state: ConnectionState } };
  const listeners = new Set<(next: ConnectionState) => void>();
  client.state = state;
  Object.assign(client, {
    settledState: async () => client.state,
    subscribe: (listener: (next: ConnectionState) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  });
  return (next: ConnectionState) => [...listeners].forEach((listener) => listener(client.state = next));
}

// Starts a render of the hook from its first cell, as React does once its state changed.
function nextRender(): void {
  runCleanups();
  cells.cursor = 0;
  cells.effects = [];
}

// Renders the hook and runs the effects of that render.
function useRenderedChat() {
  nextRender();
  const chat = useAiChat(options);
  for (const effect of cells.effects) {
    const cleanup = effect();
    if (typeof cleanup === 'function') {
      cells.cleanups.push(cleanup as () => void);
    }
  }
  return chat;
}

// Lets the settled state the effects wait for arrive.
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

// A page with one free answer left, whose first bytes end the free answers, as the gateway's count of 0 does.
function openLastAnswerPage(): void {
  const { session } = bookSession('Try Piranesi.');
  const tell = openPage({ status: 'noWallet', free: { left: 1, session: {
    ...session, chat: (...call) => {
      tell(ENDED);
      return session.chat(...call);
    },
  } } });
}

const shown = (turns: ChatTurn[]) => turns.map(({ question, answer }) => [question, answer]);
const keptIn = (tab: Map<string, string>) => (
  JSON.parse(tab.get(SHOP) ?? '{"turns":[]}') as { turns: ChatTurn[]; signInId?: string });
const LAST = [['Which book next?', 'Try Piranesi.']];

test('the last free answer is kept, and a page loaded after it shows it and goes on with it once signed in',
  async (t) => {
    const tab = openTab(t);
    openLastAnswerPage();
    const page = useRenderedChat();
    await settle();
    await page.send('Which book next?');
    useRenderedChat();
    await settle();
    assert.deepEqual(shown(keptIn(tab).turns), LAST, 'the tab keeps the last answer');

    const tell = openPage(ENDED);
    useRenderedChat();
    await settle();
    const next = useRenderedChat();
    await settle();
    assert.equal(next.restored, true);
    assert.deepEqual(shown(next.turns), LAST, 'the next page shows it');

    tell({ status: 'connected', providerName: 'TensorPass', model: 'm', session: bookSession().session,
      account: 'tensorpass', signInId: 'first' });
    useRenderedChat();
    await settle();
    assert.deepEqual(shown(useRenderedChat().turns), LAST);
    assert.deepEqual([shown(keptIn(tab).turns), keptIn(tab).signInId], [LAST, 'first'], 'the sign in keeps it');
  });

test('a page loaded once the free answers ended shows what an earlier page kept', async (t) => {
  openTab(t).set(SHOP, JSON.stringify({ format: 2, account: 'tensorpass', free: true, open: true,
    turns: [{ question: 'Which book next?', answer: 'Try Piranesi.', tools: [] }],
    exchanges: [[{ role: 'user', content: 'Which book next?' }, { role: 'assistant', content: 'Try Piranesi.' }]] }));
  openPage(ENDED);
  useRenderedChat();
  await settle();
  assert.deepEqual(shown(useRenderedChat().turns), LAST);
});
