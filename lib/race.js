import { createHmac, hkdfSync, timingSafeEqual } from 'node:crypto';
import { standings, pace, replay, runners, distances } from '../public/race/model.js';
import { publish, validRun, validTiming } from './timing.js';

function verified(key, headers, body) {
  const id = headers.get('webhook-id');
  const stamp = headers.get('webhook-timestamp');
  if (!id || id.length > 80 || !/^\d{10}$/.test(stamp) || Math.abs(Date.now() / 1000 - Number(stamp)) > 300)
    return false;
  const mac = createHmac('sha256', key)
    .update(id + '.' + stamp + '.')
    .update(body)
    .digest('base64');
  const expected = Buffer.from('v1,' + mac);
  return (headers.get('webhook-signature') ?? '').split(' ').some((value) => {
    const given = Buffer.from(value);
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
}

function validResult(kind, rows) {
  return (
    Array.isArray(rows) &&
    rows.length === distances.length &&
    rows.every((row) => {
      if (!Array.isArray(row) || row.length !== runners.length) return false;
      if (kind === 'pace') return row.every((v) => Number.isInteger(v) && v >= 120 && v <= 720);
      return (
        row.every(
          (item, index) =>
            Number.isInteger(item?.runner) &&
            runners[item.runner] &&
            Number.isInteger(item.time) &&
            item.time > 0 &&
            item.time <= 10800 &&
            (!index || item.time >= row[index - 1].time)
        ) && new Set(row.map((v) => v.runner)).size === runners.length
      );
    })
  );
}

export function raceService(name, events = {}, send = fetch) {
  const key =
    events.EVENTS_KEY &&
    hkdfSync('sha256', events.EVENTS_KEY, Buffer.alloc(0), 'hostport-events/delivery-signing/v1', 32);
  let current = replay;
  let pending = { run: 0 };
  let processed = 0;

  async function receive(request) {
    if (!key) return 503;
    const body = Buffer.from(await request.arrayBuffer());
    if (body.length > 1024) return 413;
    const headers = request.headers;
    if (!verified(key, headers, body)) return 401;
    let data;
    try {
      data = JSON.parse(body);
    } catch {
      return 400;
    }
    const type = headers.get('ce-type');
    if (!validRun(data?.run) || headers.get('webhook-id') !== type + '-' + data.run) return 400;
    const { run } = data;
    if (name === 'race') {
      if (type !== 'race.pace' && type !== 'race.standings') return 400;
      const kind = type.slice(5);
      if (!validResult(kind, data.rows)) return 400;
      if (run <= current.run || run < pending.run) return 204;
      if (run > pending.run) pending = { run };
      pending[kind] ??= data.rows;
      if (pending.standings && pending.pace) current = pending;
    } else {
      if (type !== 'race.timed' || !validTiming(data)) return 400;
      if (run <= processed) return 204;
      const rows = name === 'standings' ? standings(data.splits) : pace(data.splits);
      await publish(events, 'race.' + name, { run, rows }, send);
      processed = Math.max(run, processed);
    }
    return 204;
  }
  return { receive, snapshot: () => current };
}
