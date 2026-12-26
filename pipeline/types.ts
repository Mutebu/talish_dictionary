export type Lang = 'az' | 'tr' | 'ru' | 'fa' | 'en';
export type Pos = 'noun' | 'verb' | 'adj' | 'adv' | 'pron' | 'num' | 'intj' | 'conj' | 'part' | 'post' | 'prep' | 'name' | 'other';
export type Example = { tly: string; az: string };
export type Sense = { az: string[]; examples: Example[] };
/** One entry of a Talysh-headword source. `cyr` is cleaned Cyrillic. */
export type TalyshEntry = {
  cyr: string; homonym?: string; plural?: string; pos: Pos[]; domains: string[]; senses: Sense[]; see: string[];
};
export type DialectTag = { area: 'north' | 'centre' | 'south'; place?: string };
/** One Talysh word or phrase found in the translation text of an X→Talysh dictionary. */
export type Segment = { cyr: string; rank: number; sense: number; pos?: Pos; def?: string; dialect?: DialectTag };
export type ForeignEntry = { lang: Lang; head: string; pos?: Pos; segments: Segment[]; see: string[] };
