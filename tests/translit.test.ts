import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { clean, fromWikiLatin, infinitiveVariant, searchKey, toCyrillic, toLatin } from '../src/shared/translit.ts';

test('Cyrillic and Latin convert both ways', () => {
  for (const [c, l] of [['зывон', 'zıvon'], ['кардеј', 'kardey'], ['ғәшәнг', 'ğəşənq'], ['ҹәнуб', 'cənub'], ['чәш', 'çəş'], ['һәжо', 'həjo'], ['хәбәр', 'xəbər']]) {
    assert.equal(toLatin(c), l); assert.equal(toCyrillic(l), c);
  }
});

test('every headword of the 2013 dictionary survives the round trip and matches its own Latin form', () => {
  let n = 0;
  for (const f of [1, 2]) for (const line of readFileSync(`data/raw/dict2013/dictionary-${f}.jsonl`, 'utf8').trim().split('\n')) {
    const { headword, headword_cyrl } = JSON.parse(line);
    assert.equal(toCyrillic(toLatin(headword_cyrl)), clean(headword_cyrl)); assert.equal(toLatin(headword_cyrl), clean(headword)); n++;
  }
  assert.equal(n, 33858);
});

test('one search key for every way of typing a word', () => {
  const same = (...ws: string[]) => assert.equal(new Set(ws.map(searchKey)).size, 1, ws.map((w) => `${w}:${searchKey(w)}`).join(' '));
  same('зывон', 'zıvon', 'zivon', 'zyvon', 'ZIVON', 'ZİVON', 'зывон ');
  same('кардеј', 'kardey', 'kardei', 'кардей', 'KARDEY');
  same('ғәшәнг', 'ğəşənq', 'geseng', 'гешенг', 'гэшэнг');
  same('һушә', 'huşə', 'huse', 'xuse', 'хуше');
  same('аски-виски', 'aski viski', 'askiviski');
  assert.notEqual(searchKey('ov'), searchKey('av'));
});

test('Talysh Wikipedia spelling', () => {
  assert.equal(fromWikiLatin('gyləj'), 'qıləy'); assert.equal(fromWikiLatin('Zyvon'), 'zıvon'); assert.equal(fromWikiLatin('ruž'), 'ruj'); assert.equal(fromWikiLatin('cy'), 'çı');
});

test('infinitive variants', () => {
  assert.equal(infinitiveVariant('kardey'), 'karde'); assert.equal(infinitiveVariant('karde'), 'kardey'); assert.equal(infinitiveVariant('ov'), null);
});
