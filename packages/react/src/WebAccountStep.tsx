// The web accounts once the visitor picked one (connect/ConnectChoices.tsx): the step while the sign in window is open,
// with Cancel, and, once signed in, the account that answers, where its sign in lives, and Sign out. The note of a key
// a sign out left working shows under the choices.

import { WEB_ACCOUNT_NAMES } from '@tensorpass/aiconnect';
import type { ActiveWebKey, WebAccountId } from '@tensorpass/aiconnect';
import { OPENROUTER_ICON } from '@tensorpass/aiconnect-design/provider-marks';
import { useAiConnect } from './AiConnectProvider.tsx';
import { BrandMark } from './BrandMark.tsx';
import { ConnectRing } from './ConnectRing.tsx';
import { withAccount } from './webAccountMessages.ts';

// Where the step stands: in the connect window's card, or in a module's connection note.
type Placement = 'window' | 'note';

// The account's mark, in the colour of the text around it. OpenRouter's mark is drawn as a mask, so it
// follows a dark theme as the TensorPass mark does.
export function AccountMark({ account }: { account: WebAccountId }) {
  if (account === 'tensorpass') {
    return <BrandMark className="aic-web-mark" />;
  }
  const mask = `url("${OPENROUTER_ICON}") center / contain no-repeat`;
  return <span className="aic-web-mark" aria-hidden="true" style={{ mask, WebkitMask: mask }} />;
}

// After a sign out that left the account's key working: what is left to do, with the key's page on the
// account, in a new tab.
export function ActiveKeyNote({ activeKey }: { activeKey: ActiveWebKey }) {
  const { webMessages } = useAiConnect();
  const name = WEB_ACCOUNT_NAMES[activeKey.account];
  return (
    <p className="aic-web-note" role="status">
      {withAccount(webMessages.activeKey.text, name)}{' '}
      <a href={activeKey.url} target="_blank" rel="noopener noreferrer">
        {withAccount(webMessages.activeKey.link, name)}
      </a>
    </p>
  );
}

export function WebSigningIn({ account, placement }: { account: WebAccountId; placement: Placement }) {
  const { client, webMessages } = useAiConnect();
  return (
    <div className="aic-web-step" data-placement={placement} role="status">
      <ConnectRing live />
      <p className="aic-web-title">{withAccount(webMessages.signingInTitle, WEB_ACCOUNT_NAMES[account])}</p>
      <p className="aic-web-text">{webMessages.signingInText}</p>
      <button type="button" className="aic-web-button" onClick={() => client.cancelSignIn()}>
        {webMessages.cancel}
      </button>
    </div>
  );
}

export function WebAccountConnected({ account }: { account: WebAccountId }) {
  const { client, webMessages } = useAiConnect();
  return (
    <div className="aic-web-step" data-placement="window">
      <ConnectRing live={false} />
      <p className="aic-web-title" role="status">{webMessages.answers[account]}</p>
      <p className="aic-web-text">{webMessages.storedText}</p>
      <button type="button" className="aic-web-button" onClick={() => void client.signOut()}>
        <AccountMark account={account} />
        {webMessages.signOut}
      </button>
    </div>
  );
}
