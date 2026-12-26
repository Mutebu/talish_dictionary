import assert from 'node:assert/strict';
import { test } from 'node:test';
import { decide, estimate, RULES, uniqueTags } from '../src/shared/dialect.ts';
import { toLatin } from '../src/shared/translit.ts';
import * as aboszoda from '../pipeline/sources/aboszoda.ts';
import * as dict2013 from '../pipeline/sources/dict2013.ts';

test('attested beats source beats estimate', () => {
  assert.equal(decide('dəmardey', [{ area: 'centre', place: 'Asalem' }], true).basis, 'attested');
  assert.equal(decide('kardey', [], true).basis, 'source');
  assert.equal(decide('dəqınıstey', [], false).basis, 'estimated');
  assert.equal(decide('mol', [], false).basis, 'unknown');
  assert.deepEqual(uniqueTags([{ area: 'north' }, { area: 'north', place: 'Lerik' }]), [{ area: 'north', place: 'Lerik' }]);
});

test('sound rules hold on the tagged words', () => {
  const dict = dict2013.load('data/raw'), heads = new Set(dict.map((e) => e.cyr));
  const verb = (c: string) => /еј$/.test(c) && !c.includes(' ');
  const north = [...heads].filter(verb).map(toLatin);
  const asalem = [...new Set(aboszoda.load('data/raw', heads).flatMap((e) => e.segments.filter((s) => s.dialect?.place === 'Asalem').map((s) => s.cyr)))].filter(verb).map(toLatin);
  assert.ok(north.length > 1400 && asalem.length >= 35, `${north.length} ${asalem.length}`);
  const share = (ws: string[], id: string) => ws.filter((w) => RULES.find((r) => r.id === id)!.test.test(w)).length / ws.length;
  assert.equal(share(north, 'iste'), 0); assert.ok(share(asalem, 'iste') > 0.25);
  assert.ok(share(north, 'iyey') > 0.4); assert.ok(share(asalem, 'iyey') < 0.05);
  // No tagged Asalemi verb may be called Northern on sound alone, beyond the one known exception.
  assert.ok(asalem.filter((w) => estimate(w).tags[0]?.area === 'north').length <= 1);
});
