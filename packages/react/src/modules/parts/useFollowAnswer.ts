// Follows the answer down while it is written and the visitor stays at the bottom of the conversation, and lets them
// scroll up. Once the answer ended, the site's cards, the free answers left or the invitation come under it. The view
// then stays with the words the visitor reads, and moves only as far as the top of what came, so they see it is there.
// An empty conversation stays at its top, where its heading is.

import { useEffect, useRef } from 'react';
import type { RefObject } from 'react';
import type { ModuleChat } from './useModuleChat.ts';

// How close to the bottom, in pixels, the visitor counts as following the answer.
const FOLLOW_DISTANCE = 56;
// How much of what comes under an ended answer shows, in pixels.
const PEEK = 96;

// Moves the log so the end of the last answer keeps PEEK pixels under it, and never up.
function showEndOfAnswer(log: HTMLElement): void {
  const answer = [...log.querySelectorAll('.aic-turn:last-child > .aic-answer')].at(-1);
  if (!answer) {
    log.scrollTop = log.scrollHeight;
    return;
  }
  const below = answer.getBoundingClientRect().bottom + PEEK - log.getBoundingClientRect().bottom;
  if (below > 0) {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    log.scrollBy({ top: below, behavior: still ? 'auto' : 'smooth' });
  }
}

export function useFollowAnswer(logRef: RefObject<HTMLDivElement | null>, chat: ModuleChat): () => void {
  const following = useRef(true);
  // Whether the next draw goes to the end of the conversation, as after a question or on a conversation taken back.
  const toEnd = useRef(true);
  const wasBusy = useRef(false);
  const { busy } = chat;
  const asked = chat.turns.length + (chat.pendingQuestion ? 1 : 0);
  useEffect(() => {
    following.current = true;
    toEnd.current = true;
  }, [asked]);
  useEffect(() => {
    const log = logRef.current;
    const ended = wasBusy.current && !busy;
    wasBusy.current = busy;
    if (!log || asked === 0 || !following.current) {
      return;
    }
    if (busy || toEnd.current) {
      log.scrollTop = log.scrollHeight;
    } else if (ended) {
      showEndOfAnswer(log);
    }
    toEnd.current = false;
  });
  return () => {
    const log = logRef.current;
    if (log) {
      following.current = log.scrollHeight - log.scrollTop - log.clientHeight < FOLLOW_DISTANCE;
    }
  };
}
