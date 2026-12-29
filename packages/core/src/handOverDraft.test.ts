// The question another iPhone browser carries to Safari in the fragment of the page's address: what the Safari
// link carries, what the app link leaves out, and what a link anyone writes gives back.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DRAFT_MAX_BYTES, draftOfPage, keepReloadDraft, pageWithDraft, routeWithDraft, takeDraft, takeReloadDraft,
} from './handOverDraft.ts';
import { walletRouteOf } from './walletRoute.ts';
import type { BrowserSignals } from './visitorBrowser.ts';

const PAGE = 'https://shop.example/books?q=sea&lang=fr';
const IPHONE_17 = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const CHROME_IOS = `${IPHONE_17} CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1`;
const CHROME_IOS_16 = CHROME_IOS.replace('OS 17_4', 'OS 16_7');
const SAFARI_IOS = `${IPHONE_17} Version/17.4 Mobile/15E148 Safari/604.1`;
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) '
  + 'Chrome/142.0.0.0 Safari/537.36';

const signals = (userAgent: string): BrowserSignals => ({ userAgent, brands: [], brave: false, mobile: false });

test('a question rides in the page\'s fragment and comes back whole in every script', () => {
  for (const question of ['What is SKU-12?', 'Où est ma commande ?', 'מה המחיר?', 'ما هو السعر؟', '这本书有货吗？',
    'Is 👨‍👩‍👧 on sale? 🎉', 'a&b=c#d%20e']) {
    const page = pageWithDraft(PAGE, `  ${question}\n`);
    assert.ok(page?.startsWith(`${PAGE}#aiconnect-draft=`), question);
    assert.equal(draftOfPage(page!), question);
  }
});

test('the hand over leaves behind an empty question, one past the cap and one for a page that has a fragment', () => {
  assert.equal(pageWithDraft(`${PAGE}#reviews`, 'Hi'), null);
  assert.equal(pageWithDraft(`${PAGE}#`, 'Hi'), null);
  assert.equal(pageWithDraft(PAGE, '   '), null);
  assert.equal(pageWithDraft('file:///books.html', 'Hi'), null);
  assert.equal(pageWithDraft('not an address', 'Hi'), null);
  // An emoji takes 12 encoded bytes, so the cap falls inside the last one: the question stays behind whole.
  const emoji = '🎉'.repeat(Math.floor(DRAFT_MAX_BYTES / 12));
  assert.ok(pageWithDraft(PAGE, emoji));
  assert.equal(pageWithDraft(PAGE, `${emoji}🎉`), null);
  assert.equal(pageWithDraft(PAGE, '书'.repeat(456)), null);
  assert.ok(pageWithDraft(PAGE, '书'.repeat(455)));
});

test('a link that is not a well formed hand over gives no draft and throws nothing', () => {
  const hostile = [
    `${PAGE}#aiconnect-draft=%E0%A4%A`,
    `${PAGE}#aiconnect-draft=%`,
    `${PAGE}#aiconnect-draft=`,
    `${PAGE}#aiconnect-draft=%20%20`,
    `${PAGE}#top&aiconnect-draft=Hi`,
    `${PAGE}#aiconnect-question=Hi`,
    `${PAGE}?aiconnect-draft=Hi`,
    `${PAGE}#aiconnect-draft=${'a'.repeat(DRAFT_MAX_BYTES + 1)}`,
    'not an address#aiconnect-draft=Hi',
  ];
  for (const link of hostile) {
    assert.equal(draftOfPage(link), null, link);
  }
});

test('another iPhone browser\'s Safari link carries the question, and its app link keeps it out of the query', () => {
  const route = routeWithDraft(walletRouteOf(signals(CHROME_IOS), PAGE), PAGE, 'What is SKU-12?');
  assert.deepEqual(route, {
    kind: 'iphoneBrowser',
    safariUrl: `x-safari-${PAGE}#aiconnect-draft=What%20is%20SKU-12%3F`,
    appUrl: `https://tensorpass.app/open?url=${encodeURIComponent(PAGE)}`,
  });
});

test('every other route, and a question the hand over leaves behind, keep the route as it was', () => {
  for (const userAgent of [CHROME_IOS_16, SAFARI_IOS, MAC_CHROME]) {
    const route = walletRouteOf(signals(userAgent), PAGE);
    assert.deepEqual(routeWithDraft(route, PAGE, 'Hi'), route, userAgent);
  }
  const chrome = walletRouteOf(signals(CHROME_IOS), `${PAGE}#reviews`);
  assert.deepEqual(routeWithDraft(chrome, `${PAGE}#reviews`, 'Hi'), chrome);
});

test('taking the draft removes it from the address, and an address without one stays as it is', () => {
  const calls: string[] = [];
  const history = { state: { page: 1 }, replaceState: (_state: unknown, _title: string, url?: string | URL | null) => {
    calls.push(String(url));
  } };
  assert.equal(takeDraft({ location: { href: `${PAGE}#aiconnect-draft=Hi%20there` }, history }), 'Hi there');
  assert.deepEqual(calls, [PAGE]);
  assert.equal(takeDraft({ location: { href: `${PAGE}#reviews` }, history }), null);
  assert.deepEqual(calls, [PAGE]);
});

test('a reload brings the waiting question back once, and leaves behind an empty one or one past the cap', () => {
  const kept = new Map<string, string>();
  const storage = {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  } as unknown as Storage;
  keepReloadDraft('  Une villa à Nice ? ', storage);
  assert.equal(takeReloadDraft(storage), 'Une villa à Nice ?');
  assert.equal(takeReloadDraft(storage), null);
  keepReloadDraft('   ', storage);
  keepReloadDraft('a'.repeat(DRAFT_MAX_BYTES + 1), storage);
  assert.equal(takeReloadDraft(storage), null);
  assert.equal(takeReloadDraft(null), null);
});
