// The inline chat's attachments, from the visitor's drop, paste or file picker to the message the played
// gateway receives, including what is left of a question after the chat refuses a file.

import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { DEFAULT_MAX_ATTACHMENT_BYTES } from '@tensorpass/aiconnect/attachments';
import { playGateway, signedIn, SITE_KEY } from './playedGateway.ts';
import type { PlayedRequest } from './playedGateway.ts';

const field = (page: Page) => page.getByRole('textbox', { name: 'Ask a question' });

async function openChat(page: Page) {
  const requests: PlayedRequest[] = [];
  const answer = 'Try Piranesi.';
  await playGateway(page.context(), {
    active: true,
    script(request) {
      requests.push(request);
      return answer;
    },
  });
  await signedIn(page);
  await page.goto(`/?module=inline&attachments=1&siteKey=${SITE_KEY}`);

  return async (question: string) => {
    await field(page).fill(question);
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.locator('.aic-answer')).toHaveText(answer);
    await expect(page.getByRole('log')).toHaveAttribute('aria-busy', 'false');
    expect(requests).toHaveLength(1);
    const users = requests[0].messages.filter((message) => message.role === 'user');
    expect(users).toHaveLength(1);
    return users[0].content;
  };
}

async function choose(page: Page, name: string, mimeType: string, buffer: Buffer) {
  const picker = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Attach files' }).click();
  await (await picker).setFiles({ name, mimeType, buffer });
}

const cover = (page: Page) => page.evaluate(() => {
  const canvas = document.createElement('canvas');
  canvas.width = 12;
  canvas.height = 18;
  canvas.getContext('2d')!.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
});

// The chat redraws the PNG, so check the decoded cover rather than the original bytes.
async function expectCover(page: Page, content: unknown, question: string) {
  expect(content).toEqual([
    { type: 'text', text: question },
    { type: 'image_url', image_url: { url: expect.stringMatching(/^data:image\/webp;base64,/) } },
  ]);
  const [, image] = content as [unknown, { image_url: { url: string } }];
  const size = await page.evaluate(async (url) => {
    const bitmap = await createImageBitmap(await (await fetch(url)).blob());
    return { width: bitmap.width, height: bitmap.height };
  }, image.image_url.url);
  expect(size).toEqual({ width: 12, height: 18 });
}

test('a dropped cover reaches the gateway as an image', async ({ page }) => {
  const send = await openChat(page);
  const buffer = Buffer.from((await cover(page)).split(',')[1], 'base64');
  await page.locator('.aic-drop-area').drop({ files: { name: 'cover.png', mimeType: 'image/png', buffer } });
  const question = 'Which book has this cover?';
  await expectCover(page, await send(question), question);
});

test('a cover pasted into the question reaches the gateway as an image', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const send = await openChat(page);
  await page.evaluate(async (url) => {
    const png = await (await fetch(url)).blob();
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
  }, await cover(page));
  await field(page).press('ControlOrMeta+v');
  await expect(page.getByRole('list', { name: 'Attach files' })).toBeVisible();
  const question = 'Describe the pasted cover.';
  await expectCover(page, await send(question), question);
});

test('cells copied in a spreadsheet reach the gateway as their text alone', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const send = await openChat(page);
  const cells = 'Product\tPrice\nOak shelf\t49.90';
  // LibreOffice Calc copies cells in these three formats, among others.
  await page.evaluate(async ([text, url]) => {
    const html = '<table><tr><td>Product</td><td>Price</td></tr><tr><td>Oak shelf</td><td>49.90</td></tr></table>';
    await navigator.clipboard.write([new ClipboardItem({
      'text/plain': text, 'text/html': html, 'image/png': await (await fetch(url)).blob(),
    })]);
  }, [cells, await cover(page)]);
  await field(page).press('ControlOrMeta+v');
  await expect(field(page)).toHaveValue(cells);
  expect(await send(cells)).toBe(cells);
});

const PDF_TEXT = 'The reading club meets on Wednesday.';

// One ASCII page with enough text for pdf.js to read it as text rather than a scan. Each cross-reference
// points to the byte where its object starts, so the reader need not repair the file.
function clubPdf() {
  const stream = `BT /F1 12 Tf 40 700 Td (${PDF_TEXT}) Tj ET\n`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}endstream`,
  ];
  let body = '%PDF-1.4\n';
  const entries = ['0000000000 65535 f '];
  for (const [index, object] of objects.entries()) {
    entries.push(`${String(body.length).padStart(10, '0')} 00000 n `);
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const table = `xref\n0 ${entries.length}\n${entries.join('\n')}\n`;
  const trailer = `trailer\n<< /Size ${entries.length} /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`;
  return Buffer.from(body + table + trailer);
}

test('the attach button sends the text extracted from a PDF', async ({ page }) => {
  const send = await openChat(page);
  await choose(page, 'club.pdf', 'application/pdf', clubPdf());
  const question = 'When does the club meet?';
  expect(await send(question)).toEqual([
    { type: 'text', text: question },
    { type: 'text', text: expect.stringContaining(`[Page 1]\n${PDF_TEXT}`) },
  ]);
});

test('the attach button sends the contents of a text file', async ({ page }) => {
  const send = await openChat(page);
  const text = 'Shelf seven holds the new mysteries.';
  await choose(page, 'shelves.txt', 'text/plain', Buffer.from(text));
  const question = 'Where are the mysteries?';
  expect(await send(question)).toEqual([
    { type: 'text', text: question },
    { type: 'text', text: expect.stringContaining(text) },
  ]);
});

test('the chat refuses an unsupported type and sends only the question', async ({ page }) => {
  const send = await openChat(page);
  // A valid empty ZIP archive isolates the type refusal from any file corruption.
  await choose(page, 'archive.zip', 'application/zip', Buffer.from([0x50, 0x4b, 5, 6, ...Array(18).fill(0)]));
  const note = page.getByRole('alert');
  await expect(note).toBeVisible();
  await expect(note).toHaveText('This type of file cannot be attached. Choose another file.');
  const question = 'Which books are on sale?';
  expect(await send(question)).toBe(question);
});

test('the chat refuses a file one byte over maxBytes and sends only the question', async ({ page }) => {
  const send = await openChat(page);
  await choose(page, 'catalog.txt', 'text/plain', Buffer.alloc(DEFAULT_MAX_ATTACHMENT_BYTES + 1, 'x'));
  const note = page.getByRole('alert');
  await expect(note).toBeVisible();
  await expect(note).toHaveText('Too large to attach. The files of one question stay under 5 MB.');
  const question = 'When does the shop open?';
  expect(await send(question)).toBe(question);
});
