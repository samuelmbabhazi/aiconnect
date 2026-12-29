// The address of a script published beside the Web Components script, such as its copy of pdf.js, read from
// the Web Components script's own address while it runs for the first time. The script's query goes with it, so a
// site that versions the Web Components script versions the scripts beside it too.

import { besideScript } from './besideScript.ts';

const ELEMENTS_SRC = document.currentScript instanceof HTMLScriptElement && document.currentScript.src
  ? document.currentScript.src
  : undefined;

export function besideElements(name: string): string {
  return ELEMENTS_SRC === undefined ? new URL(name, document.baseURI).href : besideScript(name, ELEMENTS_SRC);
}
