import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  collectionIsOpen, localDate, normalizeSearch, priceToCents,
  resolveLocale, reviewAverage, validateCutoff, validateMealDate, validateReview, venueNameFromLink,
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

test('il nome del locale si ricava dal link di Just Eat, Deliveroo e Glovo', () => {
  const cases: Record<string, string> = {
    'https://www.justeat.it/restaurants-pizzeria-pizzo-la-spezia/menu': 'Pizzeria Pizzo La Spezia',
    'https://justeat.it/restaurants-pizzeriaitalia': 'Pizzeriaitalia',
    'https://www.just-eat.co.uk/restaurants-good-pizza-stoke-newington/menu?utm=x#cat': 'Good Pizza Stoke Newington',
    'https://www.just-eat.ch/en/menu/pyramide-restaurant-pizza': 'Pyramide Restaurant Pizza',
    'https://deliveroo.it/it/menu/milano/sesto-san-giovanni/ristorante-pizzeria-san-michele': 'Ristorante Pizzeria San Michele',
    'https://deliveroo.co.uk/menu/belfast/queens-quarter/the-pizza-co': 'The Pizza Co',
    'https://deliveroo.be/en/menu/leuven/leuven-oost/pizza-service-leuven/?geohash=u09': 'Pizza Service Leuven',
    'https://glovoapp.com/it/it/milano/stores/la-botte-ristorante-pizzeria-mil': 'La Botte Ristorante Pizzeria',
    'https://glovoapp.com/it/en/milan/ristorante-pizzeria-del-ponte-mil/': 'Ristorante Pizzeria Del Ponte',
    'https://glovoapp.com/es/it/madrid/pizzeria-vesuvio/': 'Pizzeria Vesuvio',
    'https://glovoapp.com/it/it/roma/stores/caff%C3%A8-roma': 'Caffè Roma',
  };
  for (const [url, name] of Object.entries(cases)) assert.equal(venueNameFromLink(url), name, url);
});

test('un link non riconosciuto non dà alcun nome', () => {
  for (const url of ['', 'non un link', 'https://www.trattoriadamario.it/menu', 'https://www.justeat.it/area/00100-roma', 'https://deliveroo.it/it/restaurants/milano/duomo', 'https://deliveroo.co.uk/brands/pizza-union', 'https://glovoapp.com/it/it/milano/categories/restaurants_1', 'https://glovoapp.com/es/en/madrid/restaurants_1/pizza_34701/', 'https://glovoapp.com/it/it/milano/', 'https://justeat.it.example.com/restaurants-finto/menu', 'https://glovoapp.com/it/it/roma/stores/%E0%A4%A']) {
    assert.equal(venueNameFromLink(url), '', url);
  }
});
