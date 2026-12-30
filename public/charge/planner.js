export const interval = 15 * 60 * 1000;
const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Stockholm',
  hour: '2-digit',
  minute: '2-digit',
});
export const time = (stamp) => clock.format(stamp);
export const day = (stamp) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Stockholm' }).format(stamp);

export function sampleNight(zone) {
  const shape = [
    1.32, 1.08, 0.88, 0.76, 0.58, 0.54, 0.39, 0.33, 0.32, 0.28, 0.4, 0.68, 0.92, 1.07, 1.25, 1.15, 1.07,
  ];
  const prices = Array.from({ length: 65 }, (_, i) => ({
    at: Date.UTC(2026, 0, 20, 17) + i * interval,
    price: shape[Math.floor(i / 4)] * [0, 0.62, 0.75, 1, 1.16][zone.at(-1)] + 0.065 * Math.cos(i * 0.9),
  }));
  return { prices, sample: true };
}

// Start on a published quarter hour and stop as soon as the target is met.
// A partial final interval only incurs the energy it actually supplies.
export function plan(prices, until, energy, kw) {
  if (!Number.isFinite(energy) || energy <= 0 || !Number.isFinite(kw) || kw <= 0) return null;
  const cutoff = prices.findIndex((slot) => time(slot.at) === until);
  const length = Math.ceil((energy * 4) / kw);
  if (cutoff < length) return null;
  const cost = (first) => {
    let sum = 0;
    for (let j = 0; j < length; j++) {
      sum += Math.min(kw / 4, energy - (j * kw) / 4) * prices[first + j].price;
    }
    return sum;
  };
  const immediate = cost(0);
  let best = immediate,
    index = 0;
  for (let i = 1; i <= cutoff - length; i++) {
    const candidate = cost(i);
    if (candidate < best) {
      best = candidate;
      index = i;
    }
  }
  return {
    index,
    length,
    cost: best,
    immediate,
    energy,
    cutoff,
    start: prices[index].at,
    finish: prices[index].at + Math.ceil((energy * 60) / kw) * 60000,
  };
}
