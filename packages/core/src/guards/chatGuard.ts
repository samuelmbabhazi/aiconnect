// The guards of one conversation, created when it starts: its salt, what the visitor typed and what the
// site's tools returned so far, and the site's policy. The conversation loop asks it to check each
// question and each answer, and to put the instructions and the tool results in their envelopes on the
// way to the model, with each attached text file in its own. A tool result that holds images keeps them inside
// its envelope, and the guard remembers its text parts: the answer guard reads text only. The interface asks it
// which links of an answer it may draw and which tools it shows.

import { attachedText, fileText, textOf } from '../chatContent.ts';
import type { ChatMessage, ContentPart, ToolResultPart, UserMessage } from '../types.ts';
import { createAnswerStream, linkAllowed, validateAnswer } from './answerGuard.ts';
import type { AnswerContext, AnswerStream } from './answerGuard.ts';
import {
  attachmentEnvelope, newSalt, systemPrompt, toolResultEnvelope, toolResultPartsEnvelope,
} from './envelopes.ts';
import { compilePatterns } from './policy.ts';
import type {
  AnswerStop, AnswerVerdict, ForeignAddresses, GuardPolicy, QuestionStop, QuestionVerdict,
} from './policy.ts';
import { compileQuestionPatterns, validateContent } from './questionGuard.ts';

export interface ChatGuard {
  readonly salt: string;
  readonly policy: GuardPolicy;
  // The messages as the model reads them: the instructions, each tool result and each attached text file
  // in their envelopes.
  forModel(messages: ChatMessage[]): ChatMessage[];
  // Notes what the visitor typed and attached and what the tools returned in these messages, which the
  // answers may repeat.
  remember(messages: ChatMessage[]): void;
  checkQuestion(question: string | ContentPart[]): QuestionVerdict;
  // `partial` while the answer still streams.
  checkAnswer(answer: string, partial?: boolean): AnswerVerdict;
  // The guard of one answer read as it streams, a piece at a time, which reads each piece once where
  // `checkAnswer` reads the whole answer again.
  answerStream(): AnswerStream;
  linkAllowed(href: string): boolean;
  toolVisible(name: string): boolean;
}

// A question or an answer the guards stopped. The interface shows the site's safe answer in its place.
export class GuardStop extends Error {
  readonly stage: 'question' | 'answer';
  readonly reason: QuestionStop | AnswerStop;

  constructor(stage: 'question' | 'answer', reason: QuestionStop | AnswerStop) {
    super(`The ${stage} was stopped by a guard (${reason})`);
    this.name = 'GuardStop';
    this.stage = stage;
    this.reason = reason;
  }
}

// A visitor's message with each attached text file as text in its envelope. A PDF and an image reach the
// model as they are.
function enveloped(salt: string, message: UserMessage): UserMessage {
  if (typeof message.content === 'string') {
    return message;
  }
  return {
    ...message,
    content: message.content.map((part) => {
      const text = part.type === 'file' ? fileText(part) : null;
      return text === null || part.type !== 'file'
        ? part
        : { type: 'text', text: attachmentEnvelope(salt, part.name, text) };
    }),
  };
}

// The texts of a tool result, each read apart by the answer guard, so a text part in JSON gives its fields.
function resultTexts(content: string | ToolResultPart[]): string[] {
  return typeof content === 'string'
    ? [content]
    : content.flatMap((part) => (part.type === 'text' ? [part.text] : []));
}

function forModel(
  { salt, policy, foreignAddresses }: { salt: string; policy: GuardPolicy; foreignAddresses?: ForeignAddresses },
  messages: ChatMessage[],
): ChatMessage[] {
  return messages.map((message) => {
    switch (message.role) {
      case 'system':
        return {
          role: 'system',
          content: systemPrompt({ salt, instructions: message.content, policy, foreignAddresses }),
        };
      case 'tool':
        return {
          ...message,
          content: typeof message.content === 'string'
            ? toolResultEnvelope(salt, message.content)
            : toolResultPartsEnvelope(salt, message.content),
        };
      case 'user':
        return enveloped(salt, message);
      default:
        return message;
    }
  });
}

export interface ChatGuardOptions {
  // `text` for an interface that draws a link of an answer only where `linkAllowed` says so, and no image and no HTML
  // of it; `stop` when left out.
  foreignAddresses?: ForeignAddresses;
}

export function createChatGuard(policy: GuardPolicy = {}, { foreignAddresses }: ChatGuardOptions = {}): ChatGuard {
  // Read once here, so a pattern that is not a valid regular expression fails when the chat starts.
  compilePatterns([...policy.denyPatterns ?? [], ...policy.withholdPatterns ?? []]);
  compileQuestionPatterns(policy.questionPatterns);
  const salt = newSalt();
  const typed: string[] = [];
  const returned: string[] = [];
  const seen = new WeakSet<ChatMessage>();
  // Joined once each time the visitor adds to it, since a streamed answer reads it at every piece.
  let visitorText = '';
  const context = (partial = false): AnswerContext => ({
    salt,
    policy,
    visitorText,
    toolResults: returned,
    origin: globalThis.location?.origin,
    foreignAddresses,
    partial,
  });
  return {
    salt,
    policy,
    forModel: (messages) => forModel({ salt, policy, foreignAddresses }, messages),
    remember: (messages) => {
      for (const message of messages.filter((item) => !seen.has(item))) {
        seen.add(message);
        if (message.role === 'user') {
          typed.push(textOf(message.content), ...attachedText(message.content));
          visitorText = typed.join('\n');
        } else if (message.role === 'tool') {
          returned.push(...resultTexts(message.content));
        }
      }
    },
    checkQuestion: (question) => validateContent(question, policy),
    checkAnswer: (answer, partial) => validateAnswer(answer, context(partial)),
    answerStream: () => createAnswerStream(() => context(true)),
    linkAllowed: (href) => linkAllowed(href, context()),
    toolVisible: (name) => !policy.visibleTools || policy.visibleTools.includes(name),
  };
}
