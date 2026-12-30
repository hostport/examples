import test from 'node:test';
import assert from 'node:assert/strict';
import { day, time, interval, plan, sampleNight } from '../public/charge/planner.js';
import { publishedNight, overnight } from '../lib/prices.js';

test('a partial last quarter uses actual kWh, including negative spot prices', () => {
  const prices = sampleNight('SE3').prices.map((p, i) => ({ ...p, price: [4, 3, -2, 1, -7][i] ?? 4 }));
  const result = plan(prices, '19:00', 1.25, 4);
  assert.equal(result.cost, -1.75);
  assert.equal(result.immediate, 4.75);
  assert.equal(time(result.start), '18:30');
  assert.equal(time(result.finish), '18:49');
  assert.equal(plan(prices, '19:00', 4, 4).index, 0);
  assert.equal(plan(prices, '19:00', 4.01, 4), null);
  assert.equal(plan(prices, '19:00', 0, 4), null);
});

test('an overnight plan stays before departure in every region', () => {
  for (const area of ['SE1', 'SE2', 'SE3', 'SE4']) {
    const { prices } = sampleNight(area);
    const result = plan(prices, '07:00', 33, 11);
    assert.ok(result.cost < result.immediate);
    assert.ok(result.finish <= prices[result.cutoff].at);
    assert.equal(result.finish - result.start, 3 * 3600000);
  }
});

function data(from, count) {
  return Array.from({ length: count }, (_, i) => ({
    time_start: new Date(Date.parse(from) + i * interval).toISOString(),
    SEK_per_kWh: i / 100,
  }));
}
test('winter and summer transitions keep the elapsed charging time intact', () => {
  for (const [stamp, length] of [
    ['2026-03-28T17:00Z', 61],
    ['2026-10-24T16:00Z', 69],
  ]) {
    const list = data(stamp, length);
    const start = day(Date.parse(stamp)),
      end = day(Date.parse(list.at(-1).time_start));
    const { prices } = overnight(list, start, end);
    assert.equal(prices.length, length);
    assert.equal(plan(prices, '07:00', 33, 11).length, 12);
    assert.throws(() => overnight(list.toSpliced(14, 1), start, end));
  }
});

test('use the previous night if tomorrow has not been published', async () => {
  const input = data('2026-01-19T23:00Z', 192);
  const api = async (url) => {
    if (url.endsWith('01-20_SE3.json')) return Response.json(input.slice(0, 96));
    if (url.endsWith('01-21_SE3.json')) return Response.json(input.slice(96));
    return new Response(null, { status: 404 });
  };
  const market = await publishedNight('SE3', Date.parse('2026-01-21T16:00Z'), api);
  assert.equal(market.sample, false);
  assert.equal(day(market.prices[0].at), '2026-01-20');
  assert.equal(market.prices.length, 65);
  await assert.rejects(publishedNight('unknown', Date.now(), api));
});
