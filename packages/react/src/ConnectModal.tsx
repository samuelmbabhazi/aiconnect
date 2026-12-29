// The connect window a site shows: one card over the page where the visitor picks the AI that answers them
// (connect/ConnectChoices.tsx). It waits while the wallet asks the visitor, and lets them try again after a refusal.
// The wallet's accounts stay in the wallet, which the site cannot read. A visitor without the wallet can sign in to a
// web account on the page instead (WebAccountStep.tsx), whose credential the site keeps.
//
// The window is a <dialog> opened with showModal(). The browser puts it in the top layer, over every z-index of
// the page and of the modules whatever --aic-layer a site sets, makes the page behind it inert, and closes it on
// Escape. The dialog element is the full screen backdrop and the card sits inside it, so a click that reaches the
// dialog itself landed beside the card. useFocusTrap.ts keeps Tab going round the card, where the browser would
// leave the page for its own toolbar, and useFocusReturn.ts gives the focus back once the window closes, to the
// control that opened it or, when a connection removed that control, to the first one that now stands at its
// place.

import { useEffect, useRef, useState } from 'react';
import type { MouseEvent, ReactNode, RefObject } from 'react';
import { AboutView } from './AboutView.tsx';
import { useAiConnect } from './AiConnectProvider.tsx';
import { ConnectChoices } from './connect/ConnectChoices.tsx';
import { ConnectRing } from './ConnectRing.tsx';
import { refusalStep, walletWords } from './messages.ts';
import { useFocusReturn } from './modules/useFocusReturn.ts';
import { useFocusTrap } from './modules/useFocusTrap.ts';
import { namedWalletHost } from './walletStep.ts';
import { WebAccountConnected, WebSigningIn } from './WebAccountStep.tsx';

function Step({ live, title, text, children }: { live: boolean; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="aic-step">
      <ConnectRing live={live} />
      <p className="aic-step-title" role="status">{title}</p>
      <p className="aic-hint">{text}</p>
      {children}
    </div>
  );
}

function WalletStep() {
  const { client, state, messages, webMessages, failureMessages } = useAiConnect();
  const connect = () => client.connect();
  const words = walletWords(messages, namedWalletHost(client.walletHost, client.walletRoute));
  switch (state.status) {
    case 'checking':
      return <Step live={false} title={words.checking} text="" />;
    case 'connecting':
      return <Step live title={words.waitingTitle} text={words.waitingText} />;
    case 'error': {
      const failure = { account: '', host: client.walletHost, messages: failureMessages };
      const refusal = refusalStep(state, messages, failure);
      return (
        <Step live={false} title={refusal.title} text={refusal.text}>
          <button type="button" className="aic-primary" onClick={connect}>{refusal.action}</button>
        </Step>
      );
    }
    default:
      return <ConnectChoices><p className="aic-hint">{webMessages.connect.text}</p></ConnectChoices>;
  }
}

// The card's body: the AIs the visitor may pick or what the wallet is doing, the step of a sign in in progress, or the
// web account that answers.
function WindowBody() {
  const { state } = useAiConnect();
  if (state.status === 'signingIn') {
    return <WebSigningIn account={state.account} placement="window" />;
  }
  if (state.status === 'connected' && state.account) {
    return <WebAccountConnected account={state.account} />;
  }
  return <WalletStep />;
}

// Opens the dialog as a modal window once it is in the page. StrictMode's second run finds it open already.
function useModalDialog(dialogRef: RefObject<HTMLDialogElement | null>) {
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [dialogRef]);
}

export function ConnectModal() {
  const { messages, closePicker } = useAiConnect();
  const [about, setAbout] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  // Reads the control that opened the window before showModal() moves the focus into it.
  useFocusReturn(dialogRef);
  useModalDialog(dialogRef);
  useFocusTrap(cardRef, true);
  useEffect(() => cardRef.current?.focus(), [about]);
  const closeBesideCard = (event: MouseEvent<HTMLDialogElement>) => {
    if (event.target === event.currentTarget) {
      closePicker();
    }
  };
  return (
    // Escape fires cancel on the dialog as the key is handled, and the window closes then, so a key pressed
    // right after it finds the window closed. The browser skips cancel when the visitor has not interacted with
    // the page since the previous Escape, and fires close alone a task later, which closes the window too.
    <dialog ref={dialogRef} className="aic-backdrop" dir={messages.dir} aria-labelledby="aic-title"
      onCancel={closePicker} onClose={closePicker} onClick={closeBesideCard}>
      <div ref={cardRef} className="aic-card" tabIndex={-1}>
        <header className="aic-header">
          <h2 id="aic-title" className="aic-title">{about ? messages.help : messages.title}</h2>
          <button type="button" className="aic-icon-button" aria-label={messages.close} onClick={closePicker}>×</button>
        </header>
        {about ? <AboutView /> : <WindowBody />}
        <button type="button" className="aic-link" onClick={() => setAbout(!about)}>
          {about ? messages.back : messages.help}
        </button>
      </div>
    </dialog>
  );
}
