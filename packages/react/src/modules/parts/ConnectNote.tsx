// What the wallet is doing, in a module, in the connect window's words: the page looks for it while a question waits,
// its window is open, or the connection did not go through, with the button that tries again. The view the visitor
// picks their AI in comes before it (ConnectStep.tsx).

import { useAiConnect } from '../../AiConnectProvider.tsx';
import { ConnectRing } from '../../ConnectRing.tsx';
import { refusalStep, walletWords } from '../../messages.ts';
import { namedWalletHost } from '../../walletStep.ts';
import { useActionAttribute } from './moduleAnalytics.ts';

interface Step {
  title: string;
  text: string;
  // The label of the button that connects the wallet again.
  again?: string;
  live?: boolean;
}

function useWalletNote(pending: boolean): Step | null {
  const { client, state, messages, failureMessages } = useAiConnect();
  const words = walletWords(messages, namedWalletHost(client.walletHost, client.walletRoute));
  switch (state.status) {
    // A site the visitor approved connects in a moment, so the check shows only for a waiting question.
    case 'checking':
      return pending ? { title: words.checking, text: '' } : null;
    case 'connecting':
      return { title: words.waitingTitle, text: words.waitingText, live: true };
    case 'error': {
      const failure = { account: '', host: client.walletHost, messages: failureMessages };
      const refusal = refusalStep(state, messages, failure);
      return { title: refusal.title, text: refusal.text, again: refusal.action };
    }
    default:
      return null;
  }
}

export function ConnectNote({ pending, compact = false }: { pending: boolean; compact?: boolean }) {
  const { client } = useAiConnect();
  const step = useWalletNote(pending);
  const tracking = useActionAttribute('connect');
  if (!step) {
    return null;
  }
  return (
    <div className="aic-note" data-compact={compact || undefined} role="status">
      <ConnectRing live={Boolean(step.live)} />
      <div className="aic-note-copy">
        <p className="aic-note-title">{step.title}</p>
        {step.text ? <p className="aic-note-text">{step.text}</p> : null}
      </div>
      {step.again ? (
        <button type="button" className="aic-button" onClick={() => client.connect()} {...tracking}>
          {step.again}
        </button>
      ) : null}
    </div>
  );
}
