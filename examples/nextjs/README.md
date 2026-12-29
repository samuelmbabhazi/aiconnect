# AI Connect example: a chat in a Next.js App Router app

A bookshop page in the Next.js App Router. AI Connect's side panel recommends books from the shop's catalog, which it searches through the MCP server the app serves at `/api/mcp`. Each answer runs on the visitor's own AI account.

## Run it

```bash
npm install
npm run build
npm start
```

The page is at http://localhost:3000. Click the Bookshop assistant button above the list, connect your AI in the panel, and ask for a book, such as "A calm book for tonight". The panel shows "Searching the catalog" while the model calls `search_books`, then answers from the books the tool returned. `npm run dev` runs the same app in development mode.

To try it, use a desktop browser with AI Wallet installed and one account connected, or choose Continue with OpenRouter in the connect window.

## The site key

Every site needs its [site key](https://github.com/tensorpass/aiconnect#the-site-key), which turns on the free answers, Sign in with TensorPass, the listing in Explore and the TensorPass connector for Claude and ChatGPT. Create it once you signed in to TensorPass in the browser the command opens, and put it in `.env.local`:

```bash
npx @tensorpass/aiconnect site-key shop.example
```

```bash
NEXT_PUBLIC_TENSORPASS_SITE_KEY=tpk_...
```

Next.js inlines the key in the browser bundle at build time, so run `npm run build` again after you add it. Without a key the example still runs: the panel answers through AI Wallet or OpenRouter, and the browser's console warns that the key is missing.

## Where `'use client'` goes

`app/BookChat.tsx` is the only client component. It builds the `AiConnect` client, wraps the panel in `AiConnectProvider` and renders `AiChatPanel`. The provider holds React state and reaches the visitor's wallet, and the panel's `McpToolSource` calls the tools from the browser, so both need the client. The layout and the page stay server components: the page lists the catalog in the server's HTML and renders `<BookChat />` where the chat belongs.

The server renders `BookChat` too, as Next.js renders every client component. A client built there sends nothing and stays in the `checking` state, and the panel builds its `McpToolSource` from `mcp="/api/mcp"` only once a question needs it, in the browser.

## The MCP route

`app/api/mcp/route.ts` follows section 3 of the [`aiconnect-mcp-tools` skill](../../integrations/claude-code/skills/aiconnect-mcp-tools/SKILL.md):

1. It is served on the site's own origin, so the browser needs no CORS setup.
2. It is stateless. Each POST gets a new `McpServer` and a new `WebStandardStreamableHTTPServerTransport` with `sessionIdGenerator: undefined`, and the transport answers it with an event stream. GET and DELETE get 405.
3. Its one tool, `search_books`, reads published data, so it needs no login. Each visitor address gets 60 requests a minute, read from the `X-Real-IP` header that Vercel and nginx set, and the request body is capped at 16 KB. The counts live in the server's memory, which fits one process; a site that runs several copies keeps them in a shared store.
4. The tool is registered with `server.registerTool`, a zod input schema and `annotations: { readOnlyHint: true, openWorldHint: false }`.
5. Each result is checked with `checkToolResult` against the chat policy in `lib/chatPolicy.ts`, the same policy the panel takes as `guards`, before it leaves the server.

`npm test` calls the route's handler as the panel's `McpToolSource` would and checks the tool list, a search and the 405 answers, with no server running.

## Files

| File | What it does |
|---|---|
| `app/layout.tsx` | The root layout, a server component |
| `app/page.tsx` | The bookshop page, a server component that lists the catalog and renders the chat |
| `app/BookChat.tsx` | The client component: the `AiConnect` client, `AiConnectProvider` and `AiChatPanel` |
| `app/api/mcp/route.ts` | The stateless MCP server with the `search_books` tool, tested in `route.test.ts` |
| `lib/catalog.ts` | The five books and their search, tested in `catalog.test.ts` |
| `lib/chatPolicy.ts` | The instructions and the guard values shared by the panel and the route |
| `lib/rateLimit.mjs` | The limit per visitor address, copied from the `aiconnect-hardening` skill |

The [Next.js quickstart](https://tensorpass.app/docs/quickstart/nextjs) covers the connect button, the states and the TensorPass sign in, and the [MCP guide](https://tensorpass.app/docs/guides/mcp-tools) the design of the tools.
