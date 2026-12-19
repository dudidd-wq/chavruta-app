// Pure checks for the pro voice (plan §4.2, K18). No DOM; unit-tested in tests/pro-voice.test.mjs.

/** Coarse runtime check of one rendered chunk: an internal silence > 1.2 s, or a length far from the IPA's expected
 *  duration. (BlueV3 predicts one duration for the whole utterance, so this cannot detect a dropped word – that is the
 *  offline T-NEG-AUDIO gate's job.) */
export function runtimeCheck(audio, sr, ipa) {
  const n = audio?.length || 0, phon = String(ipa || '').replace(/[^a-zʔʁʃʒχˈɡ]/g, '').length;
  if (!phon) return { ok: true };
  const sec = n / sr, exp = phon * 0.075;
  if (sec < exp * 0.35) return { ok: false, reason: 'too-short' };
  if (sec > exp * 3 + 1) return { ok: false, reason: 'too-long' };
  const win = Math.round(sr * 0.02); let run = 0, maxRun = 0; const lead = Math.round(sr * 0.25);
  for (let i = lead; i + win <= n - lead; i += win) { let e = 0; for (let j = i; j < i + win; j++) e += audio[j] * audio[j]; if (e / win < 1e-6) { run += win; if (run > maxRun) maxRun = run; } else run = 0; }
  if (maxRun / sr > 1.2) return { ok: false, reason: 'internal-silence' };
  return { ok: true };
}

// ---------------- crash sentinel (K18, §4.2) ----------------
export const SENTINEL_KEY = 'pro-running', CRASH_KEY = 'pro-crashes';
/** Called on open with the stale sentinel (or null). A crash is a stale sentinel whose stage is a load (*-load,
 *  including swap-load), or a working stage (synth, phonikud-run) left while the page was visible. The sentinel is
 *  written by the 5 s heartbeat and on every visibility change, so `visible` is the state at the last moment the page
 *  was alive: a page the OS ends in the background (visible:false) is never a crash; a clean stop/pause/hide clears it. */
export function isCrash(s) {
  if (!s) return false;
  if (/-load$/.test(s.stage || '')) return true;
  return !!s.visible && s.stage !== 'idle';
}
/** crash log -> state. Two crashes of a component in 24 h disable it on the device (pro voice, or Phonikud). */
export function crashState(log = [], now = Date.now()) {
  const recent = log.filter(c => now - c.ts < 24 * 3600e3);
  const n = k => recent.filter(c => (c.comp || 'pro') === k).length;
  return { proDisabled: n('pro') >= 2, phonikudDisabled: n('phonikud') >= 2, recent };
}
// The stale sentinel is examined once per page (per store): a later call in the same page must not mistake this page's
// own live sentinel (e.g. a load in progress) for a crash of a previous page.
const opened = new WeakSet();
export function sentinelOpen(store = globalThis.localStorage, now = Date.now()) {
  let log = []; try { log = JSON.parse(store.getItem(CRASH_KEY) || '[]'); } catch { log = []; }
  if (opened.has(store)) return crashState(log, now);
  opened.add(store);
  let s = null; try { s = JSON.parse(store.getItem(SENTINEL_KEY) || 'null'); } catch { s = null; }
  if (s) {
    if (isCrash(s)) log.push({ ts: now, stage: s.stage, comp: /^phonikud/.test(s.stage) ? 'phonikud' : 'pro' });
    try { store.removeItem(SENTINEL_KEY); } catch { /* storage blocked */ }
  }
  const st = crashState(log, now); try { store.setItem(CRASH_KEY, JSON.stringify(st.recent)); } catch { /* storage blocked */ }
  return st;
}
export function sentinelWrite(stage, store = globalThis.localStorage, now = Date.now(), visible = globalThis.document?.visibilityState !== 'hidden') {
  try { const prev = JSON.parse(store.getItem(SENTINEL_KEY) || 'null'); store.setItem(SENTINEL_KEY, JSON.stringify({ ts: prev?.ts ?? now, stage, hb: now, visible })); } catch { /* storage blocked */ }
}
export function sentinelClear(store = globalThis.localStorage) { try { store.removeItem(SENTINEL_KEY); } catch { /* blocked */ } }
export function resetCrashes(store = globalThis.localStorage) { try { store.removeItem(CRASH_KEY); } catch { /* blocked */ } }

// ---------------- device class (§4.2 memory) ----------------
export function isIOS(nav = globalThis.navigator || {}) {
  const ua = nav.userAgent || ''; return /iP(hone|ad|od)/i.test(ua) || (/Macintosh/i.test(ua) && (nav.maxTouchPoints || 0) > 1);
}
/** lowMem = iOS, or deviceMemory unknown / < 8 (Firefox, Safari report nothing) */
export const isLowMem = (nav = globalThis.navigator || {}) => isIOS(nav) || !(nav.deviceMemory >= 8);
export const isMobile = (nav = globalThis.navigator || {}) => isIOS(nav) || /Android|Mobile/i.test(nav.userAgent || '');

// ---------------- runtime governor (§4.2) ----------------
/** EWMA (α = 0.3) of RTF per chunk and the step policy: open at the voice's minimum approved steps; step down when
 *  EWMA > 0.85, or – after a 3-chunk warm-up – when the buffer is starving (< max(6, 1.25·next·EWMA)); never below the
 *  minimum (then warn once); step up only at a paragraph boundary, after 60 s with
 *  EWMA < 0.6, and only if the predicted EWMA at the next steps is <= 0.75. In interleaved-serial mode, no step-up. */
export class Governor {
  constructor(approved = [4], { serial = false } = {}) { this.approved = [...approved].sort((a, b) => a - b); this.steps = this.approved[0]; this.ewma = null; this.serial = serial; this.calmSec = 0; this.warned = false; this.n = 0; }
  reset() { this.steps = this.approved[0]; this.calmSec = 0; this.n = 0; } // play / skip / setRate
  observe(rtf, audioSec) {
    this.n++;
    this.ewma = this.ewma == null ? rtf : 0.3 * rtf + 0.7 * this.ewma;
    this.calmSec = this.ewma < 0.6 ? this.calmSec + audioSec : 0;
    return this.ewma;
  }
  /** decide at a boundary; paragraph: whether it is a paragraph boundary; buffered: seconds buffered; next: next chunk seconds */
  decide({ paragraph = false, buffered = 0, next = 6 } = {}) {
    const i = this.approved.indexOf(this.steps);
    const starving = this.n >= 3 && buffered < Math.max(6, 1.25 * next * this.ewma);
    const low = this.ewma != null && (this.ewma > 0.85 || starving);
    if (low) { if (i > 0) { this.steps = this.approved[i - 1]; this.calmSec = 0; return 'down'; } if (!this.warned) { this.warned = true; return 'warn'; } return 'hold'; }
    if (!this.serial && paragraph && i < this.approved.length - 1 && this.calmSec >= 60) {
      const pred = this.ewma * this.approved[i + 1] / this.steps; // RTF scales ~linearly with flow steps
      if (pred <= 0.75 && buffered >= Math.max(6, 1.25 * next * pred)) { this.steps = this.approved[i + 1]; this.calmSec = 0; return 'up'; }
    }
    return 'hold';
  }
}
