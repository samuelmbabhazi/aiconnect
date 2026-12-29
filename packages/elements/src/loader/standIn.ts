// The button a chat that opens over the page shows before the Web Components script arrives: the
// button the module itself draws, from the module's stylesheet and copy, in a shadow root of its own
// placed just before the element. The floating button of a popup sits at the page's corner; the
// button of a side panel or a full page sits where the site renders the element.

import { builtInLauncherMessages } from '@tensorpass/aiconnect-react/launcher';
import type { LauncherMessages } from '@tensorpass/aiconnect-react/launcher';
import { spokenLanguage } from '../languageTag.ts';
import { brandMark } from './brandMark.ts';
import launcherStyles from '@tensorpass/aiconnect-react/launchers.css';

const HOST_STYLE = ':host{display:inline-block}:host([data-variant=popup]){display:contents}';

export interface StandIn {
  button: HTMLButtonElement;
  // Shows that the chat is on its way: the popup's ripples, or a busy launcher.
  busy(on: boolean): void;
  // Hands the focus it holds, if any, to the chat's own button. Removing the stand-in alone would drop it.
  remove(): void;
}

function copyOf(element: HTMLElement): LauncherMessages {
  const locale = element.getAttribute('locale') ?? 'en';
  return builtInLauncherMessages[spokenLanguage(locale, builtInLauncherMessages) ?? 'en'];
}

function labelOf(element: HTMLElement, variant: string, copy: LauncherMessages): string {
  const own = element.getAttribute('launcher-label');
  if (own) {
    return own;
  }
  if (variant === 'popup') {
    return copy.openChat;
  }
  return element.getAttribute('heading') ?? (variant === 'page' ? copy.pageTitle : copy.title);
}

function halo(): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'aic-fab-halo';
  return span;
}

function buttonFor(element: HTMLElement, variant: string): HTMLButtonElement {
  const copy = copyOf(element);
  const label = labelOf(element, variant, copy);
  const button = document.createElement('button');
  button.type = 'button';
  button.dir = copy.dir;
  button.setAttribute('aria-expanded', 'false');
  if (variant === 'popup') {
    button.className = 'aic-fab';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.append(halo(), brandMark('aic-fab-mark', 'var(--aic-accent)'));
  } else {
    button.className = 'aic-launcher';
    button.append(brandMark('aic-launcher-mark', 'var(--aic-surface)'), label);
  }
  return button;
}

export function drawStandIn(element: HTMLElement, variant: string): StandIn {
  const host = document.createElement('span');
  host.dataset.variant = variant;
  const style = document.createElement('style');
  style.textContent = `${launcherStyles}${HOST_STYLE}`;
  const button = buttonFor(element, variant);
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.append(style, button);
  element.before(host);
  return {
    button,
    busy(on) {
      if (variant === 'popup') {
        button.toggleAttribute('data-live', on);
      } else {
        button.setAttribute('aria-busy', String(on));
      }
    },
    remove() {
      if (shadow.activeElement) {
        element.shadowRoot?.querySelector<HTMLElement>(`.${button.className}`)?.focus({ preventScroll: true });
      }
      host.remove();
    },
  };
}
