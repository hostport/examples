export const catalogue = [
  {
    id: 'walls',
    en: 'Walls',
    sv: 'Väggar',
    unit: 'm²',
    rate: 145,
    samples: [
      'repaint the walls',
      'wall area',
      'interior wall painting',
      'måla om väggarna',
      'väggyta',
      'väggar',
      'vägg',
    ],
  },
  {
    id: 'ceiling',
    en: 'Ceiling',
    sv: 'Innertak',
    unit: 'm²',
    rate: 165,
    samples: [
      'paint the ceiling',
      'ceiling',
      'ceilings',
      'ceiling area',
      'måla taket',
      'innertak',
      'tak',
      'takyta',
    ],
  },
  {
    id: 'doors',
    en: 'Interior doors',
    sv: 'Innerdörrar',
    unit: 'pcs',
    rate: 790,
    samples: [
      'interior doors',
      'paint a door',
      'door panels',
      'dörr',
      'dörrarna',
      'måla innerdörrar',
      'dörrar',
    ],
  },
  {
    id: 'trim',
    en: 'Skirting boards',
    sv: 'Golvlister',
    unit: 'm',
    rate: 70,
    samples: ['skirting boards', 'baseboard', 'wood trim', 'golvsocklar', 'lister', 'golvlister', 'sockel'],
  },
];

// A nearest-neighbour classifier over character trigrams. Keep the vocabulary
// local to this trade and abstain when two classes score about the same.
function features(text) {
  const tokens = new Set();
  for (const word of text.toLowerCase().match(/\p{L}{3,}/gu) ?? []) {
    const padded = ' ' + word + ' ';
    for (let i = 0; i < word.length; i++) tokens.add(padded.slice(i, i + 3));
  }
  return tokens;
}

const training = catalogue.map((item) => item.samples.map(features));
function classify(line) {
  const input = features(line);
  const scores = training
    .map((samples, i) => {
      const score = Math.max(
        ...samples.map((set) => {
          let overlap = 0;
          for (const gram of set) if (input.has(gram)) overlap++;
          return overlap / Math.sqrt(set.size * input.size || 1);
        })
      );
      return { item: catalogue[i], score };
    })
    .sort((a, b) => b.score - a.score);
  if (scores[0].score >= 0.39 && scores[0].score - scores[1].score >= 0.1) return scores[0].item;
}

export function estimate(text) {
  const lines = text
    .trim()
    .split(/\n|;|,(?=\s+\d+\s+(?:doors|innerdörrar))|\s+(?:and|och)\s+/i)
    .filter((line) => line.trim());
  const rows = [];
  for (const line of lines) {
    if (/\b(no|not|exclude|skip|inte|ej|inga|utan)\b/i.test(line)) continue;
    const job = classify(line);
    const plain = line.toLowerCase().replace(/m2\b/g, 'm²');
    const amounts = plain.match(/-?\d+(?:[.,]\d+)?/g) ?? [];
    const amount = Number(amounts[0]?.replace(',', '.'));
    if (!job || amounts.length !== 1 || !Number.isInteger(amount) || amount < 1 || amount > 999) continue;
    if (job.unit === 'm²' && !/m²|sqm|sq\.? ?m|kvm|square met|kvadratmet/i.test(plain)) continue;
    if (job.unit !== 'm²' && /m²|sqm|kvm/.test(plain)) continue;
    rows.push({ ...job, amount });
  }
  return { rows, skipped: lines.length - rows.length };
}

export function total(rows) {
  return rows.reduce((sum, { rate, amount }) => sum + rate * amount, 0);
}
