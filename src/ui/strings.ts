// All interface text, in one place for later translation.
export const S = {
  title: 'Talysh Dictionary', native: 'Tolışə luğət', placeholder: 'Type a Talysh word', label: 'Talysh word, in Latin or Cyrillic',
  hint: 'Latin or Cyrillic, with or without special letters: zıvon, zivon and зывон all find the same word.',
  loading: 'Opening the dictionary…', failed: 'The dictionary could not be loaded. Check the connection and reload the page.', retry: 'Reload',
  try: 'Try', size: (n: string) => `${n} words and phrases`, offline: 'Saved on this device. Works offline.', saving: 'Saving the dictionary for offline use…',
  sources: 'Sources and licences', back: 'Back to search', clear: 'Clear', keysLatin: 'Latin letters', keysCyrillic: 'Cyrillic letters', switchKeys: 'Switch letters', keyboard: 'Special letters',
  results: (n: number) => (n === 1 ? '1 suggestion' : `${n} suggestions`), none: 'No matching words',
  languages: { tr: 'Turkish', az: 'Azerbaijani', ru: 'Russian', fa: 'Persian', en: 'English' } as Record<string, string>,
  pos: { noun: 'noun', verb: 'verb', adj: 'adjective', adv: 'adverb', pron: 'pronoun', num: 'number', intj: 'interjection', conj: 'conjunction', part: 'particle', post: 'postposition', prep: 'preposition', name: 'name', other: '' } as Record<string, string>,
  match: { form: 'verb form of', inflected: 'may be a form of', similar: 'similar spelling', inside: 'in a phrase' } as Record<string, string>,
  noMatch: 'No match found', noAz: 'No match found', bridged: (l: string) => `Worked out through ${l}`, sameWord: 'the matching Azerbaijani word',
  meanings: 'Meanings in Azerbaijani', examples: 'Examples', definition: 'Definition in Talysh', forms: 'Other forms', infinitive: 'infinitive', northern: 'Northern equivalent', viaNorthern: (w: string) => `Taken from the Northern equivalent ${w}`, verbForms: 'Verb forms', plural: 'plural', see: 'see',
  showForms: (n: number) => `Show all ${n} verb forms`,
  dialect: 'Dialect', areas: { north: 'Northern', centre: 'Central', south: 'Southern' } as Record<string, string>,
  areaPlaces: { north: 'Lankaran, Astara, Lerik, Masally, Anbaran', centre: 'Asalem, Taleshdulab, Tularud', south: 'Masal, Shanderman, Fuman, Masuleh' } as Record<string, string>,
  basis: {
    attested: (p: string) => `Attested: a source names ${p} for this word.`,
    source: () => 'From source: recorded in a dictionary of Northern Talysh. Other dialects may use it too.',
    estimated: () => 'Estimated from the sound pattern only.',
    unknown: () => 'Not enough evidence to name a dialect.',
  } as Record<string, (p: string) => string>,
  unknownWord: (w: string) => `“${w}” is not in the dictionary`, nearest: 'Closest words', noNearest: 'Nothing similar was found either.',
  from: 'From', src: { d: 'Talysh–Azerbaijani dictionary (2013)', a: 'F. Aboszoda', w: 'Wiktionary', p: 'Talysh Wikipedia' } as Record<string, string>,
};
export const EXAMPLES = ['zıvon', 'ov', 'китоб', 'kəşkəşon', 'sef', 'һәши'];
