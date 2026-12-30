import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, hkdfSync, randomUUID } from 'node:crypto';
import { application } from '../lib/app.js';
import { processRecording } from '../handler.mjs';
import { replay, sample } from '../public/race/model.js';

const events = { EVENTS_KEY: randomUUID(), EVENTS_URL: 'https://timing.test' };
const recorded = (run) => ({ type: 'race.recorded', data: { run, splits: sample } });
function delivery(event, { age = 0, body = JSON.stringify(event.data), type = event.type } = {}) {
  const key = hkdfSync(
    'sha256',
    events.EVENTS_KEY,
    Buffer.alloc(0),
    'hostport-events/delivery-signing/v1',
    32
  );
  const stamp = Math.floor(Date.now() / 1000) - age;
  const mac = createHmac('sha256', key)
    .update([event.id, stamp, JSON.stringify(event.data)].join('.'))
    .digest('base64');
  return new Request('https://demo.test/events', {
    method: 'POST',
    headers: {
      'webhook-id': event.id,
      'webhook-timestamp': String(stamp),
      'webhook-signature': 'v1,' + mac,
      'ce-type': type,
      'ce-id': event.id,
      'content-type': 'application/json',
    },
    body,
  });
}
function pipeline() {
  const queue = [];
  async function send(url, options) {
    assert.equal(url, events.EVENTS_URL + '/events');
    assert.equal(options.headers.authorization, 'Bearer ' + events.EVENTS_KEY);
    assert.equal(options.redirect, 'error');
    queue.push(JSON.parse(options.body));
    return new Response(null, { status: 202 });
  }
  const service = (example) => application({ example, events, send });
  const frontend = service('race');
  const workers = [service('pace'), service('standings')];
  const snapshot = async () => (await frontend(new Request('https://demo.test/api/race'))).json();
  const record = (event) => processRecording(event, events, send);
  return { frontend, workers, queue, snapshot, record };
}

test('one recording goes through a function and two independent services, even when deliveries are retried', async () => {
  const { frontend, workers, queue, snapshot, record } = pipeline();
  assert.deepEqual(await snapshot(), replay);
  await record(recorded(17));
  const timing = queue.shift();
  assert.equal(timing.type, 'race.timed');
  await Promise.all(
    workers.map(async (app) => {
      assert.equal((await app(delivery(timing))).status, 204);
      assert.equal((await app(delivery(timing))).status, 204);
      for (const path of ['/', '/race/', '/api/race', '/api/stock', '/common.js'])
        assert.equal((await app(new Request('https://demo.test' + path))).status, 404);
    })
  );
  assert.deepEqual(queue.map((e) => e.type).sort(), ['race.pace', 'race.standings']);
  const [a, b] = queue;
  assert.equal((await frontend(delivery(b))).status, 204);
  assert.equal((await snapshot()).run, 0);
  assert.equal((await frontend(delivery(a))).status, 204);
  const final = await snapshot();
  assert.deepEqual(final, { ...replay, run: 17 });
  assert.deepEqual(
    final.standings.map((row) => row[0].runner),
    [1, 1, 0]
  );
  assert.equal(final.pace[2][0], 223);
  assert.equal(queue.length, 2);
});

test('a late result cannot overwrite or complete a newer race', async () => {
  const { frontend, workers, queue, snapshot, record } = pipeline();
  for (const run of [10, 11]) {
    await record(recorded(run));
    const input = queue.pop();
    for (const service of workers) await service(delivery(input));
  }
  for (const index of [0, 3, 1]) await frontend(delivery(queue[index]));
  assert.equal((await snapshot()).run, 0);
  for (const index of [2, 3, 0, 1]) await frontend(delivery(queue[index]));
  assert.equal((await snapshot()).run, 11);
  assert.equal(queue.length, 4);
});

test('invalid inputs never publish and signed deliveries are limited to the intended service', async () => {
  const { frontend, workers, queue, snapshot, record } = pipeline();
  for (const data of [
    null,
    { run: 0, splits: sample },
    { run: 3, splits: [[1]] },
    { run: 3, splits: [sample[0], sample[1], [1111, 1000, 900]] },
  ])
    assert.equal((await record({ type: 'race.recorded', data })).accepted, false);
  assert.equal((await record({ type: 'race.timed', data: recorded(1).data })).accepted, false);
  assert.equal(queue.length, 0);
  await record(recorded(8));
  const input = queue.shift();
  for (const app of [frontend, ...workers]) {
    const unsigned = new Request('https://demo.test/events', { method: 'POST', body: '{}' });
    assert.equal((await app(unsigned)).status, 401);
    assert.equal((await app(delivery(input, { age: 310 }))).status, 401);
    assert.equal((await app(delivery(input, { body: '{}' }))).status, 401);
    assert.equal((await app(delivery(input, { type: 'race.pace' }))).status, 400);
    assert.equal((await app(delivery(input, { body: 'x'.repeat(1025) }))).status, 413);
  }
  assert.equal((await frontend(delivery(input))).status, 400);
  const unattached = application({ example: 'race' });
  assert.equal((await unattached(delivery(input))).status, 503);
  assert.equal(queue.length, 0);
  assert.deepEqual(await snapshot(), replay);
});

test('a failed publish can be retried with the same id', async () => {
  const ids = [];
  const service = application({
    example: 'pace',
    events,
    send: async (_, options) => {
      ids.push(JSON.parse(options.body).id);
      return new Response(null, { status: ids.length === 1 ? 503 : 202 });
    },
  });
  const timed = { type: 'race.timed', id: 'race.timed-8', data: recorded(8).data };
  await assert.rejects(service(delivery(timed)), /503/);
  assert.equal((await service(delivery(timed))).status, 204);
  assert.deepEqual(ids, ['race.pace-8', 'race.pace-8']);
});
