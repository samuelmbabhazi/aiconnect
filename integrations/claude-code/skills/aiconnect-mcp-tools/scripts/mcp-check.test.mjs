// The check of an MCP server, run as a site owner runs it, against a server whose one tool refuses every call: a
// sample call and a call of a calls file that names no "expect" read as not tested, and a call that expects the error
// passes.

import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('./mcp-check.mjs', import.meta.url));

const TOOL = {
  name: 'list_events',
  description: 'Lists the events that take place on the day the visitor names.',
  annotations: { readOnlyHint: true },
  inputSchema: {
    type: 'object',
    properties: { day: { type: 'string', format: 'date', maxLength: 10, description: 'The day, as 2027-01-15' } },
    required: ['day'],
  },
};

const RESULTS = {
  'tools/list': { tools: [TOOL] },
  'tools/call': { content: [{ type: 'text', text: 'day is not a date' }], isError: true },
};

// Runs the check with `options` against a server that answers every call with the error above.
async function check(t, options = []) {
  const server = createServer(async (request, response) => {
    const { id, method } = JSON.parse((await request.toArray()).join(''));
    response.setHeader('Content-Type', 'application/json');
    response.end(JSON.stringify({ jsonrpc: '2.0', id, result: RESULTS[method] ?? {} }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  return new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT, '--url', url, ...options], (error, output) => {
      resolve({ code: error?.code ?? 0, stdout: output });
    });
  });
}

// Writes `calls` to a calls file in a folder of its own, removed after the test.
async function callsFile(t, calls) {
  const folder = await mkdtemp(join(tmpdir(), 'mcp-check-'));
  t.after(() => rm(folder, { recursive: true, force: true }));
  const file = join(folder, 'calls.json');
  await writeFile(file, JSON.stringify(calls));
  return file;
}

test('a tool that refuses the sample arguments reads as not tested, and the check asks for --calls', async (t) => {
  const { code, stdout } = await check(t);
  assert.match(stdout, /^NOT TESTED {2}list_events .*\n.*day is not a date\n.*pass --calls/m);
  assert.equal(code, 1);
});

test('a call of a calls file that names no expect and gets an error reads as not tested', async (t) => {
  const { code, stdout } = await check(t, ['--calls', await callsFile(t, [
    { tool: 'list_events', args: { day: '2027-01-15' } },
    { tool: 'list_events', args: { day: 'soon' }, expect: 'error' },
  ])]);
  assert.match(stdout, /^NOT TESTED {2}list_events {"day":"2027-01-15"}/m);
  assert.match(stdout, /^PASS {2}list_events {"day":"soon"}/m);
  assert.equal(code, 1);
});
