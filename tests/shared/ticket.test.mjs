// A ticket's link: what the QR code holds, and how it is read back.

import test from 'node:test';
import assert from 'node:assert/strict';
import { ticketLink, ticketParts } from '../../shared/lib/ticket.js';

test('a ticket link carries the code and its check, and reads back from a link or the bare token', () => {
  const link = ticketLink('https://example.org/app/', 'ABCD2345.k7m2pq');
  assert.equal(link, 'https://example.org/app/#/gate?t=ABCD2345.k7m2pq');
  assert.deepEqual(ticketParts(link), { code: 'ABCD2345', check: 'k7m2pq', token: 'ABCD2345.k7m2pq' });
  assert.deepEqual(ticketParts('ABCD2345.k7m2pq'), ticketParts(link));
  assert.equal(ticketParts(`${link}&event=SEV-1`).code, 'ABCD2345');
  // Anything else is no ticket: a bare code, a wrong shape, another page's link.
  for (const text of ['', 'ABCD2345', 'ABCD2345.', 'abcd2345.k7m2pq', 'ABCD2345.K7M2PQ', 'https://example.org/?q=ABCD2345.k7m2pq', 'xABCD2345.k7m2pq']) assert.equal(ticketParts(text), null, text);
});
