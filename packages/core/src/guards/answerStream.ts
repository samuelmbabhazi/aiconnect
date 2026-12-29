// The guard of one answer read as it streams, a piece at a time. Each check reads the answer again only from
// where each search may still read it differently (openPattern.ts), so a piece costs time in proportion to the
// piece and to the construct still being written at the answer's end, and an answer costs time in proportion to
// its length, where reading the whole answer at each piece cost time growing with its square. The verdict at each
// piece is the one a check of the whole answer gives: each link, image and address is judged at the first check
// where it is complete.

import type { AnswerContext } from './answerGuard.ts';
import { emailAllowed, linkAllowed } from './answerLinks.ts';
import { NO_EMAIL_READ, readEmails } from './emailAddresses.ts';
import type { EmailReading } from './emailAddresses.ts';
import { NO_HTML_READ, readHtml } from './htmlAddresses.ts';
import type { HtmlReading } from './htmlAddresses.ts';
import { NO_MARKDOWN_READ, readMarkdown } from './markdownAddresses.ts';
import type { MarkdownReading } from './markdownAddresses.ts';
import { openSearch, testFrom } from './openPattern.ts';
import { compilePatterns } from './policy.ts';
import type { AnswerVerdict, GuardPolicy } from './policy.ts';

// An answer read while it streams, one piece after the other.
export interface AnswerStream {
  // Adds the next piece of the answer and checks the answer read so far, which is still being written.
  add(piece: string): AnswerVerdict;
}

const ENVELOPE_TAG = /<\/?\s*(?:instructions?|tool-result|attachment|steering)-/i;
const ENVELOPE_SEARCH = openSearch(ENVELOPE_TAG);

const compiled = new WeakMap<GuardPolicy, { deny: RegExp[]; withhold: RegExp[] }>();

// The policy's internal names and withheld content, compiled once for each policy.
export function patternsOf(policy: GuardPolicy) {
  let patterns = compiled.get(policy);
  if (!patterns) {
    patterns = { deny: compilePatterns(policy.denyPatterns), withhold: compilePatterns(policy.withholdPatterns) };
    compiled.set(policy, patterns);
  }
  return patterns;
}

// The items found, without the ones running to the end of a streaming answer, which are still being written.
function finished<T extends { end: number }>(found: T[], text: string, partial: boolean): T[] {
  return found.filter((item) => !partial || item.end < text.length);
}

// Where each reading of the answer resumes at the next check.
interface Resumes {
  envelope: number;
  salt: number;
  markdown: MarkdownReading;
  html: HtmlReading;
  emails: EmailReading;
  deny: number[];
  withhold: number[];
}

// The reading of one answer, kept between the checks of its pieces. A conversation's tools and its visitor only
// add to what the answer may give while it streams, so a link or an email address allowed once stays allowed and
// is judged once.
export class AnswerReading {
  private text = '';
  private readonly resumes: Resumes = {
    envelope: 0, salt: 0, markdown: NO_MARKDOWN_READ, html: NO_HTML_READ, emails: NO_EMAIL_READ, deny: [], withhold: [],
  };
  private readonly allowedLinks = new Set<string>();
  private readonly allowedEmails = new Set<string>();
  private stop: AnswerVerdict | null = null;
  private readonly contextOf: () => AnswerContext;

  constructor(contextOf: () => AnswerContext) {
    this.contextOf = contextOf;
  }

  // The verdict on the answer with `piece` added, `partial` while it still streams. Once an answer stops, it
  // stays stopped.
  add(piece: string, partial: boolean): AnswerVerdict {
    if (this.stop) {
      return this.stop;
    }
    this.text += piece;
    const context = this.contextOf();
    const verdict = this.tagStop(context.salt) ?? this.foreignStop(context, partial)
      ?? this.patternStop(context.policy ?? {});
    this.stop = verdict;
    return verdict ?? { ok: true };
  }

  // An envelope tag or the salt, which mean the model repeats its instructions.
  private tagStop(salt?: string): AnswerVerdict | null {
    const tag = testFrom(ENVELOPE_SEARCH, this.text, this.resumes.envelope);
    this.resumes.envelope = tag.resume;
    if (tag.matched) {
      return { ok: false, reason: 'envelope-tag' };
    }
    if (salt && this.text.includes(salt, this.resumes.salt)) {
      return { ok: false, reason: 'salt' };
    }
    this.resumes.salt = Math.max(0, this.text.length - (salt?.length ?? 0) + 1);
    return null;
  }

  // An image, a link or an email address from outside the conversation, unless the interface keeps them as text.
  private foreignStop(context: AnswerContext, partial: boolean): AnswerVerdict | null {
    return context.foreignAddresses === 'text' ? null
      : this.addressStop(context, partial) ?? this.emailStop(context, partial);
  }

  // An image, or a link outside the conversation, read in the answer's Markdown and HTML.
  private addressStop(context: AnswerContext, partial: boolean): AnswerVerdict | null {
    const markdown = readMarkdown(this.text, this.resumes.markdown);
    const html = readHtml(this.text, this.resumes.html);
    this.resumes.markdown = markdown.read;
    this.resumes.html = html.resume;
    const findings = finished([...markdown.findings, ...html.findings], this.text, partial);
    if (findings.some((finding) => finding.kind === 'image')) {
      return { ok: false, reason: 'image' };
    }
    const link = findings.find((finding) => finding.kind === 'unreadable'
      || (finding.kind === 'address' && !allows(this.allowedLinks, finding.value, linkAllowed, context)));
    return link ? { ok: false, reason: 'link', detail: link.value } : null;
  }

  private emailStop(context: AnswerContext, partial: boolean): AnswerVerdict | null {
    const read = readEmails(this.text, this.resumes.emails);
    this.resumes.emails = read.read;
    const email = finished(read.found, this.text, partial)
      .find((found) => !allows(this.allowedEmails, found.value, emailAllowed, context));
    return email ? { ok: false, reason: 'email', detail: email.value } : null;
  }

  // The site's internal names and withheld content.
  private patternStop(policy: GuardPolicy): AnswerVerdict | null {
    const { deny, withhold } = patternsOf(policy);
    const denied = this.firstMatch(deny, this.resumes.deny);
    if (denied) {
      return { ok: false, reason: 'denied', detail: denied.source };
    }
    return this.firstMatch(withhold, this.resumes.withhold) ? { ok: false, reason: 'withheld' } : null;
  }

  private firstMatch(patterns: RegExp[], resumes: number[]): RegExp | undefined {
    return patterns.find((re, index) => {
      const test = testFrom(openSearch(re), this.text, resumes[index] ?? 0);
      resumes[index] = test.resume;
      return test.matched;
    });
  }
}

// Whether `judge` allows `value`, judged once for a value it allows.
function allows(allowed: Set<string>, value: string, judge: (value: string, context: AnswerContext) => boolean,
  context: AnswerContext): boolean {
  if (allowed.has(value) || judge(value, context)) {
    allowed.add(value);
    return true;
  }
  return false;
}

// The guard of one streamed answer, which reads each piece once: `contextOf` gives the conversation's context at
// each check.
export function createAnswerStream(contextOf: () => AnswerContext): AnswerStream {
  const reading = new AnswerReading(contextOf);
  return { add: (piece) => reading.add(piece, true) };
}

