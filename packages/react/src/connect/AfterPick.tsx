// The line under the rows once the visitor followed one to AI Wallet: a browser on a computer starts a new extension on
// the pages opened after it, so the page offers its reload. Safari and the phones get the line of their own route
// (walletStep.ts), and a browser that blocks the site from the TensorPass app the way to allow it.

import { useAiConnect } from '../AiConnectProvider.tsx';
import type { WalletStep } from '../walletStep.ts';

export function AfterPick({ step }: { step: WalletStep }) {
  const { client, webMessages } = useAiConnect();
  const copy = webMessages.connect;
  const installs = client.walletRoute.kind === 'install';
  const blocked = step.links.length === 0 && !step.handOver;
  const lines = [...(installs ? [copy.afterInstall] : []), ...(blocked ? [step.title, step.text] : []),
    ...(step.aside ? [step.aside] : [])];
  if (!lines.length) {
    return null;
  }
  return (
    <div className="aic-choice-after" role="status">
      {lines.map((line) => <p key={line}>{line}</p>)}
      {installs ? (
        <button type="button" className="aic-text-button" onClick={() => client.reloadForWallet()}>
          {copy.reload}
        </button>
      ) : null}
    </div>
  );
}
