// Routing of the two TTS settings for the divine name, plus letter-stand-ins (ידוד, יקוק).
// Display is never changed here. Speech preparation and synthesis share the matcher in tts-prep.js.
import { prepareForTTS, rewriteWrittenNames } from './tts-prep.js';
import { divineGuard } from './pro-guard.js';

export const DIVINE_NAME_MODES = ['hashem', 'adonai'];
/** Daily/library units whose main text is scripture or prayer (verses, Tehillim, siddur, Shnayim Mikra). */
export const SCRIPTURE_UNITS = new Set(['chumash', 'tehillim', 'siddur', 'shnayim', 'nachyomi']);
const isDivineMode = v => v === 'hashem' || v === 'adonai';

/** Resolve the pronunciation mode for one speech-part kind from the two settings (with legacy ttsDivine fallback). */
export function resolveDivineName(prefs, kind) {
  const v = kind === 'scripture' ? prefs?.ttsDivineScripture : prefs?.ttsDivineOral;
  if (isDivineMode(v)) return v;
  return isDivineMode(prefs?.ttsDivine) ? prefs.ttsDivine : 'hashem';
}

/**
 * Tag each speech part as 'scripture' or 'oral', in the same order ttsSegments builds `parts`:
 * the main/verse text (`repeat` times), then biurSay (Targum is scripture; other commentaries are oral),
 * then Rashi paragraphs, then the short biur.
 */
export function divinePartKinds(unit, { repeat = 1, biurSay = [], biurLabel = '', rashiCount = 0, shortBiur = false } = {}) {
  const kinds = [];
  const main = SCRIPTURE_UNITS.has(unit) ? 'scripture' : 'oral';
  for (let i = 0; i < Math.max(1, repeat || 1); i++) kinds.push(main);
  for (const x of biurSay || []) if (x) kinds.push((unit === 'shnayim' || biurLabel === 'תרגום') ? 'scripture' : 'oral');
  for (let i = 0; i < (rashiCount || 0); i++) kinds.push('oral');
  if (shortBiur) kinds.push('oral');
  return kinds;
}

export function divineNamesForParts(unit, partOpts, prefs) {
  return divinePartKinds(unit, partOpts).map(k => resolveDivineName(prefs, k));
}

/** Rewrite ידוד / יקוק (with prefixes) as יהוה so prepareForTTS applies the existing Name rule. */
export function applyDivineStandins(html) {
  return String(html).split(/(<[^>]*>)/).map((p, i) => i % 2 ? p : rewriteWrittenNames(p, { standins: true }).text).join('');
}

/** Speech preparation that also normalises ידוד / יקוק. Display must not use this. */
export function prepareSpeechForTTS(html, opt) {
  const text = prepareForTTS(html, opt);
  return opt?.guardNames ? divineGuard(text).text : text;
}
