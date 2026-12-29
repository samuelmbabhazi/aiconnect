// The developer's devId on the wallet's path: the client sends it with the wallet's status, connect and chats, so
// AI Wallet can send it to the TensorPass plan with the site's origin. A client without one sends no params.

import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { AiConnect } from './client.ts';
import type { WalletLink } from './types.ts';
import type { WalletProvider } from './walletProvider.ts';

const GLOBALS = ['window', 'location', 'localStorage', 'aiwallet'];
const DEV_ID = 'CkGjwUJL7S9F2FYyvFnh1ShgznwmoafdqD2BXZMzNnca';
const ANSWER = { message: { role: 'assistant', content: 'Hi' }, finishReason: 'stop', model: 'played' };

interface Asked {
  method: string;
  params: unknown;
}

// A page of shop.example with a wallet that already connected the site, and the requests the page sends it.
function pageWithWallet(): Asked[] {
  const stored = new Map<string, string>();
  const localStorage = {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  };
  const location = { href: 'https://shop.example/', origin: 'https://shop.example' };
  const asked: Asked[] = [];
  const wallet: WalletProvider = {
    isAIWallet: true,
    host: 'extension',
    onLink: () => () => undefined,
    request: (method, params) => {
      asked.push({ method, params });
      const link: WalletLink = { connected: true, providerName: 'TensorPass' };
      return Promise.resolve(method === 'chat' ? ANSWER : link);
    },
  };
  const values = { window: Object.assign(new EventTarget(), { localStorage, location }), location, localStorage,
    aiwallet: wallet };
  for (const [name, value] of Object.entries(values)) {
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
  }
  return asked;
}

afterEach(() => {
  for (const name of GLOBALS) {
    delete (globalThis as Record<string, unknown>)[name];
  }
});

async function chatOnce(client: AiConnect): Promise<void> {
  const state = await client.settledState();
  assert.equal(state.status, 'connected');
  if (state.status === 'connected') {
    await state.session.chat({ messages: [{ role: 'user', content: 'Hello' }] });
  }
}

test('a client with a devId sends it to the wallet with status, connect and every chat', async () => {
  const asked = pageWithWallet();
  const client = new AiConnect({ devId: ` ${DEV_ID} ` });
  await chatOnce(client);
  await client.connect();
  assert.deepEqual(asked.map(({ method }) => method), ['status', 'chat', 'connect']);
  assert.deepEqual(asked[0].params, { devId: DEV_ID });
  assert.equal((asked[1].params as { devId?: string }).devId, DEV_ID);
  assert.deepEqual(asked[2].params, { devId: DEV_ID });
});

test('connect names the AI the visitor picked, beside the devId when the client has one', async () => {
  const asked = pageWithWallet();
  await new AiConnect({ devId: DEV_ID }).connect({ provider: 'claude' });
  await new AiConnect().connect({ provider: 'chatgpt' });
  const connects = asked.filter(({ method }) => method === 'connect');
  assert.deepEqual(connects.map(({ params }) => params), [
    { devId: DEV_ID, provider: 'claude' }, { provider: 'chatgpt' },
  ]);
});

test('a client without a devId sends the wallet no params with status and none in its chats', async () => {
  const asked = pageWithWallet();
  await chatOnce(new AiConnect());
  assert.equal(asked[0].params, undefined);
  assert.equal('devId' in (asked[1].params as object), false);
});
