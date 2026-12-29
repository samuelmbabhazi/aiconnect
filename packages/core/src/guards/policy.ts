// GuardPolicy holds what a site tunes in the guards of its chat. Every field is optional. The guards run with their
// own defaults on every conversation, and a site adds its own names, hosts and limits here.

export interface GuardPolicy {
  // maxInputLength is the longest question a visitor may send, in characters.
  maxInputLength?: number;
  // maxAttachmentText is the longest text the files of one question may hold together, in characters.
  maxAttachmentText?: number;
  // scope says what the chat answers about, such as "the restaurants of this site". The model redirects any other
  // question.
  scope?: string;
  // allowedLinkHosts lists the hosts an answer may link to, with their subdomains, besides the page's own origin and
  // the addresses the site's tools returned. The guard reads each host as the browser reads a link's host, so a
  // capital, a letter of another script, punycode or a final dot changes nothing. An entry that is empty or holds
  // more than a host, such as a scheme, a port or a path, allows nothing.
  allowedLinkHosts?: string[];
  // allowedEmails lists the email addresses an answer may give, besides the ones the visitor typed and the site's
  // tools returned.
  allowedEmails?: string[];
  // denyPatterns lists the internal names an answer stops on, such as tool and table names, vendors, servers and
  // identifier shapes. The guard reads a string as a regular expression, without regard to case. The guard reads the
  // answer in the visitor's browser as it streams, so the browser already showed the pieces before a match.
  // `checkToolResult` holds back on the site's server a name that must stay there.
  denyPatterns?: (string | RegExp)[];
  // withholdPatterns lists content the site does not hand out, such as a template with placeholders to fill in. The
  // guard reads them as it reads `denyPatterns`.
  withholdPatterns?: (string | RegExp)[];
  // questionPatterns lists injection patterns of the site's own, which the question guard reads after its built in
  // ones, such as patterns for a language the guard does not read. The guard reads a string as a regular expression,
  // without regard to case and with the Unicode flag, so `\p{L}` names a letter of any script. The guard reads the
  // question and the patterns with the Arabic, Persian and Urdu forms of kaf, yeh and heh as one letter, so a pattern
  // typed on one keyboard matches a question typed on another. A character class keeps its ranges as written and
  // holds every form of a letter it names, and a negated one refuses every form.
  questionPatterns?: (string | RegExp)[];
  // visibleTools lists the tools whose activity the interface shows. Every tool shows when the site leaves it out.
  visibleTools?: string[];
  // The modules show safeAnswer in place of a question or an answer a guard stopped. When the site leaves it out, the
  // modules show their own words in the page's language.
  safeAnswer?: string;
}

export const DEFAULT_MAX_INPUT_LENGTH = 2000;

export const DEFAULT_MAX_ATTACHMENT_TEXT = 200_000;

// ForeignAddresses says what an answer does on a link or an email address from outside the conversation, on an image
// and on HTML that loads or runs something. `stop` stops the answer, for a site that draws answers with a renderer of
// its own. `text` lets the answer go on, for an interface that draws a link only where `linkAllowed` says so, and draws
// no image and no HTML of an answer, as the modules do: the visitor then reads the words, and nothing loads or opens.
export type ForeignAddresses = 'stop' | 'text';

// QuestionStop names why a guard stopped a question.
export type QuestionStop = 'empty' | 'too-long' | 'injection';

// AnswerStop names why a guard stopped an answer. The answer held an envelope tag or the salt of the conversation, an
// image, a link or an email address from outside the conversation, an internal name, or withheld content.
export type AnswerStop = 'envelope-tag' | 'salt' | 'image' | 'link' | 'email' | 'denied' | 'withheld';

export type QuestionVerdict = { ok: true } | { ok: false; reason: QuestionStop; pattern?: string };

export type AnswerVerdict = { ok: true } | { ok: false; reason: AnswerStop; detail?: string };

// compilePatterns reads the patterns of a policy as regular expressions, and reads each string with `flags`. A string
// that is not a valid regular expression throws an error that names it, since a pattern the guard cannot read would
// let its names through.
export function compilePatterns(patterns: (string | RegExp)[] = [], flags = 'i'): RegExp[] {
  return patterns.map((pattern) => {
    // A global or sticky expression keeps its position between tests, so compilePatterns drops those flags.
    if (pattern instanceof RegExp) {
      return new RegExp(pattern.source, pattern.flags.replace(/[gy]/g, ''));
    }
    try {
      return new RegExp(pattern, flags);
    } catch {
      throw new Error(`The guard pattern ${pattern} is not a valid regular expression.`);
    }
  });
}
