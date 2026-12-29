// The free answers TensorPass gives a visitor of a site that set its site key, before they sign in to anything.
// TensorPass's gateway counts them (the owner's decision of 17 December 2026). A site without a site key gets none, and
// its visitors see the connect step as before.
//
// Before its first answer, the page asks the gateway for a proof of work, solves it, and trades the solution for a
// pass of 15 minutes, which every answer carries with the fingerprint. A pass the gateway no longer takes is replaced
// once. The gateway counts the answers itself, so the page only follows the count it sends back after each answer
// (`x-tensorpass-free-left`) and the refusal that ends them. Both are kept in the site's storage until the gateway's
// `retry-after`, so a page opened later shows the invitation to sign in at once instead of asking again.
//
// A count of 0 ends the free answers for new questions. The question in progress keeps its pass for its remaining
// steps, which are the calls that carry the results of its tools, so the step that writes its answer still goes out.
// On tensorpass.app a question takes a docs search, a page read and the answer, 3 model calls or more (#870).
//
// A browser a program drives gets no free answer (automation.ts), and neither does a page without Web Crypto or a
// question sent before any key, paste, tap or click of a person on the page.

import type { WalletFailureCode } from '../failures.ts';
import { refusalCodeOf } from '../failures.ts';
import type { ProviderSession } from '../types.ts';
import { untilStopped } from '../untilStopped.ts';
import type { HttpFetch } from '../webAccounts/openAiCompatibleSession.ts';
import { webSession } from '../webAccounts/openAiCompatibleSession.ts';
import type { KeyValueStorage } from '../webAccounts/webAccountStore.ts';
import { handSeenOnPage, looksAutomated, watchHand } from './automation.ts';
import { visitorFingerprint } from './fingerprint.ts';
import { solveProof } from './proofOfWork.ts';
import type { ProofChallenge } from './proofOfWork.ts';

export const FREE_ANSWERS_KEY = 'aiconnect:free-answers';
export const FREE_LEFT_HEADER = 'x-tensorpass-free-left';
export const FINGERPRINT_HEADER = 'x-tensorpass-fp';
const NAME = 'TensorPass';
const MODEL = 'free';
// A pass this close to its end is replaced before the call.
const PASS_MARGIN_MS = 30_000;
// How long the page keeps a refusal the gateway sent without `retry-after`.
const REFUSAL_KEPT_MS = 60 * 60_000;
// How long the challenge and the pass may each take to answer, so that a request that hangs does not hold later ones.
const PASS_REQUEST_MS = 30_000;
// The gateway's refusal of a visitor whose free answers are used.
const FREE_USED = { status: 429, code: 'plan_free_used' };
// The refusals that end the free answers on this page, which the chat follows with the invitation to sign in. Each
// keeps the gateway's status and code, which the page gives itself to a question asked once they ended.
const ENDING = new Map<WalletFailureCode, { status: number; code: string }>([
  ['free_used', FREE_USED],
  ['free_busy', { status: 429, code: 'plan_free_busy' }],
  ['free_refused', { status: 403, code: 'plan_free_refused' }],
]);

/** What the connection state says of the free answers while no wallet or account answers the page. */
export type FreeAnswersState =
  // The page answers for free: `left` is the count the gateway sent last, null before its first answer.
  | { session: ProviderSession; left: number | null; ended?: undefined }
  // The free answers ended on this page, for the reason of `ended`.
  | { session?: undefined; left: 0; ended: WalletFailureCode };

export interface FreeAnswersOptions {
  gateway: string;
  siteKey: string;
  // Called whenever the state the free answers give changes.
  onChange: () => void;
  fetch?: HttpFetch;
  storage?: KeyValueStorage | null;
  now?: () => number;
}

interface Pass {
  token: string;
  expiresAt: number;
}

interface Kept {
  siteKey: string;
  left: number;
  ended?: WalletFailureCode;
  until?: number;
}

const refusalBody = (code: string, message: string) => JSON.stringify({ error: { code, message } });

// A refusal of the page's own, read by the session like one of the gateway's.
const refusal = (status: number, code: string, message: string) => new Response(refusalBody(code, message), {
  status, headers: { 'content-type': 'application/json' },
});

function defaultStorage(): KeyValueStorage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

// The gateway's code of a refusal, read from a copy of the response so the session still reads its body.
async function codeOf(response: Response): Promise<string | undefined> {
  try {
    const body = await response.clone().json() as { error?: { code?: unknown } };
    return typeof body.error?.code === 'string' ? body.error.code : undefined;
  } catch {
    return undefined;
  }
}

// Whether a chat call carries the results of the tools its question asked for, which makes it a step of the question
// in progress: its last message is a tool result. With the gateway's part of #870, TensorPass counts a free answer at
// the first call of a question and none for these calls.
function continuesQuestion(body: RequestInit['body']): boolean {
  if (typeof body !== 'string') {
    return false;
  }
  try {
    const { messages } = JSON.parse(body) as { messages?: unknown };
    return Array.isArray(messages) && (messages.at(-1) as { role?: unknown } | undefined)?.role === 'tool';
  } catch {
    return false;
  }
}

export class FreeAnswers {
  private readonly gateway: string;
  private readonly siteKey: string;
  private readonly onChange: () => void;
  private readonly send: HttpFetch;
  private readonly storage: KeyValueStorage | null;
  private readonly now: () => number;
  private readonly offered: boolean;
  private pass: Pass | null = null;
  private passing: Promise<Response | Pass> | null = null;
  private left: number | null = null;
  private ended: WalletFailureCode | null = null;
  private chatSession: ProviderSession | null = null;

  constructor(options: FreeAnswersOptions) {
    this.gateway = options.gateway.replace(/\/+$/, '');
    this.siteKey = options.siteKey;
    this.onChange = options.onChange;
    this.send = options.fetch ?? ((input, init) => fetch(input, init));
    this.storage = options.storage === undefined ? defaultStorage() : options.storage;
    this.now = options.now ?? Date.now;
    this.offered = !looksAutomated() && typeof crypto !== 'undefined' && crypto.subtle !== undefined;
    if (this.offered) {
      watchHand();
    }
    this.readKept();
  }

  /** The free answers' part of the state, or undefined on a page that gets none. */
  state(): FreeAnswersState | undefined {
    if (!this.offered) {
      return undefined;
    }
    this.readKept();
    if (this.ended) {
      return { left: 0, ended: this.ended };
    }
    return { session: this.session(), left: this.left };
  }

  private session(): ProviderSession {
    this.chatSession ??= webSession({
      providerId: 'tensorpass', providerName: NAME, model: MODEL, endpoint: `${this.gateway}/_plan/free/chat`,
      credential: async () => null, renew: async () => null, onRefused: () => undefined,
      fetch: (input, init) => this.chat(input, init), mixesProviders: true,
    });
    return this.chatSession;
  }

  // One answer: the pass, renewed once when the gateway no longer takes it, the fingerprint, and the count read back.
  // Once the free answers ended, only the remaining steps of the question in progress go out (lastStep).
  private async chat(input: string, init: RequestInit): Promise<Response> {
    if (!handSeenOnPage()) {
      this.end('free_refused', null);
      return refusal(403, 'plan_free_refused', 'No person typed or clicked on this page');
    }
    if (this.ended) {
      return this.lastStep(input, init);
    }
    let response = await this.withPass(input, init);
    if (response.status === 401) {
      await response.body?.cancel().catch(() => undefined);
      this.pass = null;
      response = await this.withPass(input, init);
    }
    await this.follow(response);
    return response;
  }

  // A call made once the free answers ended. A step of the question in progress goes out with the pass the page
  // holds. A new question, or a step whose pass is gone, gets the refusal that ended them, and the page asks the
  // gateway for no new pass, which the gateway refuses to a visitor whose answers are used.
  private async lastStep(input: string, init: RequestInit): Promise<Response> {
    if (!this.pass || !continuesQuestion(init.body)) {
      return this.endedRefusal();
    }
    const response = await this.sendWith(this.pass, input, init);
    if (response.status === 401) {
      await response.body?.cancel().catch(() => undefined);
      this.pass = null;
      return this.endedRefusal();
    }
    await this.follow(response);
    return response;
  }

  private endedRefusal(): Response {
    const { status, code } = (this.ended && ENDING.get(this.ended)) || FREE_USED;
    return refusal(status, code, 'The free answers on this page ended');
  }

  private async withPass(input: string, init: RequestInit): Promise<Response> {
    const pass = await this.passFor(init.signal ?? undefined);
    if (pass instanceof Response) {
      // Questions asked at once share this refusal, and a body is read once, so each one gets its own copy.
      return pass.clone();
    }
    return this.sendWith(pass, input, init);
  }

  private async sendWith(pass: Pass, input: string, init: RequestInit): Promise<Response> {
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${pass.token}`);
    headers.set(FINGERPRINT_HEADER, await visitorFingerprint());
    return this.send(input, { ...init, headers });
  }

  // The pass in hand, or a new one from a solved proof. A refusal on the way comes back as the response it is.
  private async passFor(signal?: AbortSignal): Promise<Response | Pass> {
    if (this.pass && this.pass.expiresAt - PASS_MARGIN_MS > this.now()) {
      return this.pass;
    }
    // The pass belongs to the page: a question the visitor stops ends its own wait, and the pass serves the next one.
    this.passing ??= this.newPass().finally(() => {
      this.passing = null;
    });
    return untilStopped(this.passing, signal);
  }

  private async newPass(): Promise<Response | Pass> {
    const fp = await visitorFingerprint();
    const asked = await this.post('/_plan/free/challenge', { siteKey: this.siteKey, fp });
    if (!asked.ok) {
      return asked;
    }
    const challenge = await asked.json() as ProofChallenge & { left?: number };
    this.count(challenge.left);
    const solution = await solveProof(challenge);
    if (!solution) {
      return refusal(403, 'plan_free_refused', 'The proof of work found no solution');
    }
    const passed = await this.post('/_plan/free/pass', { siteKey: this.siteKey, fp, solution });
    if (!passed.ok) {
      return passed;
    }
    const { pass, expiresAt, left } = await passed.json() as { pass: string; expiresAt: number; left?: number };
    this.count(left);
    this.pass = { token: pass, expiresAt };
    return this.pass;
  }

  private post(path: string, body: unknown): Promise<Response> {
    return this.send(`${this.gateway}${path}`, {
      method: 'POST', signal: AbortSignal.timeout(PASS_REQUEST_MS), headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  // Follows the count after an answer, and the refusal that ends the free answers.
  private async follow(response: Response): Promise<void> {
    if (response.ok) {
      const left = Number(response.headers.get(FREE_LEFT_HEADER));
      if (response.headers.has(FREE_LEFT_HEADER) && Number.isInteger(left)) {
        this.count(left);
      }
      return;
    }
    const code = refusalCodeOf(response.status, await codeOf(response));
    if (ENDING.has(code)) {
      const seconds = Number(response.headers.get('retry-after'));
      const until = this.now() + (Number.isFinite(seconds) && seconds > 0 ? seconds * 1_000 : REFUSAL_KEPT_MS);
      // The gateway refused the visitor, so no step goes out with this pass again.
      this.pass = null;
      this.end(code, until);
    }
  }

  // The count the gateway sent. None left ends the free answers at once, so the chat invites the visitor to sign in
  // under the last answer; the gateway gives the real end of the window on the next page that asks after the hour.
  // The pass stays for the remaining steps of the question in progress (lastStep).
  private count(left: number | undefined): void {
    if (typeof left !== 'number' || left === this.left) {
      return;
    }
    if (left <= 0) {
      this.end('free_used', this.now() + REFUSAL_KEPT_MS);
      return;
    }
    this.left = left;
    this.keep({ siteKey: this.siteKey, left });
    this.onChange();
  }

  // Ends the free answers until `until`, kept for the site's next pages, or for this page only when it is null.
  private end(code: WalletFailureCode, until: number | null): void {
    this.left = 0;
    this.ended = code;
    if (until !== null) {
      this.keep({ siteKey: this.siteKey, left: 0, ended: code, until });
    }
    this.onChange();
  }

  // The count and the refusal an earlier page of the site kept. A refusal past its `until` is forgotten, and the
  // gateway says again what is left. A refusal of this page only stays for the page's life.
  private readKept(): void {
    const kept = this.readStorage();
    if (!kept || kept.siteKey !== this.siteKey) {
      return;
    }
    if (kept.ended && (kept.until ?? 0) > this.now()) {
      this.left = 0;
      this.ended = kept.ended;
    } else if (kept.ended) {
      this.ended = null;
      this.left = null;
      this.storage?.removeItem(FREE_ANSWERS_KEY);
    } else if (!this.ended) {
      this.left = kept.left;
    }
  }

  private readStorage(): Kept | null {
    try {
      const value = JSON.parse(this.storage?.getItem(FREE_ANSWERS_KEY) ?? 'null') as Partial<Kept> | null;
      return typeof value?.siteKey === 'string' && typeof value.left === 'number' ? value as Kept : null;
    } catch {
      return null;
    }
  }

  private keep(kept: Kept): void {
    try {
      this.storage?.setItem(FREE_ANSWERS_KEY, JSON.stringify(kept));
    } catch {
      // A browser that refuses storage keeps the count for the page's life only.
    }
  }
}
