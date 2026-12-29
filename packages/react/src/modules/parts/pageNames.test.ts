// The names of the site's pages in an answer that writes a page's path alone: the path becomes a link with the page's
// title when a tool or the site's instructions gave it, or with general words. What is no page's path stays text.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { answerBlocks } from './answerMarkdown.ts';
import type { AnswerBlock } from './answerMarkdown.ts';
import type { InlineRun } from './answerInline.ts';
import { namePages, pageTitles, withoutPartialPath } from './pageNames.ts';

Object.assign(globalThis, { location: { origin: 'https://shop.test' } });

const SYSTEM = 'Selling a home: [Sell with us](/sell). Rentals are on /rentals.';
const RESULTS = [
  JSON.stringify({
    projects: [{ title: 'New projects', url: '/projects/new' }, { name: 'Villa Azur', href: '/p/42' }],
  }),
  'See [Our team](https://shop.test/team) for the agents.',
];
const names = { titles: pageTitles(SYSTEM, RESULTS), openPage: 'this page' };

function written(runs: InlineRun[]): string {
  return runs.map((run) => {
    if (run.kind === 'link') {
      return `[${written(run.runs)}](${run.href})`;
    }
    return run.kind === 'text' || run.kind === 'code' ? run.text : 'runs' in run ? written(run.runs) : '';
  }).join('');
}

function shown(text: string): string {
  const [block] = answerBlocks(text, false).map((item: AnswerBlock) => namePages(item, names));
  return block.kind === 'paragraph' ? written(block.runs) : JSON.stringify(block);
}

test('a path the site gave reads as its page\'s title, linked', () => {
  assert.equal(shown('Look at /projects/new.'), 'Look at [New projects](/projects/new).');
  assert.equal(shown('Look at `/projects/new` today'), 'Look at [New projects](/projects/new) today');
  assert.equal(shown('Look at **/p/42**, by the sea'), 'Look at [Villa Azur](/p/42), by the sea');
  assert.equal(shown('Open [/projects/new](/projects/new)'), 'Open [New projects](/projects/new)');
  assert.equal(shown('Start on /sell/ now'), 'Start on [Sell with us](/sell) now');
});

test('a page known by its path alone, or already named in the sentence, gets general words', () => {
  assert.equal(shown('Rentals: /rentals'), 'Rentals: [this page](/rentals)');
  assert.equal(shown('Our New projects are here: /projects/new'),
    'Our New projects are here: [this page](/projects/new)');
});

test('a page the site never named becomes a link too, in a sentence, in code and as its own address', () => {
  assert.equal(shown('To add a home, open /homes/new.'), 'To add a home, open [this page](/homes/new).');
  assert.equal(shown('Open `/homes/new` first'), 'Open [this page](/homes/new) first');
  assert.equal(shown('Open [/homes/new](/homes/new)'), 'Open [this page](/homes/new)');
  assert.equal(shown('The price is 20 €. Pay on /pay'), 'The price is 20 €. Pay on [this page](/pay)');
});

test('a whole address of the site reads as its page, and one of another site stays as it is', () => {
  assert.equal(shown('Meet https://shop.test/team today'), 'Meet [Our team](https://shop.test/team) today');
  assert.equal(shown('Open https://shop.test/homes/new'), 'Open [this page](https://shop.test/homes/new)');
  assert.equal(shown('Read https://other.test/homes'), 'Read [other.test/homes](https://other.test/homes)');
  assert.equal(shown('Read //other.test/homes'), 'Read //other.test/homes');
});

test('a price by month, a date, a file, an address of an API and a link with words stay as written', () => {
  const kept = [
    '1 200 €/month', '1 200 € /month', '$20 /mo', 'On 24/12/2026', 'and/or', 'km/h', 'Edit /etc/hosts',
    'See /src/app.ts', 'Call POST /homes/new', 'Call /api/homes', 'Call /v1/books',
  ];
  for (const text of kept) {
    assert.equal(shown(text), text);
  }
  assert.equal(shown('Read [our new homes](/projects/new)'), 'Read [our new homes](/projects/new)');
  assert.equal(shown('Write on [contact](/contact)'), 'Write on [contact](/contact)');
  assert.deepEqual([...pageTitles('Send POST /orders/new or GET /v1/books. The guide is on /guide.', []).keys()],
    ['/guide']);
});

test('a list, a table and a quotation name their pages too', () => {
  const [list] = answerBlocks('- /projects/new', false).map((block) => namePages(block, names));
  assert.equal(list.kind === 'list' && written(list.items[0].runs), '[New projects](/projects/new)');
  const [quote] = answerBlocks('> /p/42', false).map((block) => namePages(block, names));
  assert.match(JSON.stringify(quote), /Villa Azur/);
});

test('while an answer streams, a path waits until it is whole', () => {
  assert.equal(withoutPartialPath('Look at /proj'), 'Look at ');
  assert.equal(withoutPartialPath('Look at /'), 'Look at ');
  assert.equal(withoutPartialPath('Look at /projects/new now'), 'Look at /projects/new now');
  assert.equal(withoutPartialPath('It costs 20 €/mon'), 'It costs 20 €/mon');
});
