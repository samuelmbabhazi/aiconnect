// The parts of a page React streams in a hidden element and a script moves to their place are read where a visitor
// sees them.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { htmlToText, pageTitle } from './collectPages.mjs';

const streamed = (script) => `<html><head><title>Shop</title></head><body>
<!--$?--><template id="B:0"></template><p>Loading</p><!--/$--><footer>Footer</footer>
<div hidden id="S:0"><main><h1>Delivery</h1><p>We deliver in two days.</p><template id="P:1"></template></main></div>
<div hidden id="S:1"><p>Returns are free.</p></div>
<div hidden id="S:2"><p>Never shown.</p></div>
<script>${script}</script></body></html>`;

const MOVES = '$RS("S:1","P:1");$RC("B:0","S:0")';

test('a page React streams keeps its text and its title, where the index held nothing', () => {
  const html = streamed(MOVES);
  assert.equal(htmlToText(html), '# Delivery\n\nWe deliver in two days.\n\nReturns are free.');
  assert.equal(pageTitle(html), 'Delivery');
});

test('a hidden element no script moves stays out of the text', () => {
  assert.doesNotMatch(htmlToText(streamed(MOVES)), /Never shown/);
  assert.doesNotMatch(htmlToText(streamed('')), /deliver/);
});
