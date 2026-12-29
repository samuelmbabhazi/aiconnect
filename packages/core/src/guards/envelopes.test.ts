// The rule of the system prompt that says where an answer may link. It names the hosts of allowedLinkHosts as the
// answer guard reads them, so the model is told the hosts whose links the guard lets through and no other.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { linkAllowed } from './answerGuard.ts';
import { systemPrompt } from './envelopes.ts';

const SALT = 'a7b3f9e2c1d4';
const NAMING = ' Write each link as [title of the page](address), and never show an address or a path on its own.';

// The prompt's rule about links, for a site that lists `hosts`.
function linkRuleOf(hosts: string[]): string {
  const prompt = systemPrompt({ salt: SALT, instructions: 'Answer about the shop.',
    policy: { allowedLinkHosts: hosts } });
  return prompt.split('\n').find((line) => line.startsWith('- Link only to')) ?? '';
}

test('the prompt names each allowed host as the guard reads it and leaves out an entry that allows nothing', () => {
  assert.equal(linkRuleOf(['', 'Docs.Example.', 'a.example:8080', 'b.example']), '- Link only to pages of this site,'
    + ' to pages of docs.example, b.example, or to addresses the site\'s tools returned, copied exactly.' + NAMING);
});

test('the prompt names a host once however often and however the site wrote it', () => {
  assert.equal(linkRuleOf(['docs.example', 'DOCS.example', 'docs.example.', 'bücher.example']), '- Link only to pages'
    + ' of this site, to pages of docs.example, xn--bcher-kva.example, or to addresses the site\'s tools returned,'
    + ' copied exactly.' + NAMING);
});

test('a list whose every entry allows nothing names no other host', () => {
  assert.equal(linkRuleOf(['', 'a.example:8080', 'https://b.example', 'c.example/docs', 'user@d.example']),
    '- Link only to pages of this site, or to addresses the site\'s tools returned, copied exactly.' + NAMING);
});

test('the guard lets through a link to every host the prompt names', () => {
  const hosts = ['', 'Docs.Example.', 'a.example:8080', 'b.example', 'bücher.example'];
  const named = linkRuleOf(hosts).replace(/.*to pages of (.*), or to addresses.*/, '$1').split(', ');
  const context = { salt: SALT, origin: 'https://shop.test', policy: { allowedLinkHosts: hosts } };
  assert.deepEqual(named, ['docs.example', 'b.example', 'xn--bcher-kva.example']);
  for (const host of named) {
    assert.equal(linkAllowed(`https://${host}/guide`, context), true, host);
  }
  assert.equal(linkAllowed('https://a.example:8080/guide', context), false);
});
