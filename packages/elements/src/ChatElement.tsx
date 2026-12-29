// `<aiconnect-chat>`: the chat module in one of its four forms, chosen by `variant` (`inline`, the
// default, `panel`, `popup` or `page`). The forms that open over the page follow the `open`
// attribute, which the element sets and clears itself as the visitor opens and closes them, and
// announce each change with an `aiconnect-toggle` event, whose `restored` is true when the chat opens again because
// the visitor left it open on the page before. The chat keeps its conversation for the rest of the tab's visit, so
// the chat of the next page takes it back, for the same `visitor` when the site names the one signed in.

import type { ComponentType } from 'react';
import { AiChatInline, AiChatPage, AiChatPanel, AiChatPopup } from '@tensorpass/aiconnect-react';
import type { AiChatPanelProps } from '@tensorpass/aiconnect-react';
import { SHARED_ATTRIBUTES } from './moduleAttributes.ts';
import { ModuleElement } from './ModuleElement.tsx';
import type { SharedProps } from './ModuleElement.tsx';

const OVERLAYS: Record<string, ComponentType<AiChatPanelProps>> = {
  panel: AiChatPanel,
  popup: AiChatPopup,
  page: AiChatPage,
};

export class ChatElement extends ModuleElement {
  static observedAttributes = [...SHARED_ATTRIBUTES, 'variant', 'open', 'hide-launcher', 'launcher-label'];

  get open(): boolean {
    return this.hasAttribute('open');
  }

  set open(value: boolean) {
    this.toggleAttribute('open', value);
  }

  show(): void {
    this.open = true;
  }

  hide(): void {
    this.open = false;
  }

  #openChange = (open: boolean, { restored }: { restored: boolean }): void => {
    this.open = open;
    this.dispatchEvent(new CustomEvent('aiconnect-toggle', {
      detail: { open, restored }, bubbles: true, composed: true,
    }));
  };

  protected module(props: SharedProps) {
    const variant = this.getAttribute('variant') ?? 'inline';
    if (variant === 'inline') {
      return <AiChatInline {...props} />;
    }
    const Overlay = OVERLAYS[variant];
    if (!Overlay) {
      console.error(`<aiconnect-chat> takes the variant inline, panel, popup or page, not ${variant}.`);
      return null;
    }
    const launcherLabel = this.getAttribute('launcher-label') ?? undefined;
    return (
      <Overlay {...props} open={this.open} onOpenChange={this.#openChange}
        hideLauncher={this.hasAttribute('hide-launcher')} launcherLabel={launcherLabel} />
    );
  }
}
