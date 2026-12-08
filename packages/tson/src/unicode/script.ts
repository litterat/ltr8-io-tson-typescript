import { hostPropertyIfKnown } from './host.js';

/**
 * The `Script` and `Script_Extensions` properties (UAX #24), over the host's character data.
 *
 * A host says whether a code point is of a script it is asked about and names no script itself,
 * so the scripts are listed here and each code point is asked about them in turn. The list is the
 * scripts of Unicode 17.0. A host of an earlier version knows fewer and is asked about those; a
 * host of a later one answers {@link SCRIPT_UNKNOWN} for a code point of a script it adds.
 */

/**
 * A script, by the long name the Unicode Character Database gives the value of its `Script`
 * property: `'Latin'`, `'Cyrillic'`, `'Old_Italic'`.
 */
export type ScriptId = string;

/** Punctuation, digits and symbols every script shares. */
export const SCRIPT_COMMON: ScriptId = 'Common';

/** A combining mark, which takes the script of the character it follows. */
export const SCRIPT_INHERITED: ScriptId = 'Inherited';

/** A code point of no script: unassigned, private use, or a surrogate. */
export const SCRIPT_UNKNOWN: ScriptId = 'Unknown';

export const SCRIPT_LATIN: ScriptId = 'Latin';
export const SCRIPT_HAN: ScriptId = 'Han';
export const SCRIPT_HIRAGANA: ScriptId = 'Hiragana';
export const SCRIPT_KATAKANA: ScriptId = 'Katakana';
export const SCRIPT_BOPOMOFO: ScriptId = 'Bopomofo';
export const SCRIPT_HANGUL: ScriptId = 'Hangul';
export const SCRIPT_CYRILLIC: ScriptId = 'Cyrillic';
export const SCRIPT_GREEK: ScriptId = 'Greek';
export const SCRIPT_HEBREW: ScriptId = 'Hebrew';

/**
 * The order a code point is asked in: the three most text is in, then no script at all, which is
 * most of the code space and so is settled early, then the rest in order of name.
 */
const LISTED: readonly ScriptId[] = [
  'Common',
  'Inherited',
  'Latin',
  'Unknown',
  'Adlam',
  'Ahom',
  'Anatolian_Hieroglyphs',
  'Arabic',
  'Armenian',
  'Avestan',
  'Balinese',
  'Bamum',
  'Bassa_Vah',
  'Batak',
  'Bengali',
  'Beria_Erfe',
  'Bhaiksuki',
  'Bopomofo',
  'Brahmi',
  'Braille',
  'Buginese',
  'Buhid',
  'Canadian_Aboriginal',
  'Carian',
  'Caucasian_Albanian',
  'Chakma',
  'Cham',
  'Cherokee',
  'Chorasmian',
  'Coptic',
  'Cuneiform',
  'Cypriot',
  'Cypro_Minoan',
  'Cyrillic',
  'Deseret',
  'Devanagari',
  'Dives_Akuru',
  'Dogra',
  'Duployan',
  'Egyptian_Hieroglyphs',
  'Elbasan',
  'Elymaic',
  'Ethiopic',
  'Garay',
  'Georgian',
  'Glagolitic',
  'Gothic',
  'Grantha',
  'Greek',
  'Gujarati',
  'Gunjala_Gondi',
  'Gurmukhi',
  'Gurung_Khema',
  'Han',
  'Hangul',
  'Hanifi_Rohingya',
  'Hanunoo',
  'Hatran',
  'Hebrew',
  'Hiragana',
  'Imperial_Aramaic',
  'Inscriptional_Pahlavi',
  'Inscriptional_Parthian',
  'Javanese',
  'Kaithi',
  'Kannada',
  'Katakana',
  'Kawi',
  'Kayah_Li',
  'Kharoshthi',
  'Khitan_Small_Script',
  'Khmer',
  'Khojki',
  'Khudawadi',
  'Kirat_Rai',
  'Lao',
  'Lepcha',
  'Limbu',
  'Linear_A',
  'Linear_B',
  'Lisu',
  'Lycian',
  'Lydian',
  'Mahajani',
  'Makasar',
  'Malayalam',
  'Mandaic',
  'Manichaean',
  'Marchen',
  'Masaram_Gondi',
  'Medefaidrin',
  'Meetei_Mayek',
  'Mende_Kikakui',
  'Meroitic_Cursive',
  'Meroitic_Hieroglyphs',
  'Miao',
  'Modi',
  'Mongolian',
  'Mro',
  'Multani',
  'Myanmar',
  'Nabataean',
  'Nag_Mundari',
  'Nandinagari',
  'New_Tai_Lue',
  'Newa',
  'Nko',
  'Nushu',
  'Nyiakeng_Puachue_Hmong',
  'Ogham',
  'Ol_Chiki',
  'Ol_Onal',
  'Old_Hungarian',
  'Old_Italic',
  'Old_North_Arabian',
  'Old_Permic',
  'Old_Persian',
  'Old_Sogdian',
  'Old_South_Arabian',
  'Old_Turkic',
  'Old_Uyghur',
  'Oriya',
  'Osage',
  'Osmanya',
  'Pahawh_Hmong',
  'Palmyrene',
  'Pau_Cin_Hau',
  'Phags_Pa',
  'Phoenician',
  'Psalter_Pahlavi',
  'Rejang',
  'Runic',
  'Samaritan',
  'Saurashtra',
  'Sharada',
  'Shavian',
  'Siddham',
  'Sidetic',
  'SignWriting',
  'Sinhala',
  'Sogdian',
  'Sora_Sompeng',
  'Soyombo',
  'Sundanese',
  'Sunuwar',
  'Syloti_Nagri',
  'Syriac',
  'Tagalog',
  'Tagbanwa',
  'Tai_Le',
  'Tai_Tham',
  'Tai_Viet',
  'Tai_Yo',
  'Takri',
  'Tamil',
  'Tangsa',
  'Tangut',
  'Telugu',
  'Thaana',
  'Thai',
  'Tibetan',
  'Tifinagh',
  'Tirhuta',
  'Todhri',
  'Tolong_Siki',
  'Toto',
  'Tulu_Tigalari',
  'Ugaritic',
  'Vai',
  'Vithkuqi',
  'Wancho',
  'Warang_Citi',
  'Yezidi',
  'Yi',
  'Zanabazar_Square',
];

interface HostScript {
  readonly id: ScriptId;
  /** Whether a code point's `Script` is this one. */
  readonly holds: (codePoint: number) => boolean;
  /** Whether a code point's `Script_Extensions` holds this one. */
  readonly extends: (codePoint: number) => boolean;
}

let known: readonly HostScript[] | undefined;

/** The listed scripts the host knows, each with its question. */
function hostScripts(): readonly HostScript[] {
  if (known === undefined) {
    const scripts: HostScript[] = [];
    for (const id of LISTED) {
      const holds = hostPropertyIfKnown(`Script=${id}`);
      const extended = hostPropertyIfKnown(`Script_Extensions=${id}`);
      if (holds !== undefined && extended !== undefined) {
        scripts.push({ id, holds, extends: extended });
      }
    }
    known = scripts;
  }
  return known;
}

/** How many answers are kept before they are dropped and found again. */
const KEPT = 4096;

const answers = new Map<number, ScriptId>();

/**
 * The script of `codePoint` in the host's data. A number that is no code point, and a code point
 * of no script the host and the list both know, is {@link SCRIPT_UNKNOWN}.
 *
 * An answer is kept, since finding one asks the host about each script in turn; a name's
 * characters are few and mostly of one script.
 */
export function scriptOf(codePoint: number): ScriptId {
  // ASCII is Latin letters and Common, and needs no host.
  if (codePoint >>> 0 === codePoint && codePoint < 0x80) {
    const lower = codePoint | 0x20;
    return lower >= 0x61 && lower <= 0x7a ? SCRIPT_LATIN : SCRIPT_COMMON;
  }
  const kept = answers.get(codePoint);
  if (kept !== undefined) return kept;

  let script = SCRIPT_UNKNOWN;
  for (const each of hostScripts()) {
    if (each.holds(codePoint)) {
      script = each.id;
      break;
    }
  }
  if (answers.size >= KEPT) answers.clear();
  answers.set(codePoint, script);
  return script;
}

const LATIN_ALONE: readonly ScriptId[] = [SCRIPT_LATIN];
const COMMON_ALONE: readonly ScriptId[] = [SCRIPT_COMMON];
const NO_SCRIPTS: readonly ScriptId[] = [];

const extensions = new Map<number, readonly ScriptId[]>();

/**
 * The `Script_Extensions` of `codePoint` in the host's data (UAX #24): the scripts it is used
 * in, which for most code points is its {@link scriptOf} alone, {@link SCRIPT_COMMON},
 * {@link SCRIPT_INHERITED} and {@link SCRIPT_UNKNOWN} included. A number that is no code point
 * has none. An answer is kept, as {@link scriptOf}'s is, and is not to be changed.
 */
export function scriptExtensionsOf(codePoint: number): readonly ScriptId[] {
  if (codePoint >>> 0 !== codePoint || codePoint > 0x10ffff) return NO_SCRIPTS;
  // No ASCII character has a script beside its own.
  if (codePoint < 0x80) {
    const lower = codePoint | 0x20;
    return lower >= 0x61 && lower <= 0x7a ? LATIN_ALONE : COMMON_ALONE;
  }
  const kept = extensions.get(codePoint);
  if (kept !== undefined) return kept;

  const scripts: ScriptId[] = [];
  for (const each of hostScripts()) {
    if (each.extends(codePoint)) scripts.push(each.id);
  }
  // A script the list lacks leaves a code point of a later host with none: it is of no script
  // known here.
  const found: readonly ScriptId[] = scripts.length === 0 ? [SCRIPT_UNKNOWN] : scripts;
  if (extensions.size >= KEPT) extensions.clear();
  extensions.set(codePoint, found);
  return found;
}

/** Every script the host knows of those listed, in the order a code point is asked in. */
export function hostScriptIds(): readonly ScriptId[] {
  return hostScripts().map((each) => each.id);
}

/**
 * The script named `name`, or `undefined` where the host knows none of that name. A name is the
 * long form, `Latin` and not `Latn`, spelled exactly.
 */
export function scriptNamed(name: string): ScriptId | undefined {
  return hostScripts().some((each) => each.id === name) ? name : undefined;
}

/** The name {@link scriptNamed} accepts back for `id`. */
export function scriptName(id: ScriptId): string {
  return id;
}
