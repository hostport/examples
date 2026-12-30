import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { application } from '../lib/app.js';
import { change, newOrder } from '../public/returns/order.js';
import { memoryOrders, databaseOrders } from '../lib/exchanges.js';

const exchange = { kind: 'exchange', reason: 'small', size: 'L' };
test('reserve the last jacket once, restock the original once and dispatch in order', () => {
  const order = newOrder();
  for (const size of ['XS', 'XXL', 'M', 'constructor'])
    assert.equal(change(order, { ...exchange, size }), null);
  assert.equal(change(order, { ...exchange, reason: 'other' }), null);
  const reserved = change(order, exchange);
  assert.equal(order.stock.L, 1);
  assert.equal(reserved.stock.L, 0);
  assert.equal(change(reserved, exchange), null);
  assert.equal(change(reserved, { kind: 'ship' }), null);
  const received = change(reserved, { kind: 'receive' });
  assert.equal(received.stock.M, 1);
  assert.equal(change(received, { kind: 'receive' }), null);
  assert.equal(change(received, { kind: 'ship' }).stage, 3);
});

async function isolation(orders) {
  const token = randomUUID();
  const attempts = await Promise.all([orders(token, exchange), orders(token, exchange)]);
  assert.equal(attempts.filter(Boolean).length, 1);
  assert.equal((await orders(token, { kind: 'view' })).stock.L, 0);
  assert.equal((await orders(randomUUID(), { kind: 'view' })).stock.L, 1);
}

test('multiple sessions and duplicate submissions', () => isolation(memoryOrders()));
test('PostgreSQL orders use the same isolation rules', { skip: !process.env.TEST_DATABASE_URL }, async () => {
  const { Pool } = await import('pg');
  const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
  try {
    await isolation(await databaseOrders(pool));
  } finally {
    await pool.end();
  }
});

test('the HTTP handler checks tokens and reports stale transitions', async () => {
  const request = (id, body) =>
    new Request('https://example.test/api/order', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-demo-order': id },
      body: JSON.stringify(body),
    });
  const app = application({ example: 'returns' }),
    token = randomUUID();
  assert.equal((await app(request('invalid', exchange))).status, 400);
  assert.equal((await app(request(token, exchange))).status, 200);
  const conflict = await app(request(token, exchange));
  assert.equal(conflict.status, 409);
  assert.equal((await conflict.json()).stage, 1);
  const boot = application({ example: 'returns', orders: null });
  assert.equal((await boot(request(token, exchange))).status, 503);
});
