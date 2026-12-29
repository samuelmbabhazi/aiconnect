// The address of a script published beside another one, with that script's query. A site that versions the Web
// Components script with a query, as WordPress does with ?ver=, gets the scripts it loads under the same version,
// so a browser or a page cache that kept the copies of an earlier release loads the new ones.

export function besideScript(name: string, scriptSrc: string): string {
  const url = new URL(name, scriptSrc);
  url.search = new URL(scriptSrc).search;
  return url.href;
}
