import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estimate, total } from '../public/quote/estimate.js';

test('painting enquiries give the same itemised quote in either language', () => {
  const en = estimate(
    'Repaint 42 m² of walls in the living room.\nPaint 18 m² of ceiling.\nInclude 2 interior doors.'
  );
  const sv = estimate('Måla om 42 m² väggar i vardagsrummet.\nMåla taket på 18 m².\nTa med 2 innerdörrar.');
  assert.deepEqual(en, sv);
  assert.deepEqual(
    en.rows.map((r) => r.id),
    ['walls', 'ceiling', 'doors']
  );
  assert.equal(total(en.rows), 10640);
  en.rows[0].rate = 100;
  assert.equal(total(en.rows), 8750);
  assert.equal(estimate('42 kvm väggar').rows[0].rate, 145);
});

test('missing quantities, unrelated jobs and ambiguous amounts stay out of the total', () => {
  const { rows, skipped } = estimate(
    'Only 10 m of trim\nCeiling\nFix 15 windows\n20 or 30 m² walls\nNo doors 2\n-7 doors\n2.5 doors'
  );
  assert.equal(skipped, 6);
  assert.equal(total(rows), 700);
  assert.equal(estimate('paint 5 m2 of walls').rows[0].amount, 5);
});
