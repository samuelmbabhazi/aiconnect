// The blocks of a streaming answer, read again only from where its text can still change. Each piece of the
// stream adds text at the end, and the reader only ever changes its last block: a line joins the paragraph, list,
// table, quotation or code block above it, or turns the paragraph above it into a heading or a table. A block
// that starts two lines or more above the last line has every line it holds, and the line after them, whole, so
// no piece can change the blocks before it. Each reading keeps those blocks and reads the text again from that
// block's start, so a piece costs the length of the answer's end instead of the whole answer, which made an
// answer of 40 KB in pieces of 4 characters cost seconds. A text that does not continue the one read before, such
// as a new answer in the same module, is read whole.

import { keepAllowedLinks, readLines } from './answerMarkdown.ts';
import type { AnswerBlock } from './answerMarkdown.ts';
import { namePages } from './pageNames.ts';
import type { PageNames } from './pageNames.ts';

/** A reading of an answer, and where the next reading of a longer text resumes. */
export interface AnswerReading {
  text: string;
  blocks: AnswerBlock[];
  // The blocks no later piece changes: `blocks` up to `settled`, made by the text up to `offset`.
  settled: number;
  offset: number;
  // Whether a blank line, or the start of the answer, comes right before `offset`.
  afterBlank: boolean;
}

const START: AnswerReading = { text: '', blocks: [], settled: 0, offset: 0, afterBlank: true };

interface Lines {
  lines: string[];
  // Where each line starts in the text.
  offsets: number[];
}

// The lines of the text from `offset`, cut as `split(/\r?\n/)` cuts them.
function linesFrom(text: string, offset: number): Lines {
  const lines: string[] = [];
  const offsets: number[] = [];
  let start = offset;
  for (;;) {
    const end = text.indexOf('\n', start);
    if (end < 0) {
      lines.push(text.slice(start));
      offsets.push(start);
      return { lines, offsets };
    }
    lines.push(text.slice(start, end > start && text[end - 1] === '\r' ? end - 1 : end));
    offsets.push(start);
    start = end + 1;
  }
}

// Whether `text` starts with `before`. V8 compares two strings with `===` at memory speed, where `startsWith`
// reads one character at a time: 1.2 s over the 10,240 pieces of a 40 KB answer against 13 ms.
function continues(text: string, before: string): boolean {
  return text.length >= before.length && text.slice(0, before.length) === before;
}

/**
 * The blocks of `text`, the same as `answerBlocks(text, streaming)`. When `text` continues the text of
 * `previous`, the blocks `previous` settled are kept, as the same objects, and only the rest is read.
 */
export function readAnswer(text: string, streaming: boolean, previous?: AnswerReading): AnswerReading {
  const from = previous && continues(text, previous.text) ? previous : START;
  const { lines, offsets } = linesFrom(text, from.offset);
  const above = from.blocks.slice(0, from.settled);
  const { blocks, starts } = readLines({ lines, streaming, depth: 0 }, above, from.afterBlank);
  const lastWhole = lines.length - 3;
  const next = starts.findLastIndex((start) => start.line <= lastWhole);
  if (next < 0) {
    return { ...from, text, blocks };
  }
  const { line, afterBlank } = starts[next];
  return { text, blocks, settled: from.settled + next, offset: offsets[line], afterBlank };
}

export type AnswerReader = (
  text: string, streaming: boolean, allowed: (href: string) => boolean, names?: PageNames,
) => AnswerBlock[];

interface Checked {
  shown: AnswerBlock;
  // Whether `allowed` refused a link of the block.
  refused: boolean;
}

// The block with the site's pages by their names and the links `allowed` refuses turned into their words, and
// whether it refused one.
function check(block: AnswerBlock, allowed: (href: string) => boolean, names?: PageNames): Checked {
  let refused = false;
  const [shown] = keepAllowedLinks([names ? namePages(block, names) : block], (href) => {
    const verdict = allowed(href);
    refused ||= !verdict;
    return verdict;
  });
  return { shown, refused };
}

/**
 * A reader for one module's answer: each call reads the answer from where the call before left it, and gives
 * the blocks with the links `allowed` refuses turned into their words. A block that did not change is the same
 * object as in the call before, so the module draws it again only when it changed.
 *
 * A block whose links `allowed` all allowed keeps that verdict while `allowed` is the same function. The
 * conversation's guard gives each conversation its own function, and what it allows only grows as the visitor
 * writes and tools answer, so a link it allowed stays allowed. A block with a link it refused is checked again at
 * every call, since a tool's answer may allow that link later. Every block is checked again once `names` changes, as
 * when a tool named another page.
 */
export function createAnswerReader(): AnswerReader {
  let reading: AnswerReading | undefined;
  let checkedWith: ((href: string) => boolean) | undefined;
  let namedWith: PageNames | undefined;
  let checked = new WeakMap<AnswerBlock, Checked>();
  return (text, streaming, allowed, names) => {
    reading = readAnswer(text, streaming, reading);
    if (allowed !== checkedWith || names !== namedWith) {
      checkedWith = allowed;
      namedWith = names;
      checked = new WeakMap();
    }
    return reading.blocks.map((block) => {
      const known = checked.get(block);
      if (known && !known.refused) {
        return known.shown;
      }
      const fresh = check(block, allowed, names);
      checked.set(block, fresh);
      return fresh.shown;
    });
  };
}
