import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, readFileSync } from 'node:fs';
import { distance, Engine } from '../src/search/engine.ts';

const built = existsSync('public/data/index.json');
const read = (f: string) => JSON.parse(readFileSync(`public/data/${f}`, 'utf8'));
const e = built ? new Engine(read('index.json'), read('forms.json')) : null!;
const top = (q: string, n = 1) => e.search(q, 12).slice(0, n).map((r) => r.row[0]);

test('edit distance', () => {
  assert.equal(distance('zivon', 'zivon', 2), 0); assert.equal(distance('zivon', 'zvion', 2), 1); assert.equal(distance('kitob', 'kitab', 1), 1); assert.equal(distance('ov', 'zivon', 2), 3);
});
test('known words by Cyrillic, Latin and plain keyboard', { skip: !built }, () => {
  for (const [want, ...qs] of [['zıvon', 'зывон', 'zıvon', 'zivon', 'zyvon', 'ZIVON'], ['kardey', 'кардеј', 'kardey', 'кардей'], ['kitob', 'китоб', 'kitob'], ['kəşkəşon', 'кәшкәшон', 'keskeson', 'кешкешон'], ['ov', 'ов', 'ov'], ['sef', 'сеф', 'sef']])
    for (const q of qs) assert.equal(top(q)[0], want, q);
});
test('one typo still finds the word', { skip: !built }, () => {
  for (const [want, q] of [['zıvon', 'zivvon'], ['kitob', 'kitop'], ['kəşkəşon', 'keskesan'], ['kardey', 'krdey']]) assert.ok(top(q, 12).includes(want), `${q}: ${top(q, 12)}`);
});
test('suggestions while typing, verb forms and noun endings', { skip: !built }, () => {
  assert.ok(top('zıv', 12).includes('zıvon')); assert.ok(top('kit', 12).includes('kitob'));
  const f = e.search('anduyeydəmon')[0]; assert.equal(f.row[0], 'anduyey'); assert.equal(f.match, 'form');
  assert.ok(top('karde', 3).includes('kardey'));
  const p = e.search('kitobon').find((r) => r.row[0] === 'kitob'); assert.equal(p?.match, 'inflected');
  assert.deepEqual(e.search('   '), []);
});
test('suggestions take under 50 ms', { skip: !built }, () => {
  const qs = ['z', 'zi', 'ziv', 'zivo', 'zivon', 'k', 'ka', 'xyzzyq', 'keskesan', 'mıhofizəkardeyro', 'а', 'бә'];
  for (const q of qs) e.search(q);                                               // warm up
  const times = qs.map((q) => { const t = performance.now(); e.search(q); return performance.now() - t; });
  assert.ok(Math.max(...times) < 50, times.map((t, i) => `${qs[i]} ${t.toFixed(1)}`).join(', '));
});
