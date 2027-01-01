import test from 'node:test';
import assert from 'node:assert/strict';
import { frPart, frList } from '../js/names.js';

test('noms de variantes en français', () => {
  assert.equal(frPart('Najdorf Variation'), 'Variante Najdorf');
  assert.equal(frPart('Classical Variation'), 'Variante classique');
  assert.equal(frPart('Modern Defense'), 'Défense moderne');
  assert.equal(frPart('Closed System'), 'Système fermé');
  assert.equal(frPart('Exchange Variation'), 'Variante d’échange');
  assert.equal(frPart('Evans Gambit Declined'), 'Gambit Evans refusé');
  assert.equal(frPart('Open Variation'), 'Variante ouverte');
  assert.equal(frList('Main Line, Two Knights Defense'), 'Ligne principale, Défense des deux cavaliers');
  assert.equal(frPart('Giuoco Piano'), 'Giuoco piano');
  assert.equal(frPart('Closed'), 'Variante fermée');
});
