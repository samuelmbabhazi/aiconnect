// The rate limit template behind a proxy: it counts a request under the address the proxy wrote, so a header the
// request carried as it came leaves the count where it was.

import assert from 'node:assert/strict';
import test from 'node:test';
import { createRateLimit, visitorAddress } from './rateLimit.mjs';

test('a request carrying its own X-Real-IP behind a proxy that does not set it gets no new rate limit bucket', () => {
  const take = createRateLimit({ limit: 3, windowMs: 60_000 });
  // Caddy writes the visitor's address in X-Forwarded-For over the value the request carried, and nginx with
  // $proxy_add_x_forwarded_for adds it after that value. Both pass X-Real-IP on as the request sent it.
  const requests = [
    { 'x-real-ip': '10.0.0.1', 'x-forwarded-for': '203.0.113.7' },
    { 'x-real-ip': '10.0.0.2', 'x-forwarded-for': '203.0.113.7' },
    { 'x-real-ip': '10.0.0.3', 'x-forwarded-for': '10.0.0.3, 203.0.113.7' },
    { 'x-real-ip': '10.0.0.4', 'x-forwarded-for': '10.0.0.4,203.0.113.7' },
  ];
  const answers = requests.map((headers) => take(visitorAddress(new globalThis.Headers(headers)), 1_000));
  assert.deepEqual(answers.map((answer) => answer.ok), [true, true, true, false]);
});
