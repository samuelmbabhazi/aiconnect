// The names of the site's pages, for an answer that writes a page's path alone, as smaller models do: `/projects/new`
// reads as the page's title, linked, as `[New projects](/projects/new)` would. The title is the one beside the address
// in a tool's result, or the words of a Markdown link to it in the site's instructions. A page with no known title, or
// whose title the sentence holds already, gets the words of `openPage` ("this page"), which read inside a sentence:
// "Open this page". What only looks like a page's path stays as written: a price's unit such as `20 €/month`, an
// address of an API such as `POST /v1/orders`, and a file such as `/etc/hosts` or `/src/app.ts`.

import type { InlineRun } from './answerInline.ts';
import type { AnswerBlock, ListItem } from './answerMarkdown.ts';
import { runsText } from './textDirection.ts';

export interface PageNames {
  // Each page the site gave by its path, with its title, or null when only its path is known.
  titles: ReadonlyMap<string, string | null>;
  openPage: string;
}

const TITLE_FIELDS = ['title', 'name', 'heading', 'label'] as const;
const LONGEST_TITLE = 80;
// A path as a text holds it: after the start, a space or a mark that opens, and never inside a word, an address or a
// date such as 24/12.
const PATH = /(?<![\p{L}\p{N}/.:_~-])\/[\p{L}\p{N}][\p{L}\p{N}\-._~%/]*/gu;
const PATH_ALONE = /^\/[\p{L}\p{N}][\p{L}\p{N}\-._~%/]*$/u;
const LINK = /\[([^\]\n]{1,200})\]\(\s*<?((?:https?:\/)?\/[^\s)>]+)/g;
// What marks a path as an address of an API: the method written before it, or how it starts.
const METHOD = /\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+$/;
const API = /^\/(?:api|v\d+)(?:\/|$)/i;
// A price or a number just before the slash, whose unit follows it: `1 200 €/month`, `90 km /h`.
const AMOUNT = /[\p{N}\p{Sc}%]\s*$/u;
// A file: under a folder at the root of a disk, or with the extension of a source or a data file.
const DISK_FOLDER = /^\/(?:bin|dev|etc|home|opt|private|proc|root|src|tmp|usr|users|var)(?:\/|$)/i;
const FILE_NAME = /\.(?!html?$|php$|pdf$|aspx?$)[a-z]\w{0,4}$/i;
const PARTIAL_PATH = /(?<![\p{L}\p{N}/.:_~-])\/[\p{L}\p{N}\-._~%/]*$/u;

// The path without the dots and slashes it ends on, which belong to the sentence.
function withoutEnd(path: string): string {
  let end = path.length;
  while (end > 0 && (path[end - 1] === '.' || path[end - 1] === '/')) {
    end -= 1;
  }
  return path.slice(0, end);
}

// Whether the path that follows `before` in a text is one of a page.
const isPage = (path: string, before = ''): boolean => (
  path !== '' && ![API, DISK_FOLDER, FILE_NAME].some((other) => other.test(path))
    && !METHOD.test(before.slice(-12)) && !AMOUNT.test(before.slice(-4))
);

// A path from the site's root, or a whole address, as opposed to words or an address read from the current page.
const ADDRESS = /^(?:https?:\/)?\/\S+$/i;

// The path of an address of the page's own site, as the names are kept, or null for any other address and for words.
export function sitePath(href: string): string | null {
  if (!ADDRESS.test(href)) {
    return null;
  }
  try {
    const site = globalThis.location?.origin ?? 'https://page.invalid';
    const { origin, pathname } = new URL(href, site);
    return origin === site ? withoutEnd(decodeURI(pathname)) || null : null;
  } catch {
    return null;
  }
}

function titleIn(fields: Record<string, unknown>): string | null {
  const title = TITLE_FIELDS.map((name) => fields[name]).find((value) => typeof value === 'string' && value.trim());
  const text = typeof title === 'string' ? title.trim() : '';
  return text && text.length <= LONGEST_TITLE && !text.startsWith('/') ? text : null;
}

type Titles = Map<string, string | null>;

function note(titles: Titles, path: string | null, title: string | null): void {
  if (path && (title || !titles.has(path))) {
    titles.set(path, titles.get(path) ?? title);
  }
}

function readText(titles: Titles, text: string): void {
  for (const [, words, href] of text.matchAll(LINK)) {
    note(titles, sitePath(href), titleIn({ title: words }));
  }
  for (const { 0: path, index } of text.matchAll(PATH)) {
    if (isPage(withoutEnd(path), text.slice(0, index))) {
      note(titles, sitePath(path), null);
    }
  }
}

// An object that gives an address and a title names the page. Its other fields, at any depth, are read too.
function readValue(titles: Titles, value: unknown): void {
  if (typeof value === 'string') {
    if (ADDRESS.test(value)) {
      note(titles, sitePath(value), null);
    } else {
      readText(titles, value);
    }
  } else if (Array.isArray(value)) {
    value.forEach((item) => readValue(titles, item));
  } else if (typeof value === 'object' && value !== null) {
    const fields = value as Record<string, unknown>;
    const address = Object.values(fields).find((field) => typeof field === 'string' && sitePath(field));
    note(titles, typeof address === 'string' ? sitePath(address) : null, titleIn(fields));
    Object.values(fields).forEach((field) => readValue(titles, field));
  }
}

/** The pages named by the site's instructions and by its tools' results, each result as the tool gave it. */
export function pageTitles(system: string, results: readonly string[]): ReadonlyMap<string, string | null> {
  const titles: Titles = new Map();
  for (const result of results) {
    let value: unknown = result;
    try {
      value = JSON.parse(result);
    } catch {
      // A result that is free text names its pages in its links and paths.
    }
    readValue(titles, value);
  }
  readText(titles, system);
  return titles;
}

// The words of a link to `path`: its title, unless the block says it already or no title is known.
function wordsFor(path: string, names: PageNames, said: string): string {
  const title = names.titles.get(path);
  return title && !said.includes(title.toLowerCase()) ? title : names.openPage;
}

function pageLink(path: string, names: PageNames, said: string): InlineRun {
  return { kind: 'link', runs: [{ kind: 'text', text: wordsFor(path, names, said) }], href: path };
}

function namedText(text: string, names: PageNames, said: string): InlineRun[] {
  const runs: InlineRun[] = [];
  let cursor = 0;
  for (const { 0: written, index } of text.matchAll(PATH)) {
    const path = withoutEnd(written);
    if (isPage(path, text.slice(0, index))) {
      if (index > cursor) {
        runs.push({ kind: 'text', text: text.slice(cursor, index) });
      }
      runs.push(pageLink(path, names, said));
      cursor = index + (written.endsWith('/') ? written.length : path.length);
    }
  }
  if (cursor === 0) {
    return [{ kind: 'text', text }];
  }
  return cursor < text.length ? [...runs, { kind: 'text', text: text.slice(cursor) }] : runs;
}

// A link whose words are its own address: a bare address, or `[/projects/new](/projects/new)`.
function namedLink(run: Extract<InlineRun, { kind: 'link' }>, names: PageNames, said: string): InlineRun {
  const path = sitePath(run.href);
  const words = runsText(run.runs).trim();
  if (!path || !isPage(path) || !(run.address || sitePath(words) === path)) {
    return run;
  }
  return { ...pageLink(path, names, said), href: run.href } as InlineRun;
}

// A code span that holds one path and nothing else.
function namedCode(run: Extract<InlineRun, { kind: 'code' }>, names: PageNames, said: string): InlineRun[] {
  const path = withoutEnd(run.text.trim());
  return PATH_ALONE.test(path) && isPage(path) ? [pageLink(path, names, said)] : [run];
}

function namedRuns(runs: InlineRun[], names: PageNames, said: string): InlineRun[] {
  return runs.flatMap((run): InlineRun[] => {
    switch (run.kind) {
      case 'text':
        return run.isolated ? [run] : namedText(run.text, names, said);
      case 'code':
        return namedCode(run, names, said);
      case 'link':
        return [namedLink(run, names, said)];
      default:
        return [{ ...run, runs: namedRuns(run.runs, names, said) }];
    }
  });
}

const inBlock = (runs: InlineRun[], names: PageNames) => namedRuns(runs, names, runsText(runs).toLowerCase());

/** The block with each page of the site shown by its name where the answer writes its path. */
export function namePages(block: AnswerBlock, names: PageNames): AnswerBlock {
  const row = (cells: InlineRun[][]) => cells.map((cell) => inBlock(cell, names));
  switch (block.kind) {
    case 'code':
    case 'rule':
      return block;
    case 'list':
      return { ...block, items: block.items.map(({ runs, blocks }): ListItem => ({
        runs: inBlock(runs, names), ...(blocks ? { blocks: blocks.map((inner) => namePages(inner, names)) } : {}),
      })) };
    case 'table':
      return { ...block, header: row(block.header), rows: block.rows.map(row) };
    case 'quote':
      return { ...block, blocks: block.blocks.map((inner) => namePages(inner, names)) };
    default:
      return { ...block, runs: inBlock(block.runs, names) };
  }
}

/** A streaming text without the page's path it ends on, while that path is still being written. */
export function withoutPartialPath(text: string): string {
  const written = PARTIAL_PATH.exec(text)?.[0];
  const before = written ? text.slice(0, -written.length) : text;
  return written && (written === '/' ? !AMOUNT.test(before.slice(-4)) : isPage(written, before)) ? before : text;
}
