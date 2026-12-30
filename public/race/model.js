export const runners = [
  { bib: 42, name: 'Alva Berg' },
  { bib: 17, name: 'Liv Ek' },
  { bib: 86, name: 'Ida Holm' },
];
export const distances = [5, 10, 15];
export const sample = [
  [1132, 2271, 3388],
  [1116, 2266, 3405],
  [1123, 2284, 3419],
];

export function clock(seconds) {
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

export function standings(splits) {
  return distances.map((_, index) =>
    runners
      .map((_, runner) => ({ runner, time: splits[runner][index] }))
      .sort((a, b) => a.time - b.time || a.runner - b.runner)
  );
}

export function pace(splits) {
  return distances.map((km, index) =>
    splits.map((times) =>
      Math.round((times[index] - (times[index - 1] ?? 0)) / (km - (distances[index - 1] ?? 0)))
    )
  );
}

export const replay = { run: 0, standings: standings(sample), pace: pace(sample) };
