import assert from 'node:assert/strict';
import { test } from 'node:test';
import { builtInMessages } from './pickerMessages.ts';
import { builtInWebMessages, webCopyOf, withAccount } from './webAccountMessages.ts';
import type { WebAccountMessages } from './webAccountMessages.ts';

test('every language of the connect window words the web accounts, with the account named where it belongs', () => {
  assert.deepEqual(Object.keys(builtInWebMessages), Object.keys(builtInMessages));
  for (const [locale, copy] of Object.entries(builtInWebMessages)) {
    const named = [copy.connect.continueWith, copy.signingInTitle,
      ...Object.values(copy.failures), copy.activeKey.text, copy.activeKey.link];
    for (const message of named) {
      assert.ok(message.includes('{account}'), `${locale}: ${message}`);
    }
    assert.deepEqual(Object.keys(copy.answers), ['tensorpass', 'openrouter']);
    assert.ok(copy.answers.openrouter.includes('OpenRouter') && copy.answers.tensorpass.includes('TensorPass'));
  }
  assert.equal(withAccount(builtInWebMessages.fr.connect.continueWith, 'OpenRouter'), 'Continuer avec OpenRouter');
});

test('the web accounts\' copy keeps dashes out of the words, as the connect window\'s copy does', () => {
  const words = JSON.stringify(builtInWebMessages);
  assert.doesNotMatch(words, /[–—]| - |--/);
});

test('words written before the free answers keep the site\'s words and take the built in free answers\'', () => {
  const before: Partial<WebAccountMessages> = { ...builtInWebMessages.fr, offerTitle: 'Ou un compte ici' };
  const plan: Partial<WebAccountMessages['plan']> = { ...builtInWebMessages.fr.plan, title: 'Un abonnement' };
  delete before.free;
  before.connect = { title: 'Votre IA' };
  delete plan.weekTitle;
  delete plan.weekText;
  const copy = webCopyOf('fr', { ...before, plan } as WebAccountMessages);
  assert.equal(copy.offerTitle, 'Ou un compte ici');
  assert.deepEqual(copy.free, builtInWebMessages.fr.free);
  assert.deepEqual(copy.connect, { ...builtInWebMessages.fr.connect, title: 'Votre IA' });
  assert.equal(copy.plan.title, 'Un abonnement');
  assert.equal(copy.plan.weekTitle, builtInWebMessages.fr.plan.weekTitle);
  assert.equal(copy.plan.weekText, builtInWebMessages.fr.plan.weekText);
});

test('a set the site words in part keeps its words and takes the built in words it leaves out', () => {
  const own = {
    ...builtInWebMessages.en, free: { intro: 'Ask away, the first answers are on us.' },
    failures: { declined: 'You closed the {account} window.' },
  } as unknown as WebAccountMessages;
  const copy = webCopyOf('he', own);
  assert.equal(copy.free.intro, 'Ask away, the first answers are on us.');
  assert.equal(copy.free.title, builtInWebMessages.he.free.title);
  assert.equal(copy.failures.declined, 'You closed the {account} window.');
  for (const [reason, line] of Object.entries(builtInWebMessages.he.failures)) {
    if (reason !== 'declined') {
      assert.equal(copy.failures[reason as keyof typeof copy.failures], line, reason);
    }
  }
});
