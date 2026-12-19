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
import { PHONIKUD_MODEL } from './pro-files.js';
import { isLowMem, resetCrashes } from './pro-checks.js';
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
  const lex = await loadVoclex();
  const speaker = new ProSpeaker({
    onSegment: callbacks.onSegment,
    onState: callbacks.onState,
    onEnd: callbacks.onEnd,
    onError: callbacks.onError,
  });
  if (typeof callbacks.onNotice === 'function') speaker.onNotice = callbacks.onNotice;
  const segments = blocks.map(el => ({
    el,
    parts: [cleanFn(el, opts.emph !== false)],
  }));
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
