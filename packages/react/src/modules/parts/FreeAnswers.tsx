// TensorPass's free answers in a chat module, on a site that set its site key: the line in the empty conversation
// that says the first questions are answered without a sign in, the count left under the last answer, and, once the
// free answers ended, the invitation to sign in. The invitation sits in the conversation under the last answer, or
// under the question that waits, and holds the AIs the visitor may pick, TensorPass first (connect/ConnectChoices.tsx).

import { useId } from 'react';
import type { ConnectionState, FreeAnswersState } from '@tensorpass/aiconnect';
import { useAiConnect } from '../../AiConnectProvider.tsx';
import { ConnectChoices } from '../../connect/ConnectChoices.tsx';

/** The free answers of the state, while no wallet or account answers the page. */
export function freeOf(state: ConnectionState): FreeAnswersState | null {
  return state.status === 'noWallet' ? state.free ?? null : null;
}

/** Whether the page answers for free now. */
export const answersFree = (state: ConnectionState): boolean => Boolean(freeOf(state)?.session);

/** Whether the free answers ended on this page, after which the chat invites the visitor to sign in. */
export const freeEnded = (state: ConnectionState): boolean => Boolean(freeOf(state)?.ended);

// The line of the empty conversation.
export function FreeIntro() {
  const { webMessages } = useAiConnect();
  return <p className="aic-free-intro">{webMessages.free.intro}</p>;
}

// The count left under the last answer, once the gateway sent it.
export function FreeLeft() {
  const { state, webMessages } = useAiConnect();
  const left = freeOf(state)?.left;
  if (!answersFree(state) || typeof left !== 'number' || left <= 0) {
    return null;
  }
  const copy = webMessages.free;
  return (
    <p className="aic-free-left" role="status">
      {left === 1 ? copy.leftOne : copy.left.replace('{count}', String(left))}
    </p>
  );
}

export function FreeInvitation() {
  const { state, webMessages } = useAiConnect();
  const titleId = useId();
  const free = freeOf(state);
  if (!free?.ended) {
    return null;
  }
  const copy = webMessages.free;
  const reason = free.ended === 'free_busy' ? copy.busy : free.ended === 'free_refused' ? copy.refused : copy.used;
  return (
    <section className="aic-invite" aria-labelledby={titleId}>
      <ConnectChoices leads>
        <div className="aic-invite-copy">
          <p className="aic-invite-title" id={titleId}>{copy.title}</p>
          <p className="aic-invite-text">{reason}</p>
        </div>
      </ConnectChoices>
    </section>
  );
}
