// The one view a visitor picks their AI in, in the chat, under the last free answer and in the connect window: a row
// for each AI, as sign in pages show them, and More providers for the rest. A row signs in on the page, opens the
// wallet on that AI, or, in a browser without the wallet, goes straight to the extension's page or to the app.

import { useState } from 'react';
import type { ReactNode } from 'react';
import { WEB_ACCOUNT_NAMES } from '@tensorpass/aiconnect';
import { useAiConnect } from '../AiConnectProvider.tsx';
import { useActionAttribute } from '../modules/parts/moduleAnalytics.ts';
import { ActiveKeyNote } from '../WebAccountStep.tsx';
import { withAccount } from '../webAccountMessages.ts';
import { connectOptions, WALLET_OPTION, walletOptions } from './connectOptions.ts';
import type { ConnectChoiceMessages } from './connectMessages.ts';
import type { ConnectOption } from './connectOptions.ts';
import { linkTarget, useLocalAccess, walletStep } from '../walletStep.ts';
import type { WalletLink } from '../walletStep.ts';
import { AfterPick } from './AfterPick.tsx';
import { OptionMark } from './OptionMark.tsx';

// What a row says, and the line under it: the wallet's row names the app where the wallet runs in it.
function wordsOf(option: ConnectOption, copy: ConnectChoiceMessages, inApp: boolean): { name: string; line?: string } {
  if (option === WALLET_OPTION) {
    return { name: inApp ? copy.withApp : withAccount(copy.continueWith, option.name), line: copy.walletLine };
  }
  const line = option.account === 'tensorpass' ? copy.tensorpassLine : undefined;
  return { name: withAccount(copy.continueWith, option.name), line };
}

interface ChoiceProps {
  option: ConnectOption;
  // Whether the AI goes through a wallet the page does not have yet, and the link that gets it where there is one.
  tagged: boolean;
  link?: WalletLink;
  primary: boolean;
  onPick: (option: ConnectOption) => void;
}

function Choice({ option, tagged, link, primary, onPick }: ChoiceProps) {
  const { client, webMessages } = useAiConnect();
  const tracking = useActionAttribute(tagged ? 'install' : 'connect');
  const copy = webMessages.connect;
  const { name, line } = wordsOf(option, copy, client.walletHost !== null && client.walletHost !== 'extension');
  const tag = client.walletRoute.kind === 'install' ? copy.byExtension : copy.byApp;
  const row = {
    className: 'aic-choice', 'data-primary': primary || undefined, 'data-provider': option.id,
    onClick: () => onPick(option), ...tracking,
  };
  const body = (
    <>
      <OptionMark option={option} />
      <span className="aic-choice-name">
        {name}
        {line ? <small>{line}</small> : null}
      </span>
      {tagged ? <span className="aic-choice-tag">{tag}</span> : null}
    </>
  );
  return (
    <li>
      {link ? <a href={link.href} {...linkTarget(link)} {...row}>{body}</a>
        : <button type="button" {...row}>{body}</button>}
    </li>
  );
}

// Why the last sign in on the page did not go through, or the key the last sign out left working.
function SignInNotes() {
  const { state, webMessages } = useAiConnect();
  if (state.status !== 'noWallet') {
    return null;
  }
  const { signInFailure: failure, activeKey } = state;
  return (
    <>
      {failure ? (
        <p className="aic-web-failure" role="alert">
          {withAccount(webMessages.failures[failure.reason], WEB_ACCOUNT_NAMES[failure.account])}
        </p>
      ) : null}
      {activeKey ? <ActiveKeyNote activeKey={activeKey} /> : null}
    </>
  );
}

// How a row gets the wallet on this device. Another browser of an iPhone goes to the app, its last link, as the tag of
// the row says.
function useWalletStep() {
  const { client, messages } = useAiConnect();
  const step = walletStep(client.walletRoute, messages, useLocalAccess(client));
  return { step, link: client.walletRoute.kind === 'iphoneBrowser' ? step.links.at(-1) : step.links[0] };
}

export interface ConnectChoicesProps {
  // What the view says above the rows. The connect window has its own title and gives none.
  children?: ReactNode;
  // TensorPass's row stands out, once the free answers ended.
  leads?: boolean;
}

export function ConnectChoices({ children, leads = false }: ConnectChoicesProps) {
  const { client, state, webMessages } = useAiConnect();
  const [followed, setFollowed] = useState(false);
  const [open, setOpen] = useState(false);
  const { step, link } = useWalletStep();
  const missing = state.status === 'noWallet';
  const { first, more } = missing ? connectOptions(client.webAccounts)
    : walletOptions(client.webAccounts, client.walletOpensOnAccount);
  const pick = (option: ConnectOption) => {
    if (!missing) {
      void client.connect(option === WALLET_OPTION ? undefined : { provider: option.id });
    } else if (option.account) {
      void client.signIn(option.account);
    } else {
      setFollowed(true);
      if (step.handOver) {
        void client.handOverToApp();
      }
    }
  };
  return (
    <div className="aic-choices">
      {children}
      <ul className="aic-choice-list">
        {[...first, ...(open ? more : [])].map((option) => {
          const tagged = missing && !option.account;
          return (
            <Choice key={option.id} option={option} tagged={tagged} link={tagged ? link : undefined}
              primary={option === WALLET_OPTION || (leads && option.account === 'tensorpass')} onPick={pick} />
          );
        })}
      </ul>
      {more.length ? (
        <button type="button" className="aic-text-button aic-choice-more" aria-expanded={open}
          onClick={() => setOpen(!open)}>
          {webMessages.connect.more}
        </button>
      ) : null}
      {missing && followed ? <AfterPick step={step} /> : null}
      <SignInNotes />
    </div>
  );
}
