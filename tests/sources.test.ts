// Samples are real lines from the sources.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fixAzerbaijani, fixTalysh, splitExample, splitGloss } from '../pipeline/sources/dict2013.ts';
import { dropNumerals, faHead, parseEntry, unscramble } from '../pipeline/sources/aboszoda.ts';
import { parseTalysh, parseTranslations } from '../pipeline/sources/wiktionary.ts';
import { parsePage } from '../pipeline/sources/dumps.ts';
import { firstSentence } from '../pipeline/sources/tlywiki.ts';

const same = (w: string) => w;
const words = (e: { segments: { cyr: string }[] }) => e.segments.map((s) => s.cyr);

test('2013: mixed alphabets', () => {
  assert.equal(fixAzerbaijani('yaхşılıq tәrki-dünya'), 'yaxşılıq tərki-dünya');
  assert.equal(fixTalysh('тəщсил'), 'тәһсил');
});
test('2013: entries that ran together are separated', () => {
  assert.deepEqual(splitGloss('avtoxizәk. автохтон s. yerli, avtoxton'), { az: 'avtoxizək.'.slice(0, -1) + '.', see: [], glued: [{ cyr: 'автохтон', pos: 'adj', az: 'yerli, avtoxton' }] });
  const g = splitGloss('ağıldanyüngüllük. ағылин bax: ағылманд. ағылинәти bax: ағылмандәти');
  assert.deepEqual(g.glued, [{ cyr: 'ағылин', see: 'ағылманд' }, { cyr: 'ағылинәти', see: 'ағылмандәти' }]);
  assert.deepEqual(splitGloss('bax: абруманд').see, ['абруманд']);
  assert.equal(splitGloss('физ., ким. ел.-тех. һидр. absorbent (uducu maddə)').az, 'absorbent (uducu maddə)');
});
test('2013: example boundary', () => assert.deepEqual(splitExample({ tly_cyrl: 'нохəши огард кардыше хəstəlik', az: 'qayıtdı' }), { tly: 'нохәши огард кардыше', az: 'xəstəlik qayıtdı' }));

test('Aboszoda: labels, senses and part of speech', () => {
  const e = parseEntry('ru', 'ПОРОК', 'м. 1 нохсан, ајб; 2 беәхлоғәти, ноҹинсәти. ', same);
  assert.equal(e.head, 'порок'); assert.equal(e.pos, 'noun'); assert.deepEqual(words(e), ['нохсан', 'ајб', 'беәхлоғәти', 'ноҹинсәти']);
  const c = parseEntry('en', 'corner ', ' 1. п 1) зевыл; ~of one\'s eye ғынә; 2. v 1) бә кыч даһаштеј. ', same);
  assert.deepEqual(c.segments.map((s) => s.pos), ['noun', 'verb']);
});
test('Aboszoda: "китоб." is the label "literary", but китоб. alone is a book', () => {
  assert.deepEqual(words(parseEntry('fa', 'پرخرج', 'с., китоб. ғалибијәтин.', same)), ['ғалибијәтин']);
  assert.deepEqual(words(parseEntry('ru', 'КНИГА', 'ж. китоб. ', same)), ['китоб']);
});
test('Aboszoda: dialect notes', () => {
  assert.deepEqual(parseEntry('az', 'azat', 'и. бот. нил, нилә до; киш (фумәни ләһҹәдә). ', same).segments.at(-1)!.dialect, { area: 'south', place: 'Fuman' });
});
test('Aboszoda: Azerbaijani dotless ı and Persian glyphs', () => {
  assert.equal(parseEntry('az', 'nazi̇kqabiq', 'с. тәныкәлу. ', same).head, 'nazikqabıq');
  assert.equal(unscramble('ﮏﯿﺟﺎﺗ'), 'تاجیک'); assert.equal(faHead('سخنآرا)ی('), 'سخنآرا');
});
test('Aboszoda: definitions in Talysh', () => assert.equal(parseEntry('ru', 'ВОДОПОДЪЁМНИК', 'м. тех. овростәкә (ови сәвијјә рост кардә һидротехникијә сохтәј). ', same).segments[0].def, 'ови сәвијјә рост кардә һидротехникијә сохтәј'));

test('Wiktionary: entry with dialects', () => {
  const [e] = parseTalysh({ title: 'dıje', text: "===Alternative forms===\n* {{alt|tly|dəje||Lankaran, Masally}}\n\n===Verb===\n{{head|tly|verb}}\n\n# {{lb|tly|Astara|Lerik}} to [[sew]]\n" });
  assert.equal(e.cyr, 'дыже'.replace('ж', 'ж')); assert.deepEqual(e.en, ['to sew']); assert.deepEqual(e.tags.map((t) => t.place), ['Astara', 'Lerik']);
  assert.deepEqual(e.forms[0].tags.map((t) => t.place), ['Lankaran', 'Masally']);
});
test('Wiktionary: translation tables keep meanings apart', () => {
  const { rows, tly } = parseTranslations({ title: 'arm', text: '===Noun===\n{{trans-top|part of the body}}\n* Azerbaijani: {{t+|az|qol}}\n* Russian: {{t+|ru|рука́|f}}\n* Talysh:\n*: Asalemi: {{t|tly|دست|tr=dast}}\n{{trans-bottom}}\n{{trans-top|weapon}}\n* Turkish: {{t|tr|silah}}' });
  assert.equal(rows.length, 2); assert.deepEqual(rows[0].ru, ['рука']); assert.deepEqual(rows[1].tr, ['silah']);
  assert.deepEqual(tly[0].tags, [{ area: 'centre', place: 'Asalem' }]); assert.equal(tly[0].translit, 'dast');
});
test('Turkish Wiktionary: Azerbaijani section', () => {
  const [r] = parsePage('tr', 'nənə', '==Azerice==\n===Ad===\n# [[büyükanne]], nine\n#* örnek');
  assert.deepEqual([r.az, r.tr, r.pos], [['nənə'], ['büyükanne', 'nine'], 'noun']);
});
test('Talysh Wikipedia: first sentence', () => assert.equal(firstSentence("{{Databox}}\n'''Dyšambə''' — [[Haftə ružon|haftə]]də iminə ruž. Ikkimin."), 'Dyšambə — haftədə iminə ruž.'));
test('Aboszoda: homonym numerals glued onto Azerbaijani headwords are dropped, real endings stay', () => {
  const heads = ['ərlikı', 'abırlıı', 'ııı', 'qatı', 'talışı', 'talışıı', 'alıcı', 'cür'], f = dropNumerals(new Set(heads));
  assert.deepEqual(heads.map(f), ['ərlik', 'abırlı', '', 'qatı', 'talış', 'talış', 'alıcı', 'cür']);
});
