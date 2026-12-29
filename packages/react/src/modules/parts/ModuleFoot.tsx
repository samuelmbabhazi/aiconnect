// The foot of a module: the site's own line, such as a privacy note, and, when the site turns `credit` on, the line
// that says an AI can be wrong with the TensorPass credit. The credit stays out inside the TensorPass app's own
// browser, which a wallet already on the page says at once, so the app's pages never show it; Chrome answered by the
// app keeps it. A module draws no foot when it has neither.

import { useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import type { AiConnect } from '@tensorpass/aiconnect';
import { useAiConnect } from '../../AiConnectProvider.tsx';
import { BrandMark } from '../../BrandMark.tsx';
import { creditHref, creditShown } from './moduleCredit.ts';
import type { ModuleCredit } from './moduleCredit.ts';

const unchanging = () => () => undefined;

// The page's host, read in the browser once the page is hydrated.
function usePageHost(): string {
  return useSyncExternalStore(unchanging, () => globalThis.location?.hostname ?? '', () => '');
}

function useWalletHost(client: AiConnect) {
  return useSyncExternalStore((listener) => client.subscribe(listener), () => client.walletHost, () => null);
}

interface ModuleFootProps {
  credit?: ModuleCredit;
  children?: ReactNode;
}

export function ModuleFoot({ credit, children }: ModuleFootProps) {
  const { client, moduleMessages } = useAiConnect();
  const walletHost = useWalletHost(client);
  const pageHost = usePageHost();
  const line = children === undefined || children === null || children === false ? null : children;
  const shown = credit !== undefined && creditShown(credit, walletHost);
  if (line === null && !shown) {
    return null;
  }
  return (
    <div className="aic-module-foot">
      {line}
      {shown ? <span className="aic-mistakes">{moduleMessages.mistakes}</span> : null}
      {shown ? (
        <a className="aic-credit" href={creditHref(credit, pageHost)} target="_blank" rel="noopener">
          <BrandMark className="aic-credit-mark" />{moduleMessages.credit}
        </a>
      ) : null}
    </div>
  );
}
