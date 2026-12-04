import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  collectionIsOpen, localDate, normalizeSearch, priceToCents,
  resolveLocale, reviewAverage, validateCutoff, validateMealDate, validateReview,
} from '../../packages/contracts/src/index.ts';

test('prezzi in centesimi, senza arrotondamenti o separatori delle migliaia', () => {
  assert.equal(priceToCents('9,50'), 950);
  assert.equal(priceToCents('8.0'), 800);
  assert.equal(priceToCents('0'), 0);
  assert.equal(priceToCents('9,50') + priceToCents('8') + priceToCents('10'), 2750);
  for (const value of ['', '-1', '1.234', '1,234.50', 'NaN', 'Infinity', '1e3', '9007199254740991']) {
    assert.throws(() => priceToCents(value), { message: 'INVALID_PRICE' });
  }
});

test('scadenza esclusiva e data civile italiana in estate e inverno', () => {
  const cutoff = '2026-12-07T17:00:00.000Z';
  assert.equal(collectionIsOpen(cutoff, Date.parse(cutoff) - 1), true);
  assert.equal(collectionIsOpen(cutoff, Date.parse(cutoff)), false);
  assert.equal(collectionIsOpen(cutoff, Date.parse(cutoff) + 1), false);
  assert.equal(localDate(Date.parse('2026-07-01T22:30:00Z')), '2026-07-02');
  assert.equal(localDate(Date.parse('2026-12-01T23:30:00Z')), '2026-12-02');
  assert.equal(validateCutoff(cutoff, '2026-12-08', Date.parse('2026-12-06T12:00:00Z')), cutoff);
  assert.throws(() => validateCutoff(cutoff, '2026-12-08', Date.parse(cutoff)));
  assert.throws(() => validateCutoff('2026-12-08T23:00:00Z', '2026-12-08', Date.parse(cutoff)));
  assert.throws(() => validateMealDate('2026-02-30'));
  assert.throws(() => validateCutoff('2026-02-30T12:00:00Z', '2026-03-05', 0));
  assert.throws(() => validateCutoff('2026-12-07T24:00:00Z', '2026-12-08', 0));
});

test('recensione con nota e stelle atomiche; media pesata sui singoli voti', () => {
  assert.deepEqual(validateReview(4, ' Buona pizza '), { stars: 4, note: 'Buona pizza' });
  for (const stars of [0, 6, 2.5, '4']) assert.throws(() => validateReview(stars, 'Nota'));
  assert.throws(() => validateReview(4, '  '));
  assert.throws(() => validateReview(4, 'x'.repeat(1001)));
  assert.equal(reviewAverage([{ stars: 5 }, { stars: 5 }, { stars: 2 }]), 4);
  assert.equal(reviewAverage([]), null);
});

test('lingue regionali, fallback e ricerca con apostrofi e accenti', () => {
  assert.equal(resolveLocale(['de-CH', 'it']), 'de');
  assert.equal(resolveLocale(['fr-CA']), 'fr');
  assert.equal(resolveLocale(['ja-JP']), 'en');
  assert.equal(normalizeSearch(' L’Aquila '), 'laquila');
  assert.equal(normalizeSearch('Forlì'), 'forli');
});
