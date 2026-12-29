// The AIs a visitor picks from to answer a site (ConnectChoices.tsx). TensorPass and OpenRouter sign in on the page.
// The others go through AI Wallet, which holds their sign in, so a page without the wallet shows how to get it. With
// the wallet on the page every AI goes through it, and it opens on the one the visitor picked. The wallet's own row
// comes first there, for a visitor who goes on with an account they added before.

import { WEB_ACCOUNT_NAMES } from '@tensorpass/aiconnect';
import type { WebAccountId } from '@tensorpass/aiconnect';
import {
  CHATGPT_ICON, CLAUDE_ICON, DEEPSEEK_ICON, GEMINI_ICON, GROK_ICON, KIMI_ICON, MISTRAL_ICON, MUSE_ICON,
  OPENROUTER_ICON,
} from '@tensorpass/aiconnect-design/provider-marks';

export interface ConnectOption {
  // The provider's id, as AI Wallet names it.
  id: string;
  name: string;
  // Left out for TensorPass, whose mark is drawn (BrandMark.tsx).
  icon?: string;
  // The account the page signs in to by itself. Without one, the AI goes through the wallet.
  account?: WebAccountId;
}

// The wallet on the page, with the accounts it holds. TensorPass's mark is drawn for it too.
export const WALLET_OPTION: ConnectOption = { id: 'aiwallet', name: 'AI Wallet' };

const FIRST: ConnectOption[] = [
  { id: 'chatgpt', name: 'ChatGPT', icon: CHATGPT_ICON },
  { id: 'claude', name: 'Claude', icon: CLAUDE_ICON },
];

const MORE: ConnectOption[] = [
  { id: 'gemini', name: 'Gemini', icon: GEMINI_ICON },
  { id: 'grok', name: 'Grok', icon: GROK_ICON },
  { id: 'muse', name: 'Muse', icon: MUSE_ICON },
  { id: 'mistral-key', name: 'Mistral', icon: MISTRAL_ICON },
  { id: 'kimi', name: 'Kimi', icon: KIMI_ICON },
  { id: 'deepseek-key', name: 'DeepSeek', icon: DEEPSEEK_ICON },
];

// AI Wallet names TensorPass's account after its plan.
const accountOption = (account: WebAccountId): ConnectOption => ({
  id: account === 'tensorpass' ? 'tensorpass-plan' : account,
  name: WEB_ACCOUNT_NAMES[account],
  account,
  ...(account === 'openrouter' ? { icon: OPENROUTER_ICON } : {}),
});

export interface ConnectRows {
  first: ConnectOption[];
  more: ConnectOption[];
}

/** The rows with the wallet on the page. One that does not open on an account picked here shows its own list. */
export function walletOptions(accounts: readonly WebAccountId[], opensOnAccount: boolean): ConnectRows {
  const { first, more } = opensOnAccount ? connectOptions(accounts) : { first: [], more: [] };
  return { first: [WALLET_OPTION, ...first], more };
}

/** The rows shown at once, TensorPass first where the site has a key, and the ones More providers opens. */
export function connectOptions(accounts: readonly WebAccountId[]): ConnectRows {
  const own = accounts.map(accountOption);
  return {
    first: [
      ...own.filter(({ account }) => account === 'tensorpass'),
      ...FIRST,
      ...own.filter(({ account }) => account !== 'tensorpass'),
    ],
    more: MORE,
  };
}
