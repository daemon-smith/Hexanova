import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { filterChallenges, filterEvents, formatPrize } from '../frontend/src/lib/catalog.js';

const catalog = JSON.parse(readFileSync(new URL('../data/catalog.json', import.meta.url)));

test('search matches roles and companies, ignoring case and surrounding whitespace', () => {
  assert.equal(filterChallenges(catalog.challenges, '  kORapay ')[0].id, 1);
  assert.equal(filterChallenges(catalog.challenges, 'frontend')[0].id, 2);
  assert.equal(filterChallenges(catalog.challenges, 'Bachelor')[0].id, 1);
  assert.equal(filterChallenges(catalog.challenges, '').length, 2);
  assert.equal(filterChallenges(catalog.challenges, 'unmatched').length, 0);
});

test('event filters only show the selected category', () => {
  for (const category of ['Hackathons', 'Events', 'Webinars']) {
    const result = filterEvents(catalog.events, category);
    assert.equal(result.length, catalog.events.filter((event) => event.category === category).length);
    assert.ok(result.every((event) => event.category === category));
  }
  assert.equal(filterEvents(catalog.events, 'All').length, 6);
});

test('MMK prizes use the number grouping from the reference', () => {
  assert.equal(formatPrize(300000), '3,00,000');
  assert.equal(formatPrize(800000), '8,00,000');
});
