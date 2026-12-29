// The names of the site's pages for a module's answers (pageNames.ts), read again only once a tool returned another
// result: an answer that streams keeps the same names, so its blocks are not drawn again.

import { useMemo } from 'react';
import { useModuleCopy } from '../../ModuleCopyContext.ts';
import type { ChatTurn } from '../../useAiChat.ts';
import { pageTitles } from './pageNames.ts';
import type { PageNames } from './pageNames.ts';

export function usePageNames(system: string, turns: ChatTurn[]): PageNames {
  const { openPage } = useModuleCopy().moduleMessages;
  const results = turns.flatMap(({ tools }) => tools.flatMap(({ result }) => (result === null ? [] : [result])));
  // One text stands for the results, since the list is a new one at each piece of an answer.
  const given = JSON.stringify(results);
  return useMemo(
    () => ({ titles: pageTitles(system, JSON.parse(given) as string[]), openPage }), [system, given, openPage],
  );
}
