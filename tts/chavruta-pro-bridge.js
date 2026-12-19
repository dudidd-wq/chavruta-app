// Chavruta bridge to Codi's pro-tts engine (chitas-reader v1.0.261: BlueV3 gapless playback,
// 4 natural Hebrew voices, analyzer.js, Divine-Name guard, optional Phonikud).
import {
  PRO_VOICES,
  proSupported,
  proStatus,
  proReady,
  packBytes,
  installPro,
  installPhonikud,
  removePhonikud,
  removePro,
  loadVoclex,
  runSelfTest,
  selfTestResult,
  selfTestValid,
  threadsNow,
  terminateBlue,
  ProSpeaker,
} from './pro-voice.js';
import { prepareChavrutaSpeech } from './chavruta-speech.js';

export { prepareChavrutaSpeech };

// מילון ניקוד משלים של חברותא (נבנה מטקסטים מנוקדים של חברותא: תניא, תומר דבורה, קונטרס ומעין).
// משמש רק למילים ש־voc-lex של קודי לא מכיר, ורק כשאין ניקוד במקור ואין Phonikud.
let chvLexP = null;
export function loadChavrutaNikud() {
  chvLexP ??= fetch(new URL('./chavruta-nikud.json', import.meta.url)).then(r => (r.ok ? r.json() : null)).catch(() => null);
  return chvLexP;
}
export function mergeLex(lex, extra) {
  if (!extra) return lex;
  if (!lex) return { uni: { ...extra }, bi: {}, tri: {} };
  const uni = { ...extra, ...(lex.uni || {}) };
  return { ...lex, uni };
}
import { PHONIKUD_MODEL } from './pro-files.js';
import { isLowMem, resetCrashes } from './pro-checks.js';
import {
  prepareFollowChunks,
  letterBudget,
  applyHlNow,
  clearHlNow,
  unwrapHlChunks,
} from './tts-live-hl.js';
import {
  isChromium,
  coiStartup,
  proVoicePref,
  setProVoicePref,
  proPhonikudPrepass,
  setProPhonikudPrepass,
} from './flags.js';

export const PRO_VERSION = '1.0.261';
export const PHONIKUD_SIZE = PHONIKUD_MODEL.size;
// ---------------- live highlight inside the paragraph (tts-live-hl.js, t362u) ----------------
// Each read block is wrapped once into ~2-line display chunks (span.hl-chunk[data-hl]); the speaker's
// already-prepared speech is sliced onto those chunks (followPauseChunks in piper.js), so every queue
// item carries q.hl.id – the chunk being spoken now. Speech itself is not rewritten.
export const LIVE_HL_PREFIX = 'chv-hl-';
let liveSeq = 0;
const liveBlocks = new Set();
/** Wrap one block for live highlighting. A <tr> is wrapped cell by cell (spans never cross cells). */
export function prepareLiveBlock(el) {
  if (!el) return [];
  const prefix = LIVE_HL_PREFIX + (++liveSeq);
  liveBlocks.add(el);
  if (el.tagName === 'TR') {
    const out = [];
    [...el.children].forEach((cell, k) => out.push(...prepareFollowChunks(cell, { idPrefix: prefix + '-c' + k, maxLetters: letterBudget(cell) })));
    return out;
  }
  return prepareFollowChunks(el, { idPrefix: prefix, maxLetters: letterBudget(el) });
}
/** Wrap all read blocks for live highlighting, keeping notebook highlight ranges intact. */
export function prepareLiveBlocks(blocks) {
  restoreLiveBlocks();
  const before = notebookRanges();
  const out = blocks.map(el => { try { return prepareLiveBlock(el); } catch { return []; } });
  keepNotebookRanges(before);
  return out;
}
/** Mark the chunk with this id as being spoken now; returns the visible chunk element (or null). */
export function showLiveChunk(id, block) {
  if (!id) { clearHlNow(document); return null; }
  return applyHlNow(id, block && block.isConnected ? block : document) || applyHlNow(id, document);
}
export function clearLiveChunks() { clearHlNow(document); }
/** Remove every live-highlight wrapper and data-hl this player added, restoring the original DOM. */
export function restoreLiveBlocks() {
  clearHlNow(document);
  for (const el of liveBlocks) { try { unwrapHlChunks(el); } catch { /* detached */ } }
  liveBlocks.clear();
  document.querySelectorAll('span.hl-chunk[data-hl^="' + LIVE_HL_PREFIX + '"]').forEach(sp => {
    const p = sp.parentNode; if (!p) return;
    while (sp.firstChild) p.insertBefore(sp.firstChild, sp);
    p.removeChild(sp); p.normalize();
  });
  document.querySelectorAll('[data-hl^="' + LIVE_HL_PREFIX + '"]').forEach(n => { delete n.dataset.hl; });
  repaintNotebook();
}
/** Wrapping / unwrapping moves text nodes into or out of spans, which can move CSS Custom Highlight
 *  range boundaries (notebook marks) onto the parent element. Chavruta rebuilds those ranges from its
 *  stored anchors on 'notebookpaint', so ask it to repaint after the DOM structure changes. */
/** Snapshot of every notebook highlight range (start/end containers and offsets). */
function notebookRanges() {
  const out = [];
  try {
    if (!globalThis.CSS?.highlights) return out;
    for (const [name, hl] of CSS.highlights) if (String(name).startsWith('notebook-')) for (const r of hl) out.push([r.startContainer, r.startOffset, r.endContainer, r.endOffset]);
  } catch { /* ignore */ }
  return out;
}
/** Wrapping moves text nodes into spans. Chrome keeps a range inside a moved text node, but when the
 *  span is inserted before the node that holds the range start, that boundary can jump onto the parent.
 *  If any notebook range changed, rebuild them from the stored anchors ('notebookpaint'). */
function keepNotebookRanges(before) {
  if (!before) return;
  const after = notebookRanges();
  const same = after.length === before.length && after.every((r, i) => r.every((v, k) => v === before[i][k]));
  if (!same) repaintNotebook();
}
function repaintNotebook() {
  try { window.dispatchEvent(new Event('notebookpaint')); } catch { /* ignore */ }
}

export const LICENSE_URL = 'https://dudidd-wq.github.io/chitas-reader/voice/pro/LICENSE.blue-codec.OpenRAIL-M.txt';

export {
  PRO_VOICES,
  proSupported,
  proStatus,
  proReady,
  packBytes,
  installPro,
  installPhonikud,
  removePhonikud,
  removePro,
  runSelfTest,
  selfTestResult,
  selfTestValid,
  threadsNow,
  terminateBlue,
  isLowMem,
  isChromium,
  coiStartup,
  proVoicePref,
  setProVoicePref,
  proPhonikudPrepass,
  setProPhonikudPrepass,
  resetCrashes,
};

export const ERR_HE = {
  'pro-not-installed': 'חבילת מנוע ההקראה לא מותקנת במכשיר.',
  'pro-load-failed': 'טעינת מנוע ההקראה נכשלה. נסה שוב או רענן את הדף.',
  'pro-synth-failed': 'שגיאה בהפקת הדיבור. נסה להפעיל מחדש.',
  'pro-play-failed': 'הדפדפן חסם השמעת שמע. לחץ שוב על ▶.',
  'pro-crashed': 'מנוע ההקראה נתקע במכשיר הזה (זיכרון נמוך).',
  'pro-divine-text': 'נעצר עקב שמירה על הגיית שם השם.',
  'pro-divine-ipa': 'נעצר עקב שמירה על הגיית שם השם.',
  'pro-phonikud-timeout': 'הניקוד המשופר לקח יותר מדי זמן; ממשיכים בלעדיו.',
  'pro-phonikud-crashed': 'שגיאה בניקוד המשופר; ממשיכים בלעדיו.',
};

export function formatMB(bytes) {
  return Math.round(bytes / (1024 * 1024)) + ' MB';
}

export async function coiEnabled() {
  try {
    if (typeof caches !== 'object' || !(await caches.has('pro-state'))) return false;
    return !!(await (await caches.open('pro-state')).match('coi-device'));
  } catch {
    return false;
  }
}

export async function enableCOI() {
  if (typeof caches !== 'object') return false;
  await (await caches.open('pro-state')).put('coi-device', new Response('1'));
  navigator.serviceWorker?.controller?.postMessage?.({ type: 'coi-device' });
  location.reload();
  return true;
}

export async function disableCOI() {
  if (typeof caches !== 'object') return false;
  if (await caches.has('pro-state')) await (await caches.open('pro-state')).delete('coi-device');
  navigator.serviceWorker?.controller?.postMessage?.({ type: 'coi-device' });
  location.reload();
  return true;
}

/**
 * Install the Pro voice pack (if not already cached) and run the device self-test.
 * onProgress({ phase: 'download' | 'test', done, total, step })
 */
export async function installAndTest(onProgress = () => {}, signal) {
  const st = await proStatus();
  if (!st.pack || !st.voclex) {
    await installPro((done, total) => onProgress({ phase: 'download', done, total }), signal);
  }
  onProgress({ phase: 'test', step: 'בודק מהירות במכשיר…' });
  resetCrashes();
  const res = await runSelfTest(step => onProgress({ phase: 'test', step }));
  return res;
}

/**
 * Build a loaded ProSpeaker from Chavruta's DOM blocks.
 * @param {Element[]} blocks
 * @param {(el: Element, emph: boolean) => string} cleanFn
 * @param {{ rate?: number, proVoice?: string, emph?: boolean, havara?: string, title?: string }} opts
 * @param {{ onSegment?: Function, onState?: Function, onEnd?: Function, onError?: Function, onNotice?: Function }} callbacks
 */
export async function createProSpeaker(blocks, cleanFn, opts = {}, callbacks = {}) {
  const ready = await proReady();
  if (!ready.ok) {
    const err = new Error('pro-not-ready: ' + ready.reason);
    err.code = ready.reason;
    throw err;
  }
  const lex = mergeLex(await loadVoclex(), await loadChavrutaNikud());
  const speaker = new ProSpeaker({
    onSegment: callbacks.onSegment,
    onState: callbacks.onState,
    onEnd: callbacks.onEnd,
    onError: callbacks.onError,
  });
  if (typeof callbacks.onNotice === 'function') speaker.onNotice = callbacks.onNotice;
  const live = opts.liveHighlight !== false;
  const follows = live ? prepareLiveBlocks(blocks) : null;
  const segments = blocks.map((el, i) => {
    const f = follows ? follows[i] : null;
    return { el, parts: [prepareChavrutaSpeech(cleanFn(el, false))], hls: f && f.length ? [f] : null };
  });
  speaker.load(
    segments,
    {
      rate: opts.rate || 1,
      proVoice: opts.proVoice || proVoicePref(),
      havara: opts.havara || 'israeli',
      stress: true,
      divineName: 'hashem',
      guardNames: true,
      lex,
      phonikud: !!ready.phonikud,
      phonikudPrepass: !!ready.phonikud && proPhonikudPrepass(),
    },
    { title: opts.title || document.title || 'חברותא', album: 'חברותא' }
  );
  return speaker;
}

// Run COI startup check safely on import (handles ?no-coi=1 / ?safe=1 escape hatch)
coiStartup().catch(() => {});
