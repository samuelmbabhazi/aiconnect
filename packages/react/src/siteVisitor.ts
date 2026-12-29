// The person signed in to the site's own accounts, as the site gives it to the chat (`visitor`): an ID of the site's
// for a visitor signed in, null or an empty string once the site knows that nobody is, and undefined while it does not
// tell, as a page that still reads its session. The record of a conversation names the visitor it was kept for
// (savedConversation.ts), so it reaches nobody else through a tab two people use one after the other with the same AI,
// whichever tab the site signed the first one out in, and when its session ended with no sign out.
//
// A conversation that started before the visitor signed in goes on with them.

export type SiteVisitor = string | null | undefined;

// What a page whose site gives `now` does with a conversation kept for `kept`: `take` for that visitor's own and for
// one kept while nobody was signed in, `wait` while the site does not tell, and `forget` for anyone else.
export function visitorClaim(kept: string | undefined, now: SiteVisitor): 'take' | 'wait' | 'forget' {
  if (!kept || kept === now) {
    return 'take';
  }
  return now === undefined ? 'wait' : 'forget';
}

// Whether the visitor signed in at `before` is no longer the one of the page: they signed out, or another one signed
// in. A site often gives undefined once nobody is signed in, so a page that knew its visitor reads it as a sign out.
export function visitorLeft(before: SiteVisitor, next: SiteVisitor): boolean {
  return Boolean(before) && next !== before;
}
