// Pro read-aloud analyzer, layer A (plan §4.1): runs on the prepared speech text (tts-prep / divine-tts output, so the
// Divine-Name policy is already applied) and decides, for every word, its niqqud and where that niqqud came from,
// completes punctuation for synthesis only (K14), and cuts the text into synthesis chunks through one function,
// chooseCut() (§4.1.7). Pure module: no DOM, no network. Used by pro-voice.js (main thread) and the tests.
// Niqqud priority (§4.1.8): user edit > source niqqud > Phonikud > voc-lex > rules (the voice's own unvocalised reading).
import { isUnpointedEin, safeNegationNiqqud } from './pro-guard.js';

export const CUT_KINDS = Object.freeze({ HEADING: 'HEADING', COMMA: 'COMMA', PHRASE_OPEN: 'PHRASE_OPEN', RAMP: 'RAMP', K14: 'K14', LONG_CLAUSE: 'LONG_CLAUSE', SHORT_MODE: 'SHORT_MODE' });
/** continuation mark for a non-final chunk (G0 item 7: ',' lowered F0 least at the cut) – never . ! ? ; : */
export const CONT_MARK = ',';
export const SRC = Object.freeze({ EDIT: 'edit', SOURCE: 'source', PHONIKUD: 'phonikud', VOCLEX: 'voclex', RULES: 'rules' });
const PRIORITY = { edit: 5, source: 4, phonikud: 3, voclex: 2, rules: 1 };
/** seconds of audio per IPA character at speed 1 (BlueV3, measured on the G0 sentences; recalibrated by the self-test) */
export const SEC_PER_PH = 0.07;

const RE_MARK = /[\u0591-\u05C7]/g, RE_VOW = /[\u05B0-\u05BC\u05C1\u05C2\u05C7]/;
const VOWELS = /[\u05B0-\u05BB\u05C7]/;
export const stripNiqqud = w => String(w).replace(RE_MARK, '');
export const skel = w => String(w).replace(/[^\u05D0-\u05EA]/g, '');
export const clusters = w => String(w).match(/[\u05D0-\u05EA][\u0591-\u05C7]*/g) || [];
const marksOf = c => c.slice(1).replace(/[\u0591-\u05AF\u05BD]/g, '');
// Phonikud's own stress (hatama U+05AB) and vocal-shva (U+05BD) marks are kept when the word takes Phonikud's niqqud:
// the shared G2P reads them (g2p.js HATAMA / VSHVA). Every other accent is dropped from a prediction.
const predMarks = (c, keepPh) => c.slice(1).replace(keepPh ? /[\u0591-\u05AA\u05AC-\u05AF]/g : /[\u0591-\u05AF\u05BD]/g, '');

/** 'none' | 'partial' | 'full' – how much of a word is pointed (a final mater letter needs no mark) */
export function niqqudLevel(w) {
  const L = clusters(w); if (!L.length) return 'none';
  const marked = c => RE_VOW.test(c.slice(1));
  const m = L.filter(marked).length;
  if (!m) return 'none';
  // letters that need a mark: not the last, and not a bare א/ה/ו/י (possible mater or silent letter)
  // ... nor a letter whose vowel is carried by the next letter (holam male וֹ, shuruk וּ): שָׁלוֹם, טוּב
  const carried = i => L[i + 1] && L[i + 1][0] === 'ו' && /[\u05B9\u05BC]/.test(L[i + 1].slice(1)) && !VOWELS.test(L[i + 1].slice(1).replace('\u05B9', ''));
  const need = L.slice(0, -1).filter((c, i) => marked(c) || (!'אהוי'.includes(c[0]) && !carried(i)));
  return need.every(marked) || m >= Math.ceil(0.8 * need.length) ? 'full' : 'partial';
}

/** Letter-by-letter merge (§4.1.2): every mark already in the source stays; the prediction only fills letters without
 *  any mark. A different vowel predicted for a pointed letter is a conflict: the text wins and the conflict is logged.
 *  Returns null when the base letters differ (never merge misaligned words). */
export function mergeNiqqud(src, pred, { keepPh = false } = {}) {
  const A = clusters(src), B = clusters(pred);
  if (A.length !== B.length || A.some((c, i) => c[0] !== B[i][0])) return null;
  const conflicts = []; let out = '';
  A.forEach((c, i) => {
    const a = marksOf(c), b = predMarks(B[i], keepPh);
    if (RE_VOW.test(a)) { if (b && VOWELS.test(b.replace(/[\u05AB\u05BD]/g, '')) && (a.match(VOWELS) || [''])[0] !== (b.match(VOWELS) || [''])[0]) conflicts.push({ i, src: c, pred: B[i] }); out += c; }
    else out += c[0] + b + a;
  });
  return { word: out, conflicts };
}

// ---------------- voc-lex (§4.1.3) ----------------
const HOLAM = '\u05B9', QUBUTS = '\u05BB', HIRIQ = '\u05B4', DAGESH = '\u05BC';
/** Skeleton variants of a plene word with optional matres removed (ו after a consonant, י – never the first letter,
 *  doubled וו/יי to one), each with the list of removed positions. Exact surface first. */
export function materVariants(word) {
  const s = skel(word), out = [{ key: s, removed: [] }], pos = [];
  for (let i = 1; i < s.length - 1; i++) if (s[i] === 'ו' || s[i] === 'י') pos.push(i);
  const P = pos.slice(0, 4);
  for (let mask = 1; mask < (1 << P.length); mask++) {
    const rm = P.filter((_, j) => mask & (1 << j));
    if (rm.some((p, j) => j && rm[j - 1] === p - 1 && s[p] !== s[p - 1])) continue; // two different adjacent matres: no
    out.push({ key: [...s].filter((_, i) => !rm.includes(i)).join(''), removed: rm });
  }
  return out;
}
/** Map a defective-spelling vocalised form onto the user's plene letters. A removed ו takes the holam / qubuts of the
 *  letter before it (וֹ / וּ); a removed י requires a hiriq before it and stays bare. Returns null if the vowel does not
 *  fit the mater (so איש never takes אֵשׁ, עיר never עֵר). */
export function projectMatres(word, form, removed) {
  const s = skel(word), C = clusters(form).map(c => c.replace(/[\u0591-\u05AF\u05BD]/g, ''));
  if (C.length !== s.length - removed.length) return null;
  const out = []; let k = 0;
  for (let i = 0; i < s.length; i++) {
    if (!removed.includes(i)) { out.push(C[k++]); continue; }
    const prev = out.length - 1; if (prev < 0) return null;
    const pm = out[prev];
    if (s[i] === 'ו') {
      if (s[i - 1] === 'ו' && !removed.includes(i - 1)) { out.push('ו'); continue; } // doubled וו: the second is bare
      if (pm.includes(HOLAM)) { out[prev] = pm.replace(HOLAM, ''); out.push('ו' + HOLAM); }
      else if (pm.includes(QUBUTS)) { out[prev] = pm.replace(QUBUTS, ''); out.push('ו' + DAGESH); }
      else return null;
    } else {
      if (s[i - 1] === 'י' && !removed.includes(i - 1)) { out.push('י'); continue; }
      if (!pm.includes(HIRIQ)) return null;
      out.push('י');
    }
  }
  return out.join('');
}
/** words: unvocalised word strings in order. Returns, per word, {niq, rung} or null. */
export function vocLexLookup(words, lex) {
  if (!lex) return words.map(() => null);
  const keys = []; const res = [];
  words.forEach((w, i) => {
    let hit = null;
    for (const v of materVariants(w)) {
      const p1 = keys[i - 1] ?? skel(words[i - 1] || ''), p2 = keys[i - 2] ?? skel(words[i - 2] || '');
      const tries = [['tri', lex.tri?.[p2 + ' ' + p1 + ' ' + v.key]], ['bi', lex.bi?.[p1 + ' ' + v.key]], ['uni', lex.uni?.[v.key]]];
      for (const [rung, form] of tries) {
        if (!form) continue;
        const niq = v.removed.length ? projectMatres(w, form, v.removed) : form;
        if (niq) { hit = { niq, rung, key: v.key }; break; }
      }
      if (hit) break;
    }
    keys[i] = hit?.key; res.push(hit && { niq: hit.niq, rung: hit.rung });
  });
  return res;
}

// ---------------- negation / boundary rule (§4.1.7) ----------------
// Negation list: prefix stripping is conservative (מלא=מ+לא, כלא=כ+לא, מאין=מ+אין) so cuts after them are safely blocked.
const NEG = new Set(['לא', 'לוא', 'הלא', 'הלוא', 'אל', 'אין', 'בל', 'בלי', 'בלתי', 'לבלתי', 'מבלי', 'לבל', 'פן', 'אינו', 'אינה', 'אינם', 'אינן', 'איני', 'אינך', 'אינני', 'איננו', 'איננה', 'אינכם', 'אינכן', 'אינהו', 'לית', 'ליתא', 'ליתיה', 'לאו']);
// prefixes stripped before the lookup: conjunction / relative / Aramaic ד / ב / interrogative ה / מ ל כ (§4.1.7)
const NEG_PREFIXES = ['וכש', 'וש', 'כש', 'וה', 'ומ', 'ול', 'וכ', 'ו', 'ש', 'ד', 'ב', 'ה', 'מ', 'ל', 'כ'];
/** Is w a negation (the boundary rule keeps it with the next word)? אל is a negation only as אַל or unpointed, and
 *  never as the tail of a longer word (שָׁאַל "asked", הָאֵל "the God"). */
export function isNegation(w) {
  const s = skel(w); if (NEG.has(s)) return s !== 'אל' || !/[\u05B5\u05B6]/.test(clusters(w)[0] || '');
  for (const p of NEG_PREFIXES) {
    const r = s.slice(p.length);
    if (!s.startsWith(p) || !r || !NEG.has(r)) continue;
    if (r === 'אל') return p === 'ו' && !/[\u05B5\u05B6]/.test(clusters(w)[1] || '');
    return true;
  }
  return false;
}
const isAbbr = w => /["״׳']/.test(w) && /[\u05D0-\u05EA]/.test(w);
// Divine Names and their continuations (ה' צבאות, אל שדי, אלקי ישראל, ה' אלהינו): never a cut between two of them
const DIVINE_RE = /^[ובלכמהש]{0,2}(יהוה|יי|ייי|אדני|אדשם|הויה|השם|(אל[וק]?ה|אלק|אלוק)(ים|ינו|יכם|יכן|יך|י|יו|יה|יהם|יהן)|שדי|צבאות|עליון)$/;
export const isDivine = w => {
  const raw = String(w).replace(/[\u0591-\u05C7]/g, '').replace(/[,;:.?!]+$/, '').replace(/^[ובלכמהש]{0,2}(?=ה['׳]$)/, '');
  if (/^ה['׳]$/.test(raw) || /^י['׳]$/.test(raw)) return true;
  const s = skel(w); return s.length > 1 && (DIVINE_RE.test(s) || /יהו?ה/.test(s));
};
// common construct (nasmach) forms – never cut after them (closed list; the analyzer has no tagger in v1)
const NASMACH = new Set(['בית', 'בני', 'דבר', 'דברי', 'כל', 'בן', 'בת', 'יום', 'ימי', 'שם', 'ספר', 'עם', 'ארץ', 'אנשי', 'מלך', 'מצות', 'מצוות', 'תורת', 'עבודת', 'אהבת', 'יראת', 'קדושת', 'שמחת', 'גדולת', 'בעל', 'בעלי', 'אור', 'נפש', 'רוח', 'פני', 'לפני', 'אחרי', 'על', 'אל', 'עד', 'בין', 'מן', 'את', 'של']);
/** a construct form, also behind one or two prefix letters (בְּבֵית, לְכָל, וּמִכָּל, וְתוֹרַת) */
export function isNasmach(w) {
  if (/[.,;:?!׃]$/.test(String(w).trim())) return false; // punctuation closes the phrase; cannot be construct-bound across it
  const s = skel(w); if (NASMACH.has(s)) return true;
  // definite article ה never prefixes a construct noun (היום, הארץ, הבית are definite, not constructs)
  for (let k = 1; k <= 2; k++) { const p = s.slice(0, k), r = s.slice(k); if (/^[ובלכמש]+$/.test(p) && r.length >= 2 && NASMACH.has(r) && !['על', 'אל', 'עד', 'את', 'עם', 'שם'].includes(r)) return true; }
  return false;
}
/** May a chunk boundary fall right after word i (and before i+1)? */
export function boundaryOK(words, i) {
  const w = words[i], n = words[i + 1]; if (w == null || n == null) return true;
  if (isNegation(w)) return false;                       // the negation stays with the next word
  if (isDivine(w) && isDivine(n)) return false;          // inside a Divine Name
  if (/^[ובלכמהש]{0,2}(אלהי|אלקי|אלוקי)$/.test(skel(w))) return false; // construct Divine Name (אלקי ישראל)
  if (/^[ובלכמהש]{0,2}אל$/.test(skel(w)) && isDivine(n)) return false; // אל שדי / באל עליון
  if (/־$/.test(w) || isNasmach(w)) return false;        // maqaf / construct
  if (isAbbr(w) && /^\d|^[\u05D0-\u05EA]["״׳]/.test(n)) return false;
  return true;
}
// §4.1.7 phrase-cut candidates (a cut may fall before these). Not the K14 list below: K14 adds punctuation only
// before its own, shorter list.
const DISCOURSE = ['שנאמר', 'שנא\'', 'כמו שכתוב', 'כמ"ש', 'דהיינו', 'היינו', 'כלומר', 'כי', 'אבל', 'אלא', 'ולכן', 'לפיכך', 'וזהו', 'כמבואר', 'מפני ש', 'הנה'];
const PREP_FREE = new Set(['על', 'עם', 'אצל', 'בין', 'לפני', 'אחרי', 'מפני']);
const isDiscourse = w => DISCOURSE.some(d => !d.includes(' ') && skel(d) === skel(w));
/** prefix approved by its pointing: וְ/וּ/וַ, שֶׁ + dagesh, דְּ, כְּשֶׁ (§4.1.7) */
export function approvedPrefix(w) {
  const c = clusters(w); if (c.length < 2) return false;
  const a = c[0];
  if (a[0] === 'ו' && /[\u05B0\u05B7\u05B8\u05B4\u05B6]/.test(a.slice(1))) return true;
  if (a[0] === 'ו' && a.includes(DAGESH) && !VOWELS.test(a.slice(1))) return true;
  if (a[0] === 'ש' && a.includes('\u05B6') && (c[1].includes(DAGESH) || /[אהחער]/.test(c[1][0]))) return true;
  if (a[0] === 'ד' && a.includes('\u05B0') && a.includes(DAGESH)) return true;
  if (a[0] === 'כ' && a.includes('\u05B0') && c[1][0] === 'ש' && c[1].includes('\u05B6')) return true;
  return false;
}

/** The single source of every cut inside a clause (§4.1.7). words: tokens; [lo, hi]: allowed range of the cut position
 *  (the cut is after word index c); kind: one of CUT_KINDS. Candidates in order: punctuation -> discourse word ->
 *  before an approved prefix -> before a free preposition. Returns {at, tier} or null (then the clause stays whole). */
export function chooseCut(words, lo, hi, kind) {
  if (!Object.values(CUT_KINDS).includes(kind)) throw new Error('chooseCut: unknown kind ' + kind);
  lo = Math.max(0, lo); hi = Math.min(words.length - 2, hi);
  const ok = c => c >= lo && c <= hi && boundaryOK(words, c) && !quoteShort(words, c);
  const tiers = [
    c => /[,;:.]$/.test(words[c]),
    c => isDiscourse(words[c + 1]) || DISCOURSE.some(d => d.includes(' ') && skel(words[c + 1] + ' ' + (words[c + 2] || '')).startsWith(skel(d))),
    c => approvedPrefix(words[c + 1]),
    c => PREP_FREE.has(skel(words[c + 1])) || (skel(words[c + 1]) === 'אל' && clusters(words[c + 1])[0]?.includes('\u05B6')),
  ];
  for (let t = 0; t < tiers.length; t++) { for (let c = hi; c >= lo; c--) if (ok(c) && tiers[t](c)) return { at: c, tier: t, kind }; }
  return null;
}
// a quotation of <= 3 words is never split
function quoteShort(words, c) {
  const open = words.slice(Math.max(0, c - 3), c + 1).some(w => /^["“]/.test(w)) && !words.slice(Math.max(0, c - 3), c + 1).some(w => /["”]$/.test(w));
  return open;
}

// ---------------- K14 punctuation (for synthesis only) ----------------
// Only unambiguous interrogatives open a question: מה / מי are left out (מַה טֹּבוּ is an exclamation, מֵי is "water of").
const Q_OPEN = new Set(['האם', 'מדוע', 'כיצד', 'למה', 'היכן', 'איך', 'מתי', 'מאין']);
// the §4.1.5 K14 marker list: a comma is added before these only (not before כי / היינו / וזהו / כמבואר)
const K14 = ['שנאמר', 'שנא\'', 'כמו שכתוב', 'כמ"ש', 'דהיינו', 'כלומר', 'אבל', 'אלא', 'ולכן', 'לפיכך', 'וכו\'', 'ע"ש'];
const isK14 = (ws, i) => K14.some(d => !d.includes(' ') ? (skel(d) === skel(ws[i]) && (/['"״׳]/.test(d) === /['"״׳]/.test(ws[i]))) : (ws[i + 1] && skel(ws[i] + ' ' + ws[i + 1]) === skel(d)));
const HAS_TAAM = /[\u0591-\u05AF]/;
/** Adds '?' to an unpointed sentence that opens with an unambiguous interrogative, and a comma before a K14 marker that
 *  has no punctuation before it. Never in a sentence with cantillation (the accents are the punctuation), never in a
 *  pointed source sentence's question mark, never after a negation, inside a Divine Name or a construct, and never
 *  after a colon or a closing quote. Display text is not touched. */
export function completePunct(text, { sourcePointed } = {}) {
  const sentences = String(text).split(/(?<=[.!?:׃])\s+/);
  return sentences.map((s, idx) => {
    if (HAS_TAAM.test(s)) return s;
    const ws = s.split(/\s+/).filter(Boolean); if (!ws.length) return s;
    const first = skel(ws[0]), pointed = sourcePointed && sourcePointed.length === sentences.length ? sourcePointed[idx] : RE_VOW.test(s), last = ws[ws.length - 1];
    if (!pointed && Q_OPEN.has(first) && ws.length >= 3 && !/[?!:"״”'’)\]]$/.test(last)) ws[ws.length - 1] = last.replace(/[.׃]?$/, '?');
    for (let i = 1; i < ws.length; i++) if (isK14(ws, i) && !/[,;:.?!"״”–—\-)\]]$/.test(ws[i - 1]) && boundaryOK(ws, i - 1) && i > 2) ws[i - 1] += ',';
    return ws.join(' ');
  }).join(' ');
}

// ---------------- mixed script (T-ANY, K17) ----------------
const RE_URL = /\bhttps?:\/\/\S+|\bwww\.\S+/gi, RE_EMOJI = /\p{Extended_Pictographic}(\uFE0F|\u200D\p{Extended_Pictographic})*/gu;
/** Replace what the Hebrew voice cannot read with something it says: URL -> "קישור", Latin run -> "טקסט באנגלית",
 *  emoji -> removed but reported (visible in the analysis view), any other unknown char -> "תו לא מוכר". Never silent. */
export function scriptPass(text) {
  const notes = [];
  let t = String(text).replace(RE_URL, m => { notes.push({ kind: 'url', text: m }); return ' קישור '; });
  t = t.replace(RE_EMOJI, m => { notes.push({ kind: 'emoji', text: m }); return ' '; });
  t = t.replace(/[A-Za-z][A-Za-z'’\- ]*[A-Za-z]|[A-Za-z]/g, m => { notes.push({ kind: 'latin', text: m }); return ' טקסט באנגלית '; });
  // punctuation and spacing of any script (curly quotes, brackets, slash, ellipsis, maqaf, bullets…) is not a word:
  // it stays as punctuation (or a space) and is never spoken. Letters of another script are announced; any other
  // symbol (currency, math, arrows…) is announced as an unknown character.
  t = t.replace(/[\u2026]/g, '...').replace(/[\u2022\u00B7\u25CF\u25E6]/g, ' ');
  t = t.replace(/\p{L}[\p{L}\p{M}]*/gu, m => /[\u0590-\u05FF]/.test(m) && !/[^\u0590-\u05FF\uFB1D-\uFB4F]/.test(m) ? m : (notes.push({ kind: 'script', text: m }), ' טקסט בשפה אחרת '));
  t = t.replace(/[^\p{L}\p{M}\p{N}\p{P}\p{Z}\s\u200e\u200f]/gu, m => { notes.push({ kind: 'unknown', text: m }); return ' תו לא מוכר '; });
  return { text: t.replace(/ {2,}/g, ' ').trim(), notes };
}

// ---------------- the analysis of one text ----------------
/** text: prepared speech text. opts: {lex (voc-lex), phonikud: Map word-index -> pointed word (or array), edits: Map
 *  index -> word}. Returns {words:[{orig, niq, src, rung?, estimated}], text (for synthesis), conflicts, notes}. */
// Divine-Name substitutes written by the policy (divine-tts / tts-prep): never re-vocalised by voc-lex or Phonikud
// (an unpointed השם could otherwise become הַשָּׁם "there"). Fixed reading, source 'edit' (immutable), no Phonikud.
const LOCKED = { 'השם': 'הַשֵּׁם', 'אלוקים': 'אֱלוֹקִים', 'אלקים': 'אֱלֹקִים', 'אלוקינו': 'אֱלוֹקֵינוּ', 'אלקינו': 'אֱלֹקֵינוּ', 'אדשם': 'אֲדשֵׁם' };
export const isLocked = w => niqqudLevel(w) === 'none' && Object.hasOwn(LOCKED, skel(w)) && skel(w) === stripNiqqud(w).replace(/["״׳']/g, '');

const EIN_NEGATIVE_NEXT = /^(?:אדם|איש|אישה|אשה|אחד|אחת|דבר|כל|שום|עוד|כאן|שם|ספק|סיבה|טעם|אפשרות|צורך|מצב|בעיה|ברירה|דרך|מקום|מניעה|מנוס|ל(?:י|ך|ו|ה|נו|כם|כן|הם|הן))$/;
const EIN_HEBREW_SUBJECT = /^(?:אני|אתה|את|הוא|היא|אנו|אנחנו|אתם|אתן|הם|הן)$/;
const EIN_HEBREW_PREDICATE = /^(?:יודע(?:ת|ים|ות)?|יכול(?:ה|ים|ות)?|רוצה|רוצים|רוצות|צריך|צריכה|צריכים|צריכות|רשאי(?:ת|ם|ות)?)$/;
const contextLetters = s => s.replace(/[\p{M}\p{Cf}]/gu, '');
function einContext(text, offset, width) {
  const before = contextLetters(text.slice(Math.max(0, offset - 96), offset));
  const after = contextLetters(text.slice(offset + width, offset + width + 96));
  // Yevamot 79b, Arakhin 13b's parallel yes/no contrast, and an Aramaic reply after אמר ליה (Avodah Zarah 10b).
  // Speech preparation renders a standalone em dash as a comma.
  const pair = /[א-ת]\s*[,–—-]\s*$/.test(before) && /^\s*,\s*[א-ת]+\s*[,–—-]\s*לא(?![א-ת])/.test(after);
  const reply = /(?:^|[^א-ת])אמר(?:ו)? ל(?:יה|הו)\s*:\s*["״“‘']*$/.test(before) && /^(?:\s*[.!׃"״”’')\]]|\s*$)/.test(after);
  if (pair || reply || /^\s+הכי\s+נמי(?![א-ת])/.test(after)) return 'affirmative';
  const next = /^\s+([א-ת]+)(?:\s+([א-ת]+))?/.exec(after);
  if (next && (EIN_NEGATIVE_NEXT.test(next[1]) || (EIN_HEBREW_SUBJECT.test(next[1]) && EIN_HEBREW_PREDICATE.test(next[2] || '')))) return 'negative';
  return undefined;
}

/** Protect unpointed affirmative replies before the speaker divides the prepared passage at punctuation. */
export function pointEinAffirmations(text) {
  return text.replace(/[א-ת][א-ת\p{M}"״׳']*/gu, (word, offset) => {
    if (!isUnpointedEin(word) || !/^ו?אין$/.test(skel(word)) || einContext(text, offset, word.length) !== 'affirmative') return word;
    return word.replace(/א(\p{M}*)/u, 'א$1ִ')
      .replace(/^ו(\p{M}*)/u, (vav, marks) => /[\u05B0-\u05BC\u05C7]/.test(marks) ? vav : vav + 'ְ');
  });
}

export function analyze(text, opts = {}) {
  const sp = scriptPass(text);
  const toks = sp.text.split(/(\s+)/);
  const wordIdx = [], wordOffsets = [];
  let pos = 0;
  toks.forEach((t, i) => { if (/[\u05D0-\u05EA]/.test(t)) { wordIdx.push(i); wordOffsets.push(pos); } pos += t.length; });
  const bare = wordIdx.map(i => toks[i].replace(/^[^\u05D0-\u05EA]+|[^\u05D0-\u05EA\u0591-\u05C7"״׳']+$/g, ''));
  const offsets = wordIdx.map((ti, k) => wordOffsets[k] + toks[ti].indexOf(bare[k]));
  const lexHits = vocLexLookup(bare.map(stripNiqqud), opts.lex);
  const clauseEnds = i => /[.!?׃:;,]["״”')\]]*$/.test(toks[wordIdx[i]] || '');
  const words = []; const conflicts = [];
  bare.forEach((w, k) => {
    const lvl = niqqudLevel(w); let niq = w, src = lvl === 'none' ? SRC.RULES : SRC.SOURCE, rung;
    const partialEin = lvl !== 'none' && isUnpointedEin(w);
    const rawEdit = opts.edits?.get?.(`${offsets[k]}:${skel(w)}`) ?? opts.edits?.get?.(k);
    const edit = rawEdit && skel(rawEdit) === skel(w) ? rawEdit : null;
    if (rawEdit && !edit) { conflicts.push({ k, src: w, pred: rawEdit, reason: 'edit-mismatch' }); console.warn?.('[analyzer] dropped mismatched edit', { k, orig: w, edit: rawEdit }); }
    const ph = opts.phonikud?.get?.(k) ?? opts.phonikud?.[k];
    const m = !edit && !isLocked(w) && (lvl !== 'full' || partialEin) && ph ? mergeNiqqud(w, ph, { keepPh: lvl === 'none' }) : null;
    if (edit) { niq = edit; src = SRC.EDIT; }
    else if (isLocked(w)) { niq = LOCKED[skel(w)]; src = SRC.EDIT; }
    else if (m) { niq = m.word; src = lvl === 'none' ? SRC.PHONIKUD : SRC.SOURCE; conflicts.push(...m.conflicts.map(c => ({ ...c, k }))); }
    // a Phonikud word that cannot be merged (other letters) falls through to voc-lex
    else if (lvl === 'none' && lexHits[k] && !isAbbr(w)) { niq = lexHits[k].niq; src = SRC.VOCLEX; rung = lexHits[k].rung; }
    else if (lvl === 'partial' && lexHits[k]) { const m2 = mergeNiqqud(w, lexHits[k].niq); if (m2) { niq = m2.word; rung = lexHits[k].rung; conflicts.push(...m2.conflicts.map(c => ({ ...c, k }))); } }
    if ((lvl === 'none' || partialEin) && !edit && !isLocked(w)) {
      const hit = lexHits[k];
      const prediction = partialEin && !m ? hit?.niq ?? niq : niq;
      const predictionSrc = partialEin ? (m ? SRC.PHONIKUD : hit ? SRC.VOCLEX : SRC.RULES) : src;
      const safe = safeNegationNiqqud(partialEin ? skel(w) : w, prediction, predictionSrc, {
        next: bare[k + 1], lex: hit?.niq, lexRung: partialEin ? hit?.rung : rung,
        aramaicContext: !clauseEnds(k),
        einRole: isUnpointedEin(w) ? einContext(sp.text, offsets[k], w.length) : undefined,
      });
      if (partialEin) niq = mergeNiqqud(w, safe.niq)?.word ?? w;
      else { niq = safe.niq; src = safe.src; }
      if (src !== SRC.VOCLEX) rung = undefined;
    }
    words.push({ orig: w, niq, src, rung, offset: offsets[k], estimated: src === SRC.RULES || src === SRC.VOCLEX || src === SRC.PHONIKUD });
  });
  const out = toks.slice(); wordIdx.forEach((ti, k) => { out[ti] = toks[ti].replace(bare[k], words[k].niq); });
  const sourcePointed = sp.text.split(/(?<=[.!?:׃])\s+/).map(s => RE_VOW.test(s));
  return { words, text: completePunct(out.join(''), { sourcePointed }), conflicts, notes: sp.notes };
}
/** The text Phonikud is given for a passage (§4.1.2): the scriptPass output (so its Hebrew words are exactly the
 *  analyzer's words) with every mark U+0591–U+05C7 removed. */
export const phonikudInput = text => stripNiqqud(scriptPass(text).text);
/** Align Phonikud's output tokens to the analyzer's words by consonant skeleton (window ±3), so a dash, a digit or an
 *  announced URL never shifts the later words. Returns Map word-index -> pointed word. */
export function alignPhonikud(words, outText) {
  const toks = String(outText).split(/\s+/).map(t => t.replace(/^[^\u05D0-\u05EA]+|[^\u05D0-\u05EA\u0591-\u05C7"״׳']+$/g, '')).filter(t => /[\u05D0-\u05EA]/.test(t));
  const map = new Map(); let t = 0;
  words.forEach((w, k) => {
    const sk = skel(w.orig ?? w);
    for (let d = 0; d <= 3 && t + d < toks.length; d++) if (skel(toks[t + d]) === sk) { map.set(k, toks[t + d]); t += d + 1; return; }
  });
  return map;
}
/** Words of the analysis that need Phonikud: unpointed, not an abbreviation, not a locked Divine-Name substitute. */
export const needsPhonikud = w => (niqqudLevel(w) !== 'full' || isUnpointedEin(w)) && !isLocked(w) && !isAbbr(w) && skel(w).length > 1;
/** keep the higher-priority niqqud when two sources disagree on one word (user edit > source > Phonikud > voc-lex > rules) */
export const wins = (a, b) => (PRIORITY[a] || 0) >= (PRIORITY[b] || 0);

// ---------------- chunk planning (§4.2 opening planner + ramp, LONG_CLAUSE) ----------------
export const estSec = (text, rate = 1, secPerPh = SEC_PER_PH) => stripNiqqud(text).replace(/[^\u05D0-\u05EA]/g, '').length * 1.45 * secPerPh / rate;
/** Split one prepared chunk {text, final?} into synthesis pieces. opening: seconds of audio already planned since
 *  play/skip/setRate (phrase cuts only inside the first 30 s); target: ramp target seconds for this piece. */
export function splitChunk(text, { opening = Infinity, target = 12, rate = 1, heading = false } = {}) {
  const words = text.split(/\s+/).filter(Boolean);
  if (heading) return [{ text, final: true, kind: CUT_KINDS.HEADING }];
  const pieces = []; let start = 0;
  const inOpening = () => opening + pieces.reduce((a, p) => a + estSec(p.text, rate), 0) < 30;
  while (start < words.length) {
    const rest = words.slice(start), dur = estSec(rest.join(' '), rate);
    const tgt = inOpening() ? Math.min(target, 3 + 2 * pieces.length) : 12;
    const tooManyWords = !inOpening() && rest.length > 18;
    if (dur <= Math.max(tgt, inOpening() ? 0 : 12) && !tooManyWords) { pieces.push({ text: rest.join(' '), final: true, kind: pieces.length ? (inOpening() ? CUT_KINDS.RAMP : CUT_KINDS.LONG_CLAUSE) : CUT_KINDS.COMMA }); break; }
    // cut window: [1.2 s, min(3 s, target)] in the opening, else a 6-12 s clause (or <= 18 words per K14)
    let acc = 0, lo = -1, hi = -1; const minS = inOpening() ? 1.2 : 6, maxS = inOpening() ? Math.max(1.2, Math.min(12, tgt)) : 12;
    for (let j = 0; j < rest.length - 1; j++) { acc += estSec(rest[j], rate); if (acc >= minS && lo < 0) lo = j; if (acc <= maxS) hi = j; }
    if (tooManyWords) { if (lo < 0 || lo > 17) lo = Math.min(5, rest.length - 2); hi = Math.min(hi >= lo ? hi : 17, 17); }
    const kind = inOpening() ? (pieces.length ? CUT_KINDS.RAMP : CUT_KINDS.PHRASE_OPEN) : (tooManyWords && dur <= 12 ? CUT_KINDS.K14 : CUT_KINDS.LONG_CLAUSE);
    const cut = lo >= 0 && hi >= lo ? chooseCut(rest, lo, hi, kind) : null;
    if (!cut) { pieces.push({ text: rest.join(' '), final: true, kind: CUT_KINDS.COMMA, whole: true }); break; }
    // a cut at a sentence end keeps its full stop and is final (falling intonation); any other cut is a continuation
    const head = rest.slice(0, cut.at + 1).join(' '), ends = /[.!?׃]["״”']?$/.test(head);
    pieces.push({ text: ends ? head : head.replace(/[,;:]$/, ''), final: ends, kind });
    start += cut.at + 1;
  }
  return pieces;
}
/** Carry the inline stress tags (U+05AB) of compiled speech onto a piece cut from the same text: every token of the
 *  piece that equals a tagged token without its tags takes the tagged form (in order, window ±3). The result always
 *  equals the piece once the tags are removed, as textToIPA requires for inline tags. */
export function carryPrimary(primary, text) {
  const tagged = String(primary).split(/\s+/).filter(Boolean); let t = 0;
  return String(text).split(/(\s+)/).map(tok => {
    if (!tok || /^\s+$/.test(tok)) return tok;
    for (let d = 0; d <= 3 && t + d < tagged.length; d++) {
      const g = tagged[t + d], plain = g.replace(/\u05AB/g, '');
      if (plain === tok) { t += d + 1; return g; }
      // a comma / question mark added by K14 after the word
      if (tok.length === plain.length + 1 && tok.startsWith(plain) && /[,?]$/.test(tok)) { t += d + 1; return g + tok.slice(-1); }
    }
    return tok;
  }).join('');
}
