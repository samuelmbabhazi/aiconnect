// The scripts beside the Web Components script keep its version, so an update of a WordPress site loads them anew.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { besideScript } from './besideScript.ts';

test('a script beside a versioned script gets the same version', () => {
  assert.equal(
    besideScript('aiconnect-mcp.js', 'https://shop.example/wp-content/plugins/aiconnect/assets/aiconnect-elements.js?ver=3f2a9c01b7d4e865'),
    'https://shop.example/wp-content/plugins/aiconnect/assets/aiconnect-mcp.js?ver=3f2a9c01b7d4e865',
  );
});

test('a script beside an unversioned script has no query', () => {
  assert.equal(
    besideScript('aiconnect-pdf.js', 'https://cdn.jsdelivr.net/npm/@tensorpass/aiconnect-elements@0.1.30/dist/aiconnect-elements.js'),
    'https://cdn.jsdelivr.net/npm/@tensorpass/aiconnect-elements@0.1.30/dist/aiconnect-pdf.js',
  );
});

test('the fragment of the script address stays behind', () => {
  assert.equal(
    besideScript('aiconnect-pcm-worklet.js', 'https://site.example/js/aiconnect-elements.js?v=2#main'),
    'https://site.example/js/aiconnect-pcm-worklet.js?v=2',
  );
});
