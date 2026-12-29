// The AI Wallet as a page sees it: `window.aiwallet`, which the extension, or the browser of the
// TensorPass app, announces to every page. The wallet's page script runs before the site's code, so the
// wallet is there on load; the announce event covers a script that runs later.

import type { DictationStart } from './dictation.ts';
import type { WalletFailureCode } from './failures.ts';
import type { ChatMessage, ChatStart, GenerationOptions, ToolDefinition, WalletLink } from './types.ts';

// What a site sends with a `chat` request.
export interface WalletChatParams {
  messages: ChatMessage[];
  tools?: ToolDefinition[];
  options?: GenerationOptions;
  // The developer's payout address the site carries (`devId` of the client), which the wallet sends to the
  // TensorPass plan with the site's origin. A wallet older than this field leaves it out.
  devId?: string;
}

// What a site sends with `status` and `connect`: the developer's `devId`, when the site carries one, which
// the wallet keeps for the site's TensorPass plan sign in.
export interface WalletLinkParams {
  devId?: string;
  // With `connect`, the AI the visitor picked on the page, by the wallet's id for it.
  provider?: string;
}

// What a chat streams to the page before its result: one `start` naming who answers, sent before
// the first text or, when the answer has no text, before the result; then each piece of text.
export type ChatEvent = ({ kind: 'start' } & ChatStart) | { kind: 'text'; delta: string };

// Why a connection did not go through when the visitor's own step in the wallet says why: they
// declined the site, closed the wallet's window before finishing, or the wallet stopped before it
// answered. The site words each one in the page's language, with the next step.
export type WalletRefusal = 'declined' | 'closed' | 'interrupted';

// A request the wallet refused or could not answer. `status` follows HTTP and is set where the
// failure happens: the provider's own status for a provider error, 401 for a site the visitor has
// not connected, 403 for a declined connection, a locked wallet or a wallet without an account,
// 499 for an answer the visitor stopped in the wallet. `reason` says why a connection did not go
// through, when the visitor's step in the wallet says why.
export class WalletRequestError extends Error {
  readonly status: number;
  readonly reason?: WalletRefusal;
  // What failed, which the site words for the visitor (failures.ts).
  readonly code?: WalletFailureCode;

  constructor(message: string, status: number, reason?: WalletRefusal, code?: WalletFailureCode) {
    super(message);
    this.name = 'WalletRequestError';
    this.status = status;
    this.reason = reason;
    this.code = code;
  }
}

// Where the wallet runs: a browser extension, the browser of the TensorPass app on a phone, or the TensorPass app
// answering a page in another browser of the same phone over the local connection (localConnection/).
export type WalletHost = 'extension' | 'app' | 'local';

const HOSTS = new Set<unknown>(['extension', 'app', 'local'] satisfies WalletHost[]);

export interface WalletProvider {
  isAIWallet: true;
  // Where the wallet runs. A wallet older than this field leaves it out, and runs as an extension.
  readonly host?: WalletHost;
  // Whether `connect` opens the wallet on the account its params name in `provider`. A wallet before 0.2.7 leaves
  // it out, and opens on its own list.
  readonly opensOnAccount?: boolean;
  // A chat streams its events to `onEvent`. Aborting `signal` rejects the request with the signal's
  // reason, and the wallet stops the chat it runs for it.
  request(
    method: string, params?: unknown, onEvent?: (event: ChatEvent) => void, signal?: AbortSignal,
  ): Promise<unknown>;
  // Called when the visitor changes, in the wallet, the account or model this site answers with.
  onLink(listener: (link: WalletLink) => void): () => void;
  // Transcribes the visitor's voice with the account that answers, when the link's `dictation` is `live`
  // or `file`. A wallet older than dictation leaves it out.
  dictate?: DictationStart;
}

// How long a page waits for the wallet to announce itself before concluding it is not installed.
const ANNOUNCE_WAIT_MS = 300;

// The wallet already on the page, before any announce.
export function presentWallet(): WalletProvider | null {
  const present = (globalThis as { aiwallet?: WalletProvider }).aiwallet;
  return present?.isAIWallet ? present : null;
}

// Where a wallet runs, as it says; an extension for a wallet that says nothing or a host this SDK does not know,
// and null without a wallet.
export function walletHostOf(wallet: WalletProvider | null): WalletHost | null {
  if (!wallet) {
    return null;
  }
  return HOSTS.has(wallet.host) ? wallet.host as WalletHost : 'extension';
}

export function findWallet(): Promise<WalletProvider | null> {
  const present = presentWallet();
  if (present) {
    return Promise.resolve(present);
  }
  return new Promise((resolve) => {
    const onAnnounce = (event: Event) => {
      window.removeEventListener('aiwallet:announce', onAnnounce);
      resolve((event as CustomEvent<WalletProvider>).detail);
    };
    window.addEventListener('aiwallet:announce', onAnnounce);
    window.dispatchEvent(new Event('aiwallet:request'));
    setTimeout(() => {
      window.removeEventListener('aiwallet:announce', onAnnounce);
      resolve(null);
    }, ANNOUNCE_WAIT_MS);
  });
}
