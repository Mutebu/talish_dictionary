import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bridge } from '../pipeline/bridge.ts';
import { merge, type Inputs } from '../pipeline/merge.ts';
import { parseEntry } from '../pipeline/sources/aboszoda.ts';

const same = (w: string) => w;
const base = (): Inputs => ({ dict: [], verbs: new Map(), foreign: [], wiki: [], wikiTr: [], defs: [], bridge: new Bridge([], 'data/raw') });

test('a tagged word whose only match is Azerbaijani is kept, with its dialect', () => {
  const [w] = merge({ ...base(), foreign: [parseEntry('az', 'ağcıgır', 'и. астр. кәшкәшон (әсалыми ләһҹәдә). ', same)] }).filter((x) => x.lat === 'kəşkəşon');
  assert.equal(w.tr.az.length, 1); assert.equal(w.dialect.basis, 'attested'); assert.equal(w.dialect.tags[0].place, 'Asalem');
});
test('verbs do not take translations meant for nouns', () => {
  const dict = [{ cyr: 'вардеј', pos: ['verb' as const], domains: [], senses: [{ az: ['gətirmək'], examples: [] }], see: [] }];
  const [w] = merge({ ...base(), dict, foreign: [parseEntry('ru', 'ПРИНЕСТИ', 'сов. вардеј. ', same), parseEntry('ru', 'ПРИНОС', 'м. вардеј. ', same)] });
  assert.deepEqual(w.tr.ru.map((t) => t.t), ['принести']);
});
test('one ambiguous Russian clue is not enough for Turkish', () => {
  const [w] = merge({ ...base(), foreign: [parseEntry('ru', 'УТВЕРЖДАТЬ', 'несов. исрор кардеј. ', same), parseEntry('ru', 'НАСТАИВАТЬ', 'несов. исрор кардеј. ', same), parseEntry('en', 'insist', 'v исрор кардеј. ', same)] });
  assert.ok(!w.tr.tr.some((t) => t.via!.length < 2));
});
test('Turkish look-alikes with another meaning are refused', () => {
  const noun = (cyr: string, az: string) => ({ cyr, pos: ['noun' as const], domains: [], senses: [{ az: [az], examples: [] }], see: [] });
  const w = merge({ ...base(), dict: [noun('кырчәнә', 'qazmaq'), noun('дәәнышт', 'çimən'), noun('ризә', 'cızıq'), noun('китоб', 'kitab')] });
  const tr = (lat: string) => w.find((x) => x.lat === lat)!.tr.tr.map((t) => t.t);
  assert.deepEqual([tr('kırçənə'), tr('dəənışt'), tr('rizə')], [[], [], []]);   // crust ≠ dig, bather ≠ meadow, line ≠ Rize
  assert.deepEqual(tr('kitob'), ['kitap']);
});
