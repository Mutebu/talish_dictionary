# Talysh Dictionary

An offline web app that looks up a Talysh word, typed in Latin or Cyrillic, and shows:

- its matches in Azerbaijani, Turkish, Russian, Persian and English
- a definition in Talysh, where a source has one
- its dialect, and how sure the app is about it

Suggestions appear as you type. Special letters are optional: `zıvon`, `zivon` and `зывон` find the same word.

## Run it

You need [Node.js](https://nodejs.org) 24 or newer, and Edge or Chrome for the browser tests.

```
npm install
npm run fetch      # downloads the sources into data/raw (slow: Wiktionary limits request rates)
npm run data       # builds the dictionary into public/data
npm run build      # builds the app into dist
npm run preview    # serves it and prints the address
```

After the first visit the app works without a connection. An interrupted `fetch` continues where it stopped.

**On a phone.** Browsers only install an app and keep it offline when it comes from an `https://` address, so `dist` has to be hosted somewhere first. Read "Before sharing it" below.

## How to read a result

| Label | Meaning |
|---|---|
| No label | The source dictionary gives this translation itself. |
| "Worked out through …" | No dictionary gives it directly. It was found through the languages named, and can be wrong. |
| "Taken from the Northern equivalent …" | A source names the Northern word with the same meaning, and the translation belongs to that word. |

**Turkish is always worked out.** No Talysh–Turkish dictionary was available. A Turkish match is shown only if two or more languages agree on it, or if Azerbaijani and Turkish share the word.

**Dialect** has four levels:

| Level | Meaning |
|---|---|
| Attested | A source names the dialect for this word. |
| From source | The word is in a dictionary of Northern Talysh. Other dialects may use it too. |
| Estimated | Only the sound pattern points to the dialect. |
| Not enough evidence | The app does not guess. |

## Sources

| Source | Gives | Licence |
|---|---|---|
| Talysh–Azerbaijani dictionary, 2013 ([yusifmov/talysh-dataset](https://github.com/yusifmov/talysh-dataset)) | Headwords, Azerbaijani meanings, examples, verb forms | Dataset published as CC0. The rights to the printed book are not verified. |
| F. Aboszoda's dictionaries ([Android-Talysh-Dictonary](https://github.com/shahintolow/Android-Talysh-Dictonary)) | Russian, Persian, English and Azerbaijani matches, dialect notes | **None stated** |
| English Wiktionary | Talysh entries, translation tables | CC BY-SA |
| Turkish and Azerbaijani Wiktionary | Translation tables | CC BY-SA |
| Talysh Wikipedia | Definitions in Talysh | CC BY-SA |
| [WikDict](https://www.wikdict.com) | English–Turkish and Russian–Turkish word lists | CC BY-SA |

## Before sharing it

The normal build is for personal use, because Aboszoda's dictionaries have no stated licence. Before publishing:

1. Get written permission from Aboszoda's publisher (tolyshnoma@gmail.com), or use the public build below.
2. Confirm the rights to the 2013 dictionary. Both builds use it.

`npm run data:public` leaves Aboszoda's data out. That removes nearly all Russian and Persian matches and about half of the Turkish ones. To check a public build against a full one in `public/data`:

```
node pipeline/build.ts --public --out=data/work/public
node tests/public-scan.ts data/work/public
```

## Tests

```
npm test                  # text rules, source cleaning, merging, dialects, search
npm run typecheck
node tests/browser.mjs    # needs `npm run build` first
```

## Where things are

| Path | Contents |
|---|---|
| `pipeline/fetch.ts` | Downloads the sources |
| `pipeline/sources/` | One cleaner per source |
| `pipeline/merge.ts`, `pipeline/bridge.ts` | Join the sources; work out missing translations |
| `src/shared/` | Script conversion, search keys and dialect rules, used by both the build and the app |
| `src/search/`, `src/ui/` | Search and interface. All interface text is in `src/ui/strings.ts`. |
# talish_dictionary
