import { day, time, interval } from '../public/charge/planner.js';

export function overnight(data, start, end) {
  const slots = data
    .map((d) => ({ at: Date.parse(d.time_start), price: d.SEK_per_kWh }))
    .filter(
      (d) =>
        Number.isFinite(d.at) &&
        ((day(d.at) === start && time(d.at) >= '18:00') || (day(d.at) === end && time(d.at) <= '10:00'))
    )
    .sort((a, b) => a.at - b.at);
  if (
    !slots.length ||
    time(slots[0].at) !== '18:00' ||
    time(slots.at(-1).at) !== '10:00' ||
    slots.some((s, i) => !Number.isFinite(s.price) || (i > 0 && s.at - slots[i - 1].at !== interval))
  ) {
    throw new Error('Missing or inconsistent prices');
  }
  return { prices: slots, sample: false };
}

async function getDay(date, zone, request) {
  const path = date.slice(0, 4) + '/' + date.slice(5) + '_' + zone + '.json';
  const res = await request('https://www.elprisetjustnu.se/api/v1/prices/' + path, {
    signal: AbortSignal.timeout(4500),
    redirect: 'error',
  });
  if (!res.ok) throw new Error('Prices unavailable');
  const data = await res.json();
  if (!Array.isArray(data)) throw new Error('Invalid response');
  return data;
}

export async function publishedNight(zone, now = Date.now(), request = fetch) {
  if (!/^SE[1-4]$/.test(zone)) throw new Error('Unknown zone');
  const today = day(now);
  const noon = Date.parse(today + 'T12:00:00Z');
  const tomorrow = day(noon + 86400000);
  const yesterday = day(noon - 86400000);
  const current = await getDay(today, zone, request);
  if (time(now) >= '13:00') {
    try {
      return overnight(current.concat(await getDay(tomorrow, zone, request)), today, tomorrow);
    } catch {
      /* Tomorrow's prices may not be published yet. */
    }
  }
  return overnight((await getDay(yesterday, zone, request)).concat(current), yesterday, today);
}

const cache = new Map();
export function pricesFor(zone) {
  if (!/^SE[1-4]$/.test(zone)) throw new Error('Unknown zone');
  const now = Date.now();
  let hit = cache.get(zone);
  if (!hit || hit.expires < now) {
    hit = { expires: now + 600000, result: publishedNight(zone) };
    cache.set(zone, hit);
    hit.result.catch(() => {
      hit.expires = Date.now() + 30000;
    });
  }
  return hit.result;
}
