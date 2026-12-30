import test from 'node:test';
import assert from 'node:assert/strict';
import { application } from '../lib/app.js';
import { change, newOrder } from '../public/returns/order.js';
import { databaseInventory } from '../lib/exchanges.js';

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

test('the public app can read stock but cannot write orders or query the database per request', async () => {
  let queries = 0;
  const stock = newOrder().stock;
  const inventory = await databaseInventory({
    async query() {
      queries++;
      return { rows: Object.entries(stock).map(([size, quantity]) => ({ size, quantity })) };
    },
  });
  const app = application({ example: 'returns', inventory });
  const initial = queries;
  for (let i = 0; i < 100; i++) {
    for (const path of ['order', 'stock']) {
      const request = new Request('https://example.test/api/' + path, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-demo-order': crypto.randomUUID() },
        body: JSON.stringify(exchange),
      });
      assert.equal((await app(request)).status, 405);
    }
    const response = await app(new Request('https://example.test/api/stock'));
    assert.deepEqual(await response.json(), stock);
  }
  assert.equal(queries, initial);
  const waiting = application({ example: 'returns', inventory: null });
  assert.equal((await waiting(new Request('https://example.test/api/stock'))).status, 503);
});

test(
  'PostgreSQL stock contains one row per size across restarts',
  { skip: !process.env.TEST_DATABASE_URL },
  async () => {
    const { Pool } = await import('pg');
    const pool = new Pool({ connectionString: process.env.TEST_DATABASE_URL });
    try {
      assert.deepEqual(await databaseInventory(pool), newOrder().stock);
      assert.deepEqual(await databaseInventory(pool), newOrder().stock);
      assert.equal((await pool.query('SELECT * FROM demo_stock')).rowCount, 5);
    } finally {
      await pool.end();
    }
  }
);
