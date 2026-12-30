import { distances, runners } from '../public/race/model.js';

export function validRun(run) {
  return Number.isSafeInteger(run) && run > 0;
}

export function validTiming(data) {
  return (
    validRun(data?.run) &&
    Array.isArray(data.splits) &&
    data.splits.length === runners.length &&
    data.splits.every(
      (times) =>
        Array.isArray(times) &&
        times.length === distances.length &&
        times.every((time, i) => {
          if (!Number.isInteger(time)) return false;
          const elapsed = time - (times[i - 1] ?? 0);
          return elapsed >= 600 && elapsed <= 3600;
        })
    )
  );
}

export async function publish({ EVENTS_URL, EVENTS_KEY }, type, data, send = fetch) {
  if (!EVENTS_URL || !EVENTS_KEY) throw new Error('Missing Events attachment');
  const response = await send(EVENTS_URL.replace(/\/$/, '') + '/events', {
    method: 'POST',
    redirect: 'error',
    headers: { authorization: 'Bearer ' + EVENTS_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ id: type + '-' + data.run, key: String(data.run), type, data }),
    signal: AbortSignal.timeout(3500),
  });
  if (!response.ok) throw new Error('Events returned ' + response.status);
  await response.body?.cancel();
}
