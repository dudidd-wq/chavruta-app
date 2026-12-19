// Pro read-aloud voice (plan §4.1–§4.2): BlueV3 on the device, analysed text (analyzer.js), optional Phonikud.
// Hidden behind flags.js (pro: hidden) – nothing here runs, downloads or changes behaviour until the reader unlocks it,
// installs the pack and passes the self-test. Files: 'voice-pro-v1' cache only (separate from Piper's 'voice-v1').
import { PiperSpeaker, floatToWavBlob, synthWithPiper, voiceStatus } from './piper.js';
import { PRO_PACK, VOCLEX, PHONIKUD_VOCAB, PHONIKUD_MODEL } from './pro-files.js';
import { VOICE_FILES } from './voice-files.js';
import { analyze, splitChunk, estSec, CUT_KINDS, phonikudInput, alignPhonikud, needsPhonikud, carryPrimary, skel } from './analyzer.js';
import { chunkForPhonikud } from './phonikud-core.js';
import { hasUnresolvedEin } from './pro-guard.js';
import { Sha256 } from './pro-sha256.js';
import { Governor, sentinelWrite, sentinelClear, sentinelOpen, SENTINEL_KEY, CRASH_KEY, isLowMem, isIOS, isMobile } from './pro-checks.js';

export const PRO_CACHE = 'voice-pro-v1';
/** In-player interleaved-serial Phonikud swaps are disabled: ARM run 47979515537 measured peak renderer RSS 1937-1984 MB
 *  even with 1.5 s settle (single swap 1972 MB, > 1.4 GB cap). Per plan §7.1, serial K9(f) failed and Phonikud runs only
 *  as a pre-pass before BlueV3 loads. Kept unit-tested via opts.serialSwap for a future .ort model. */
export const SERIAL_SWAP = false;
export const PREPASS_MAX_CHARS = 3000;
const unsafePronunciation = code => code === 'divine-text' || code === 'divine-ipa' || code === 'geresh-bare' || code === 'ein-unresolved';
/** 2 male + 2 female (plan §4.4), unique Hebrew display names (never "נועה" – Piper's noa). Choice from G0:
 *  T-ACOUSTIC pilot at 4 steps (daniel 35/40, jonathan 33, noa 32, yael 29) and CER (noa 0.052, yael 0.064). */
export const PRO_VOICES = [
  { id: 'daniel', gender: 'male', name: 'אליהו' }, { id: 'jonathan', gender: 'male', name: 'שמעון' },
  { id: 'yael', gender: 'female', name: 'רחל' }, { id: 'noa', gender: 'female', name: 'שרה' },
];
/** approved flow steps per voice (G0: 4 steps keep CER within +0.005; 6/8 better quality, slower) – minimum first */
export const APPROVED_STEPS = { daniel: [4, 6, 8], jonathan: [4, 6, 8], yael: [4, 6, 8], noa: [4, 6, 8] };
export const RTF_MAX = 0.8;
const abs = u => new URL(u, document.baseURI).href;
const SHARED = ['ort', 'wasm', 'stress'];
export const packBytes = () => Object.values(PRO_PACK).reduce((a, f) => a + f.size, 0) + VOCLEX.size + PHONIKUD_VOCAB.size + SHARED.reduce((a, k) => a + VOICE_FILES[k].size, 0);

/** Can this browser run the pro voice? 64-bit is checked asynchronously in proBitness(). */
export function proSupported() {
  return typeof WebAssembly === 'object' && typeof Worker === 'function' && typeof caches === 'object' && !!(globalThis.AudioContext || globalThis.webkitAudioContext) && typeof BigInt64Array === 'function';
}
export async function proBitness() {
  try { const v = await navigator.userAgentData?.getHighEntropyValues?.(['bitness']); if (v?.bitness) return Number(v.bitness); } catch { /* not exposed */ }
  // a shared memory grown to 256 MB (as the threaded runtime does); a failure under memory pressure is not proof of a
  // 32-bit browser: "unknown" (null), tested again next time – never a permanent "32 סיביות"
  try { const m = new WebAssembly.Memory({ initial: 1, maximum: 4096, shared: typeof SharedArrayBuffer === 'function' }); m.grow(4095); return 64; } catch { return null; }
}
async function has(c, url) { return !!(await c.match(abs(url))); }
export async function proStatus() {
  const st = { pack: false, voclex: false, phonikud: false };
  if (typeof caches !== 'object') return st;
  try {
    const c = await caches.open(PRO_CACHE);
    st.pack = (await Promise.all([...Object.values(PRO_PACK).map(f => has(c, f.url)), ...SHARED.map(k => has(c, VOICE_FILES[k].url))])).every(Boolean);
    st.voclex = await has(c, VOCLEX.url);
    st.phonikud = !!(await c.match(PHONIKUD_MODEL.url)) && await has(c, PHONIKUD_VOCAB.url);
  } catch { /* storage blocked */ }
  return st;
}
// the ORT bundle is imported as a module from this cache: it must carry a JavaScript MIME type (strict module MIME check)
export const mimeOf = url => { const p = String(url).split('?')[0]; return /\.m?js$/.test(p) ? 'text/javascript' : /\.wasm$/.test(p) ? 'application/wasm' : /\.json$/.test(p) ? 'application/json' : 'application/octet-stream'; };
export const STAGING = 'voice-pro-tmp';
/** fetch -> hash while streaming into a staging cache -> verify size and SHA-256 -> copy into the pack cache.
 *  One reader (a TransformStream hashes each chunk on its way to the cache: no tee, no unbounded buffer, no second
 *  in-memory copy of a 308 MB file). The service worker never serves the staging cache, so an unverified file is never
 *  read, and a tab that dies mid-way leaves only a staging entry (deleted on the next install). */
async function fetchVerified(c, url, f, onBytes, signal) {
  const r = await fetch(url, { cache: 'no-store', signal });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const h = new Sha256(); let n = 0; const tmp = await caches.open(STAGING);
  const headers = { 'Content-Type': mimeOf(url) };
  try {
    if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); h.update(b); n = b.length; onBytes(n); await tmp.put(url, new Response(b, { headers })); }
    else {
      const hashing = new TransformStream({ transform(chunk, ctl) { h.update(chunk); n += chunk.length; onBytes(chunk.length); ctl.enqueue(chunk); } });
      await tmp.put(url, new Response(r.body.pipeThrough(hashing), { headers }));
    }
    if (n !== f.size || (f.sha256 && h.hex() !== f.sha256)) throw new Error(n !== f.size ? `size mismatch (${n})` : 'checksum mismatch');
    const ok = await tmp.match(url); if (!ok) throw new Error('staging lost');
    await c.put(url, new Response(ok.body, { headers }));
  } finally { await tmp.delete(url).catch(() => {}); }
}
async function storageCheck(need) {
  try { const e = await navigator.storage?.estimate?.(); if (e && e.quota && e.quota - e.usage < need * 1.1) throw Object.assign(new Error('quota'), { code: 'quota' }); } catch (e) { if (e.code === 'quota') throw e; }
}
/** Download (once) the pro pack + voc-lex. Shared ORT files are copied from Piper's cache when present (no second download). */
export async function installPro(onProgress = () => {}, signal) {
  const total = packBytes(); await storageCheck(total); await caches.delete(STAGING).catch(() => {});
  const c = await caches.open(PRO_CACHE), piper = await caches.open('voice-v1'); let done = 0;
  const step = n => { done += n; onProgress(Math.min(done, total), total); };
  for (const k of SHARED) {
    const url = abs(VOICE_FILES[k].url);
    if (await c.match(url)) { step(VOICE_FILES[k].size); continue; }
    // Piper's copy was verified when Piper installed it; re-stored with the module MIME type the import needs
    const m = await piper.match(url); if (m) { await c.put(url, new Response(m.body, { headers: { 'Content-Type': mimeOf(url) } })); step(VOICE_FILES[k].size); continue; }
    await fetchVerified(c, url, { size: VOICE_FILES[k].size, sha256: VOICE_FILES[k].sha256 }, step, signal);
  }
  for (const f of [...Object.values(PRO_PACK), VOCLEX, PHONIKUD_VOCAB]) { const url = abs(f.url); if (await c.match(url)) { step(f.size); continue; } await fetchVerified(c, url, f, step, signal); }
  const want = new Set([...Object.values(PRO_PACK), VOCLEX, PHONIKUD_VOCAB].map(f => abs(f.url)).concat(SHARED.map(k => abs(VOICE_FILES[k].url)), [PHONIKUD_MODEL.url]));
  for (const req of await c.keys()) if (!want.has(req.url)) await c.delete(req); // older file versions
  try { await navigator.storage?.persist?.(); } catch { /* optional */ }
}
/** Optional Phonikud (308 MB, from Hugging Face, pinned commit, SHA-256 checked). Only on regular devices (not lowMem/iOS). */
export async function installPhonikud(onProgress = () => {}, signal) {
  if (isLowMem()) throw Object.assign(new Error('Phonikud is not offered on this device'), { code: 'lowmem' });
  await storageCheck(PHONIKUD_MODEL.size);
  const c = await caches.open(PRO_CACHE); let done = 0;
  await fetchVerified(c, PHONIKUD_MODEL.url, PHONIKUD_MODEL, n => { done += n; onProgress(done, PHONIKUD_MODEL.size); }, signal);
}
export async function removePhonikud() { const c = await caches.open(PRO_CACHE); await c.delete(PHONIKUD_MODEL.url); }
export async function removePro() { terminateBlue(); await caches.delete(PRO_CACHE); await caches.delete(STAGING).catch(() => {}); try { localStorage.removeItem(SELFTEST_KEY); } catch { /* blocked */ } }

let lexP = null;
export function loadVoclex() { lexP ??= caches.open(PRO_CACHE).then(c => c.match(abs(VOCLEX.url))).then(r => r ? r.json() : null).catch(() => null); return lexP; }

// ---------------- workers ----------------
let blue = null, blueReady = null, blueThreads = 0, blueIdleTimer, seq = 0; const pending = new Map();
// The swap lock (§4.1.8): BlueV3 and Phonikud are never alive together. While a Phonikud pass runs, getBlue() waits
// for it; runPhonikud() terminates BlueV3 before it loads.
let phLock = null;
/** worker crashes in this page (K18): the second one stops the pro voice for the session */
export const workerCrashes = { n: 0 };
const err = (code, message = code) => Object.assign(new Error(message), { code });
export function getBlue(threads = Math.min(selfTestResult()?.threads || 4, threadsNow())) {
  clearTimeout(blueIdleTimer);
  if (phLock) return phLock.then(() => getBlue(threads));
  if (blue && blueThreads === threads) return blueReady;
  terminateBlue(); blueThreads = threads;
  sentinelWrite('blue-load');
  blue = new Worker(new URL('./blue-worker.js', import.meta.url), { type: 'module' });
  blueReady = new Promise((res, rej) => {
    blue.onmessage = ({ data: m }) => {
      if (m.type === 'ready') { sentinelWrite(stageNow()); res(m); }
      else if (m.type === 'error' && m.id == null) { rej(err(m.code, m.message)); terminateBlue('crashed'); }
      else { const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.type === 'error' ? p.rej(err(m.code, m.message)) : p.res(m); }
    };
    // a worker-level error (out of memory, a WASM abort) is a crash, never mistaken for a swap: recorded (K18), and the
    // pending requests fail with 'crashed' (fetchChunk does not resend those)
    blue.onerror = e => { workerCrashes.n++; recordCrash('pro', 'worker'); rej(err('crashed', e.message || 'worker error')); terminateBlue('crashed'); };
  });
  blue.postMessage({ type: 'init', threads });
  return blueReady;
}
/** code: why the worker goes – 'terminated-by-swap' (a Phonikud pass; requests are resent after it), 'crashed', or
 *  'released' (idle / page hidden / delete). */
export function terminateBlue(code = 'released') { blue?.terminate(); blue = null; blueReady = null; blueThreads = 0; for (const p of pending.values()) p.rej(err(code)); pending.clear(); }
export const blueAlive = () => !!blue;
function blueCall(msg) { const id = ++seq; return new Promise((res, rej) => { if (!blue) { rej(err('released')); return; } pending.set(id, { res, rej }); blue.postMessage({ ...msg, id }); }); }
export async function proIPA(text, opts = {}) { await getBlue(); return blueCall({ type: 'ipa', text, ...opts }); }
// the sentinel stage shown by whoever owns the pro workers right now (a playing speaker sets its own)
let stageOwner = null, activePhAbort = null;
const stageNow = () => stageOwner?.stage || 'synth';
function abortPhonikud() { activePhAbort?.abort(); }
function recordCrash(comp, stage) { try { const log = JSON.parse(localStorage.getItem(CRASH_KEY) || '[]'); log.push({ ts: Date.now(), stage, comp }); localStorage.setItem(CRASH_KEY, JSON.stringify(log.slice(-20))); } catch { /* storage blocked */ } }

/** One Phonikud pass in its own worker; the worker is terminated afterwards (WASM memory never shrinks).
 *  Takes the swap lock: BlueV3 is terminated first and cannot load until the pass ends. A watchdog (timeoutMs) and
 *  optional AbortSignal end a hung or cancelled load/run immediately: the worker is terminated and the call fails with
 *  'phonikud-timeout' or 'phonikud-aborted'. Input is stripped of all marks here as well as in the worker (§4.1.2). */
export async function runPhonikud(sentences, { threads = 4, timeoutMs = 120000, keepSentinel = false, onProgress, signal } = {}) {
  if (signal?.aborted) throw err('phonikud-aborted');
  while (phLock) await phLock.catch(() => {});
  if (signal?.aborted) throw err('phonikud-aborted');
  let release; phLock = new Promise(r => { release = r; });
  terminateBlue('terminated-by-swap');
  const w = new Worker(new URL('./phonikud-worker.js', import.meta.url), { type: 'module' });
  const ac = new AbortController(); activePhAbort = ac;
  const onSig = () => ac.abort();
  signal?.addEventListener('abort', onSig, { once: true });
  let timer, rejAbort;
  const dog = new Promise((_, rej) => { timer = setTimeout(() => rej(err('phonikud-timeout')), timeoutMs); });
  const abortP = new Promise((_, rej) => { rejAbort = rej; ac.signal.addEventListener('abort', () => { w.terminate(); rej(err('phonikud-aborted')); }, { once: true }); });
  if (ac.signal.aborted) { w.terminate(); rejAbort(err('phonikud-aborted')); }
  const call = msg => Promise.race([dog, abortP, new Promise((res, rej) => { w.onmessage = ({ data: m }) => m.type === 'error' ? rej(err(m.code, m.message)) : res(m); w.onerror = e => { recordCrash('phonikud', 'worker'); rej(err('phonikud-crashed', e.message || 'phonikud worker')); }; w.postMessage(msg); })]);
  try {
    sentinelWrite('phonikud-load'); if (stageOwner) stageOwner.stage = 'phonikud-load';
    const r = await call({ type: 'init', threads });
    sentinelWrite('phonikud-run'); if (stageOwner) stageOwner.stage = 'phonikud-run';
    const clean = sentences.map(x => String(x).replace(/[\u0591-\u05C7]/g, ''));
    if (!onProgress || clean.length <= 4) {
      const o = await call({ type: 'run', id: 1, sentences: clean });
      onProgress?.(clean.length, clean.length);
      return { out: o.out, loadMs: r.ms, runMs: o.ms };
    }
    const out = []; let runMs = 0, id = 1;
    for (let k = 0; k < clean.length; k += 4) {
      if (ac.signal.aborted) throw err('phonikud-aborted');
      const o = await call({ type: 'run', id: id++, sentences: clean.slice(k, k + 4) });
      out.push(...o.out); runMs += o.ms || 0;
      onProgress(Math.min(clean.length, k + 4), clean.length);
    }
    return { out, loadMs: r.ms, runMs };
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', onSig); if (activePhAbort === ac) activePhAbort = null; w.terminate(); if (!keepSentinel) sentinelClear(); phLock = null; release(); }
}

// ---------------- self-test (§4.2) ----------------
export const SELFTEST_KEY = 'pro-selftest';
export function selfTestResult() { try { return JSON.parse(localStorage.getItem(SELFTEST_KEY) || 'null'); } catch { return null; } }
const TEST_SHORT = 'לֹא תַעֲשֶׂה לְךָ פֶסֶל וְכָל תְּמוּנָה.';
const TEST_LONG = 'וְהָאָרֶץ הָיְתָה תֹהוּ וָבֹהוּ, וְחֹשֶׁךְ עַל פְּנֵי תְהוֹם, וְרוּחַ אֱלֹהִים מְרַחֶפֶת עַל פְּנֵי הַמָּיִם. וַיֹּאמֶר אֱלֹהִים יְהִי אוֹר, וַיְהִי אוֹר.';
/** WASM threads tried: 2 and min(4, cores) under COI (the fastest wins – small cores can slow a synchronised pool), else 1.
 *  RTF warm on two lengths, judged by the slower; pass = RTF <= 0.8 at the minimum approved steps. */
export const PACK_VERSION = 'v3.0.1-q1';
export async function runSelfTest(onStep = () => {}) {
  if (stageOwner?.state === 'playing' || phLock) throw err('playing', 'עצור את ההקראה לפני הבדיקה העצמית');
  const coi = globalThis.crossOriginIsolated === true, hc = navigator.hardwareConcurrency || 2;
  const cands = coi ? [...new Set([2, Math.min(4, hc)])] : [1];
  const res = { ts: Date.now(), coi, pack: PACK_VERSION, bitness: await proBitness(), tried: [] };
  if (res.bitness === 32) { res.ok = false; res.reason = '32bit'; try { localStorage.setItem(SELFTEST_KEY, JSON.stringify(res)); } catch { /* blocked */ } return res; }
  try { return await selfTestRuns(res, cands, onStep); } finally { if (!stageOwner) { sentinelClear(); terminateBlue('released'); } }
}
async function selfTestRuns(res, cands, onStep) {
  for (const th of cands) {
    onStep(`בודק ${th} תהליכונים…`);
    const ready = await getBlue(th);
    const rtfOf = async t => { const r = await blueCall({ type: 'synth', text: t, voice: 'daniel', steps: 4 }); return { rtf: r.ms / 1000 / (r.audio.length / r.sampleRate), sec: r.audio.length / r.sampleRate, ipa: r.ipa }; };
    await rtfOf(TEST_SHORT); // warm-up
    const a = await rtfOf(TEST_SHORT), b = await rtfOf(TEST_LONG);
    res.tried.push({ threads: ready.threads, coi: ready.coi, loadMs: ready.ms, rtfShort: +a.rtf.toFixed(3), rtfLong: +b.rtf.toFixed(3), secPerPh: +(b.sec / b.ipa.length).toFixed(4) });
  }
  const best = res.tried.reduce((x, y) => (Math.max(y.rtfShort, y.rtfLong) < Math.max(x.rtfShort, x.rtfLong) ? y : x));
  Object.assign(res, { threads: best.threads, rtf: Math.max(best.rtfShort, best.rtfLong), secPerPh: best.secPerPh, steps: 4 });
  res.ok = res.rtf <= RTF_MAX; if (!res.ok) res.reason = 'slow';
  try { localStorage.setItem(SELFTEST_KEY, JSON.stringify(res)); } catch { /* blocked */ }
  return res;
}
/** threads this page can give the worker now */
export const threadsNow = () => (globalThis.crossOriginIsolated === true && typeof SharedArrayBuffer === 'function' ? Math.min(4, navigator.hardwareConcurrency || 2) : 1);
/** Is a stored self-test still this device's verdict? Only if it was measured in the same isolation state with no more
 *  threads than exist now, for the same pack. After the coi kill switch, or a lost marker, the voice is tested again
 *  (a 4-thread pass would otherwise run on 1 thread with constant gaps). */
export function selfTestValid(t, { coi = globalThis.crossOriginIsolated === true, threads = threadsNow() } = {}) {
  if (!t) return false;
  if (t.pack && t.pack !== PACK_VERSION) return false;
  if (!!t.coi !== coi) return false;
  if (t.ok && (t.threads || 1) > threads) return false;
  return true;
}
/** Is the pro voice usable here now (installed, self-test passed, not disabled by two crashes in 24 h)? */
export async function proReady() {
  if (!proSupported()) return { ok: false, reason: 'unsupported' };
  const crash = sentinelOpen(); if (crash.proDisabled) return { ok: false, reason: 'crashes' };
  const st = await proStatus(); if (!st.pack) return { ok: false, reason: 'not-installed' };
  if (workerCrashes.n >= 2) return { ok: false, reason: 'crashes' };
  const t = selfTestResult();
  if (!selfTestValid(t)) return { ok: false, reason: 'no-selftest' };
  if (!t.ok) return { ok: false, reason: t.reason || 'slow' };
  return { ok: true, phonikud: st.phonikud && !crash.phonikudDisabled && !isLowMem() };
}

// ---------------- the speaker ----------------
/** Wait for WASM memory to settle after worker termination (§4.1.8 (3)): polls measureUserAgentSpecificMemory
 *  when available (COI Chrome) until memory drops or maxMs elapses, otherwise waits maxMs. */
async function settleMemory(maxMs = 1500) {
  if (maxMs <= 0) return;
  const measure = globalThis.performance?.measureUserAgentSpecificMemory;
  if (typeof measure !== 'function') { await new Promise(r => setTimeout(r, maxMs)); return; }
  const end = performance.now() + maxMs; let prev = Infinity;
  while (performance.now() < end) {
    try { const m = await measure.call(performance); if (m?.bytes <= prev && prev < Infinity) return; prev = m?.bytes ?? prev; } catch { break; }
    const left = end - performance.now(); if (left <= 0) break;
    await new Promise(r => setTimeout(r, Math.min(250, left)));
  }
}
/** Interleaved-serial / pre-pass Phonikud parameters (§4.1.8): T = measured swap cost + 3 s; scaled by measured threads. */
export function swapPlan({ loadMs = 2500, msPer82, blueLoadMs = 2500, settleMs = 1500, threads } = {}, blockChars = 900) {
  const th = Math.max(1, Math.min(4, threads || threadsNow()));
  const per82 = msPer82 ?? Math.round(600 * (4 / th));
  const runMs = Math.ceil(blockChars / 80) * per82, costSec = (loadMs + runMs + settleMs + blueLoadMs) / 1000;
  return { T: costSec + 3, costSec, prepassSec: (loadMs + runMs) / 1000 };
}
/** cycle feasibility (§4.1.8 (4)): D = (swap time + BlueV3 synthesis of the block) / the block's audio. > 0.85: the swap
 *  cannot keep ahead of playback – switch to pre-pass mode (Phonikud off for this reading, with a notice). */
export const cycleD = ({ swapSec, blockAudioSec, rtf }) => (swapSec + (rtf || 0) * blockAudioSec) / Math.max(1, blockAudioSec);
const hebWordsNeedingNiqqud = t => (String(t).match(/[\u05D0-\u05EA][\u05D0-\u05EA\u0591-\u05C7"״׳']*/g) || []).filter(needsPhonikud);
const WORD_CORE = /^[^\u05D0-\u05EA]+|[^\u05D0-\u05EA\u0591-\u05C7"״׳']+$/g;
/** Re-point the Hebrew words of one piece from a new analysis of its entry. The pieces of an entry hold, in order, exactly
 *  the analysis' words (pieces are cut from ana.text), so a running word index maps piece words to analysis words.
 *  Only words the new analysis took from Phonikud change. Returns {text, next}. */
export function repointPiece(text, words, from) {
  let k = from;
  const out = String(text).split(/(\s+)/).map(tok => {
    if (!/[\u05D0-\u05EA]/.test(tok)) return tok;
    const core = tok.replace(WORD_CORE, ''), w = words[k];
    if (!w || skel(core) !== skel(w.niq)) { k++; return tok; }
    k++; return w.src === 'phonikud' ? tok.replace(core, w.niq) : tok;
  }).join('');
  return { text: out, next: k };
}

/** 1.0.261: every BlueV3 chunk carries ~0.1-0.2 s of leading silence and ~0.06-0.45 s of trailing silence. Played one
 *  chunk after another, that silence (plus the hand-off) was heard as a hiccup at every chunk boundary, also in the
 *  middle of a sentence split by the opening planner. Trim the edges to a short margin (8 ms in, 20 ms out – soft
 *  onsets and releases kept) before the chunk is played; the intended pauses stay in the appended gap (q.gap). */
export function trimSilence(audio, sampleRate, { lead = 0.008, tail = 0.02, rel = 0.02, floor = 0.003 } = {}) {
  const n = audio?.length || 0; if (!n || !sampleRate) return audio;
  const win = Math.max(1, Math.round(sampleRate * 0.005)), frames = [];
  for (let s = 0; s < n; s += win) { let e = 0; const end = Math.min(n, s + win); for (let j = s; j < end; j++) e += audio[j] * audio[j]; frames.push(Math.sqrt(e / (end - s))); }
  const peak = Math.max(...frames); if (!(peak > 0)) return audio;
  const th = Math.max(floor, peak * rel);
  let a = 0; while (a < frames.length && frames[a] < th) a++;
  if (a >= frames.length) return audio; // nothing above the threshold: leave as it is
  let b = frames.length - 1; while (b > a && frames[b] < th) b--;
  const start = Math.max(0, a * win - Math.round(lead * sampleRate));
  const end = Math.min(n, (b + 1) * win + Math.round(tail * sampleRate));
  if (start === 0 && end === n) return audio;
  const out = audio.slice(start, end), fade = Math.min(Math.round(sampleRate * 0.004), out.length >> 1);
  // edges that were cut inside the margin fade quickly, so a cut never clicks
  if (start > 0) for (let k = 0; k < fade; k++) out[k] *= k / fade;
  if (end < n) for (let k = 0; k < fade; k++) out[out.length - 1 - k] *= k / fade;
  return out;
}
const trimmed = m => { if (m && m.audio?.length && !m.edgeTrimmed) { m.audio = trimSilence(m.audio, m.sampleRate); m.edgeTrimmed = true; } return m; };
/** phones: the pro voice plays through one <audio> element (screen-off / lock screen keep playing). A MediaStream from
 *  Web Audio fed into that element keeps this, and lets chunks be scheduled sample-exactly one after another. */
export const streamPlaybackSupported = () => typeof HTMLMediaElement === 'function' && 'srcObject' in HTMLMediaElement.prototype && typeof AudioContext === 'function' && typeof AudioContext.prototype.createMediaStreamDestination === 'function';

export class ProSpeaker extends PiperSpeaker {
  get isPro() { return true; }
  /** opts: Piper opts + proVoice (id), proMale/proFemale, lex (voc-lex), phonikud (bool: allowed and installed) */
  load(segments, opts, meta) {
    super.load(segments, opts, meta);
    this.voiceId = opts.proVoice || 'daniel';
    this.useSerialSwap = opts.serialSwap ?? SERIAL_SWAP;
    const wantPh = !!opts.phonikud && (!!opts.phonikudPrepass || this.useSerialSwap);
    this.gov = new Governor(APPROVED_STEPS[this.voiceId] || [4], { serial: this.useSerialSwap && !!opts.phonikud });
    const st = selfTestResult(); this.secPerPh = st?.secPerPh || undefined;
    this.rtfShort = st?.tried?.find(x => x.threads === st.threads)?.rtfShort || st?.rtf || 0.45;
    this.fallbacks = 0; this.estimated = 0; this.exhausted = 0; this.guarded = 0; this.swaps = 0; this.unknownIpa = 0;
    this.stage = 'synth'; this.played = -1; this.prepassDone = false; this.crashRetried = new Set();
    // analysis (layer A) of every entry: niqqud source per word, punctuation for synthesis, then LONG_CLAUSE cuts
    const out = [];
    this.queue.forEach((q, k) => {
      const ana = analyze(q.text, { lex: opts.lex, edits: opts.edits });
      this.estimated += ana.words.filter(w => w.estimated).length;
      const needPh = wantPh && hebWordsNeedingNiqqud(q.text).length > 0;
      const pieces = splitChunk(ana.text, { opening: Infinity, rate: opts.rate || 1, heading: !!q.heading });
      let wi = 0;
      pieces.forEach((p, j) => {
        const n = (p.text.match(/\S+/g) || []).filter(t => /[\u05D0-\u05EA]/.test(t)).length;
        out.push({ ...q, text: p.text, acc: pieceAcc(q.acc, p.text), src: q.text, ana, w0: wi, final: p.final, kind: p.kind, frac: q.frac + (j ? 1e-6 * j : 0), gap: j === pieces.length - 1 ? q.gap : 0, entry: k, ph: needPh ? 'todo' : 'none', replanned: false });
        wi += n;
      });
    });
    this.queue = out; this.planOpening(0);
  }
  /** opening planner (§4.2): phrase cuts (PHRASE_OPEN / RAMP via chooseCut) for the first 30 s after play/skip/setRate */
  planOpening(i) {
    let acc = 0, changed = false; const rate = this.opts.rate || 1;
    const firstTarget = Math.max(1.2, Math.min(3, (1.3 - 0.1) / Math.max(0.25, this.rtfShort || 0.45)));
    for (let k = i; k < this.queue.length && acc < 30; ) {
      const q = this.queue[k];
      if (q.replanned || q.kind === CUT_KINDS.HEADING) { acc += estSec(q.text, rate); k++; continue; }
      const pieces = splitChunk(q.text, { opening: acc, target: acc === 0 ? firstTarget : 12, rate });
      let wi = q.w0 || 0;
      const repl = pieces.map((p, j) => {
        const r = { ...q, text: p.text, acc: pieceAcc(q.acc, p.text), w0: wi, final: j < pieces.length - 1 ? p.final : q.final, kind: p.kind, gap: j === pieces.length - 1 ? q.gap : 0, replanned: true };
        wi += (p.text.match(/\S+/g) || []).filter(t => /[\u05D0-\u05EA]/.test(t)).length; return r;
      });
      this.queue.splice(k, 1, ...repl); changed = changed || repl.length > 1;
      acc += repl.reduce((a, p) => a + estSec(p.text, rate), 0); k += repl.length;
    }
    // queue indices moved: every buffered chunk is dropped (the audio map is keyed by index); a running request is
    // cancelled so it is never played for the wrong index
    if (changed) this.dropAudio(-1);
  }
  dropAudio(from) { for (const [k, p] of this.audio || []) if (parseInt(k) > from) { if (p.st) p.st.cancelled = true; this.audio.delete(k); } }
  startAt(segIndex = 0, queueIndex) {
    if (Number.isInteger(queueIndex) && queueIndex >= 0 && queueIndex < this.queue.length) this.i = queueIndex;
    else { const k = this.queue.findIndex(q => q.si >= segIndex); this.i = k < 0 ? 0 : k; }
    this.planOpening(this.i); this.played = this.i - 1; this.play();
  }
  usesForegroundAudio() { return isMobile() || !!this.opts.lockscreen && isIOS(); } // (3ב) <audio> for the pro voice on every phone
  play() {
    if (!this.queue.length) return false;
    if (this.state === 'playing') return true;
    if (workerCrashes.n >= 2) { this.fail('pro-crashed'); return false; }
    if (!this.usesForegroundAudio()) this.ctx();
    this.state = 'playing'; this.onState?.('playing'); this.mediaSession(true); this.gov.reset();
    this.played = Math.min(this.played, this.i - 1); clearTimeout(blueIdleTimer); stageOwner = this;
    // the heartbeat writes this speaker's current stage (a swap's 'phonikud-run' is never overwritten with 'synth')
    clearInterval(this.hb); this.hb = setInterval(() => sentinelWrite(this.stage), 5000); this.hb.unref?.();
    const start = this.starting = this.token = Symbol();
    // never load BlueV3 while a Phonikud pass is alive (getBlue waits on the swap lock; play waits on pre-pass/swap too)
    (async () => {
      while (this.swapping) await this.swapping.catch(() => {});
      if (this.token !== start) return;
      if (this.opts.phonikud && this.opts.phonikudPrepass && !this.prepassDone && this.queue.some(q => q.ph === 'todo')) {
        await this.runPrepass();
        if (this.token !== start) return;
      }
      if (workerCrashes.n >= 2) throw err('crashed');
      await getBlue();
    })().then(() => {
      if (this.token === start) this.speakCurrent();
    }, e => {
      if (this.token === start) this.fail('pro-' + (e.code || 'load-failed'));
    });
    return true;
  }
  /** Pre-pass Phonikud mode (§7.1, ARM run 47979515537): run Phonikud on unpointed entries (capped at PREPASS_MAX_CHARS)
   *  BEFORE BlueV3 loads; cancellable via pause/stop/pagehide/visibilitychange. */
  async runPrepass() {
    if (this.swapping) return this.swapping;
    this.swapping = (async () => {
      terminateBlue('terminated-by-swap');
      const allEntries = [...new Set(this.queue.slice(this.i).filter(q => q.ph === 'todo').map(q => q.entry))];
      if (!allEntries.length) { this.prepassDone = true; return; }
      const entries = [], inputs = []; let totalChars = 0, truncated = false;
      for (const e of allEntries) {
        const inp = phonikudInput(this.queue.find(q => q.entry === e).src);
        if (entries.length && totalChars + inp.length > PREPASS_MAX_CHARS) { truncated = true; break; }
        const clipped = !entries.length && inp.length > PREPASS_MAX_CHARS ? inp.slice(0, PREPASS_MAX_CHARS) : inp;
        if (clipped.length < inp.length) truncated = true;
        entries.push(e); inputs.push(clipped); totalChars += clipped.length;
      }
      if (truncated) {
        const covered = new Set(entries);
        for (const q of this.queue) if (q.ph === 'todo' && !covered.has(q.entry)) q.ph = 'none';
      }
      const plan = swapPlan(this.swapStats || {}, totalChars);
      const estSecTotal = Math.max(1, Math.round(plan.prepassSec));
      this.onNotice?.(`משפר ניקוד לפני הקראה (לא בזמן אמת) – בערך ${estSecTotal} שנ' (0/${entries.length})…`);
      const sents = inputs.flatMap((inp, n) => chunkForPhonikud(inp).map(c => ({ n, c })));
      this.phAbort = new AbortController();
      try {
        const r = await runPhonikud(sents.map(x => x.c), {
          threads: Math.min(4, navigator.hardwareConcurrency || 2),
          keepSentinel: true,
          signal: this.phAbort.signal,
          timeoutMs: Math.max(30000, 2 * plan.prepassSec * 1000 + 10000),
          onProgress: (done, total) => {
            const per82 = this.swapStats?.msPer82 ?? Math.round(600 * (4 / Math.max(1, threadsNow())));
            const rem = Math.max(0, Math.round((total - done) * per82 / 1000));
            this.onNotice?.(`משפר ניקוד לפני הקראה (לא בזמן אמת) – ${done}/${total} מקטעים (נותרו בערך ${rem} שנ')…`);
          },
        });
        const byEntry = entries.map((_, n) => sents.map((x, k) => x.n === n ? r.out[k] : null).filter(x => x != null).join(''));
        entries.forEach((e, n) => this.applyPhonikud(e, byEntry[n], () => false, { includeCurrent: true }));
        this.swapStats = { loadMs: r.loadMs, msPer82: r.runMs / Math.max(1, sents.length), settleMs: 1500, blueLoadMs: this.swapStats?.blueLoadMs || 4000 };
        this.swaps++;
        this.prepassDone = true;
        if (truncated) this.onNotice?.(`שיפור הניקוד חל על ${PREPASS_MAX_CHARS.toLocaleString('he')} התווים הראשונים בלבד – ההמשך בניקוד המשוער.`);
      } catch (e) {
        if (e?.code === 'phonikud-aborted') {
          if (this.state === 'playing') { this.phOff = true; this.prepassDone = true; this.onNotice?.('שיפור הניקוד הופסק ברקע – ממשיכים בניקוד המשוער.'); }
        } else {
          this.phOff = true; this.prepassDone = true;
          this.onNotice?.('הניקוד המשופר לא הגיב – ממשיכים בניקוד המשוער.');
        }
      } finally {
        this.phAbort = null;
        this.stage = 'synth';
        if (this.state === 'playing') await settleMemory(this.opts.settleMs ?? 1500);
      }
    })().finally(() => { this.swapping = null; });
    return this.swapping;
  }
  synthesisSettings() {
    return { speed: this.opts.rate || 1, voice: this.voiceId, havara: this.opts.havara || 'israeli', steps: this.gov.steps };
  }
  keyFor(i, { speed, voice, havara, steps } = this.synthesisSettings()) { return `${i}@${speed}@${voice}@${havara}@${steps}`; }
  fetchChunk(i) {
    const q = this.queue[i]; if (!q) return null;
    const settings = this.synthesisSettings(), key = this.keyFor(i, settings);
    if (!this.audio.has(key)) {
      const st = { started: false };
      const p = (async () => {
        while (this.swapping) await this.swapping.catch(() => {});
        if (st.cancelled) throw err('replanned');
        if (hasUnresolvedEin(q.text)) throw err('ein-unresolved');
        if (workerCrashes.n >= 2 || this.crashRetried.has(q.entry + ':' + q.text)) throw err('crashed');
        await getBlue(); if (st.cancelled) throw err('replanned'); st.started = true;
        const t0 = performance.now();
        const call = (text, acc = q.acc) => {
          if (st.cancelled) throw err('replanned');
          return blueCall({ type: 'synth', text, accents: acc, ...settings, final: q.final !== false, cont: ',' });
        };
        // only a request caught by a Phonikud swap is sent again after the swap; a crash is not retried (K18)
        const once = async (text, acc = q.acc) => { for (let a = 0; ; a++) { try { return await call(text, acc); } catch (e) { if (e.code === 'crashed') this.crashRetried.add(q.entry + ':' + q.text); if (e.code !== 'terminated-by-swap' || a >= 2 || st.cancelled) throw e; while (this.swapping) await this.swapping.catch(() => {}); if (workerCrashes.n >= 2) throw err('crashed'); await getBlue(); } } };
        let m = await once(q.text);
        if (st.cancelled) throw err('replanned');
        if (m.guarded) this.guarded += m.guarded;
        if (m.unknown?.length) this.unknownIpa += m.unknown.length;
        if (m.suspect) m = await this.suspectChunk(q, m, once, settings, () => st.cancelled);
        // RTF from the worker's own synthesis time: wall time would include waiting behind look-ahead chunks in the queue
        m.rtf = ((m.fallback ? null : m.ms) ?? (performance.now() - t0)) / 1000 / Math.max(0.05, m.audio.length / m.sampleRate);
        return m;
      })();
      p.st = st; p.catch(() => {}); p.then(r => { trimmed(r); p.value = r; p.done = true; p.sec = r.audio.length / r.sampleRate; }, () => { p.failed = true; }).then(() => { p.done = true; if (p.failed) p.sec = 0; this.onChunkSettled?.(); }, () => { p.done = true; p.sec = 0; }); this.audio.set(key, p);
    }
    return this.audio.get(key);
  }
  /** A chunk that failed the runtime check twice (K18) is never played as it is: (1) the same text from an installed
   *  Piper voice (same gender first, else the other one, with a short notice; on a low-memory phone BlueV3 is released
   *  first); (2) without Piper, the chunk is rendered again in two halves; (3) if that is still suspect, the pro voice
   *  stops and the app continues with the existing engine (onError -> Piper / the browser's local voice). */
  async suspectChunk(q, m, once, settings, cancelled) {
    const fb = await this.piperFallback(q, settings, cancelled); if (fb) return fb;
    const ws = q.text.split(/\s+/).filter(Boolean);
    if (ws.length >= 4) {
      const half = Math.floor(ws.length / 2);
      const tA = ws.slice(0, half).join(' ').replace(/[,;:]$/, ''), tB = ws.slice(half).join(' ');
      const a = await once(tA, pieceAcc(q.acc, tA)), b = await once(tB, pieceAcc(q.acc, tB));
      if (!a.suspect && !b.suspect) {
        const gap = Math.round(0.12 * a.sampleRate), audio = new Float32Array(a.audio.length + gap + b.audio.length);
        audio.set(a.audio, 0); audio.set(b.audio, a.audio.length + gap);
        return { ...b, audio, ipa: a.ipa + ' | ' + b.ipa, ms: a.ms + b.ms, split: true };
      }
    }
    throw err('suspect', 'runtime check failed: ' + m.suspect);
  }
  async piperFallback(q, { voice, speed, havara } = this.synthesisSettings(), cancelled = () => false) {
    if (this.opts.preview) return null;
    try {
      const male = PRO_VOICES.find(v => v.id === voice)?.gender === 'male', s = await voiceStatus();
      if (cancelled()) return null;
      const same = male ? (s.natural ? 'natural' : null) : (s.full ? 'full' : s.int8 ? 'int8' : null);
      const other = male ? (s.full ? 'full' : s.int8 ? 'int8' : null) : (s.natural ? 'natural' : null);
      const model = same || other; if (!model) return null;
      if (isLowMem()) terminateBlue('released'); // one engine at a time on a low-memory phone
      const r = await synthWithPiper(model, q.text, q.acc, speed, null, havara);
      if (cancelled()) return null;
      this.fallbacks++; if (!same) this.onNotice?.('קטע זה בקול אחר.');
      return { ...r, fallback: 'piper' };
    } catch (e) {
      if (unsafePronunciation(e.code)) throw e;
      return null;
    }
  }
  /** seconds of audio ready after queue index i – only chunks of the current settings (rate, voice, havara, steps) */
  bufferedSec(i) { const suf = this.keyFor(0).slice(1); let s = 0; for (const [k, p] of this.audio) if (parseInt(k) > i && k.endsWith(suf) && p.done) s += p.sec; return s; }
  async speakCurrent() {
    if (this.state !== 'playing') return;
    this.chunkStarted = 0;
    if (this.i >= this.queue.length) { this.finish(); return; }
    const i = this.i, q = this.queue[i], token = this.token = Symbol();
    // K4(i): a chunk is voiced once per pass. Play / startAt / skip / replay and settings restarts may rewind `played`
    // (and may voice an index again); any other re-entry (a second ended event, a late timer) moves on instead.
    if (i <= this.played) { this.i = this.played + 1; this.speakCurrent(); return; }
    this.onSegment?.(q.si, q.frac, q);
    let m;
    try {
      m = await this.fetchChunk(i);
    } catch (e) {
      if (this.token !== token) return;
      if (e.code === 'replanned' && this.state === 'playing') { this.speakCurrent(); return; }
      let code = e.code || 'synth-failed';
      if (!unsafePronunciation(code) && !(code === 'crashed' && workerCrashes.n >= 2)) {
        try { if (await this.skipFailed(q, token)) return; }
        catch (fallbackError) { code = fallbackError.code || code; }
      }
      if (this.token === token) this.fail('pro-' + code);
      return;
    }
    if (this.token !== token || this.state !== 'playing') return;
    const sec = m.audio.length / m.sampleRate; this.gov.observe(m.rtf, sec);
    // the step decision comes before the look-ahead, so the chunks requested next carry the steps they will play at
    const next = this.queue[i + 1];
    if (next) { const d = this.gov.decide({ paragraph: next.si !== q.si, buffered: this.queue.length - i - 1 <= 4 ? 99 : this.bufferedSec(i), next: estSec(next.text, this.opts.rate || 1, this.secPerPh) }); if (d === 'warn') this.onNotice?.('ההקראה עלולה להיקטע במכשיר הזה.'); }
    // look-ahead by time (§4.2): >= 25 s of audio or 4 chunks buffered
    // with Phonikud pending, buffer T + 6 s so a swap (BlueV3 out -> Phonikud -> BlueV3 in) fits without a gap (§4.1.8)
    const pend = this.useSerialSwap && this.opts.phonikud && !this.phOff && this.queue.some((x, k) => k > i && x.ph === 'todo');
    const T = pend ? swapPlan(this.swapStats || {}).T : Infinity, want = pend ? Math.max(25, T + 6) : 25;
    let ahead = 0; for (let k = 1; k <= 24 && i + k < this.queue.length && (ahead < want || k <= 4); k++) {
      if (ahead >= T && this.queue[i + k].ph === 'todo') break; // enough buffered for a swap: leave the rest for Phonikud
      this.fetchChunk(i + k); ahead += estSec(this.queue[i + k].text, this.opts.rate || 1, this.secPerPh); }
    for (const k of this.audio.keys()) if (parseInt(k) < i - 1) this.audio.delete(k);
    if (!m.audio.length) { this.played = i; this.i++; this.speakCurrent(); return; }
    const pad = Math.round((q.gap || 0) * m.sampleRate / (this.opts.rate || 1));
    this.played = i;
    this.playPcm(m, pad, token);
    this.chunkStarted = performance.now();
    this.maybeSwap(i);
    if (globalThis.__proLog) globalThis.__proLog.push({ i, si: q.si, entry: q.entry, text: q.text, kind: q.kind, final: q.final, ipa: m.ipa, ms: m.ms, sec, steps: this.gov.steps, fallback: m.fallback || null, split: !!m.split, guarded: m.guarded || 0, ph: q.ph });
  }
  // ---------------- 1.0.261: gapless scheduler ----------------
  /** Web Audio scheduling for every chunk (desktop: straight to the speakers; phones: into one <audio> via MediaStream). */
  usesScheduler() { return !this.usesForegroundAudio() || (streamPlaybackSupported() && !this.streamFailed); }
  streamOut() {
    const ac = this.ctx();
    if (!this.streamDest || this.streamDest.context !== ac) this.streamDest = ac.createMediaStreamDestination();
    const el = this.ensureAudioEl();
    if (el.srcObject !== this.streamDest.stream) {
      try { el.pause(); } catch { /* not playing */ }
      if (this.audioUrl) { URL.revokeObjectURL(this.audioUrl); this.audioUrl = null; }
      el.removeAttribute('src'); el.onended = null; el.srcObject = this.streamDest.stream;
    }
    if (el.paused) { const p = el.play(); p?.catch?.(() => { if (this.state === 'playing') this.fail('pro-play-failed'); }); }
    return this.streamDest;
  }
  playPcm(m, pad, token) {
    if (!this.usesScheduler()) { super.playPcm(m, pad, token); return; }
    const i = this.i;
    if (!this.sched || this.sched.token !== token) {
      this.stopScheduled();
      this.sched = { token, items: [], nextAt: null, waiting: false, last: i, first: i, watch: null };
      this.onChunkSettled = () => this.scheduleAhead();
    }
    if (this.sched.items.some(x => x.i === i)) { this.sched.waiting = false; return; } // scheduled ahead already
    this.sched.waiting = false;
    this.scheduleChunk(i, m, pad);
    this.scheduleAhead();
  }
  scheduleChunk(k, m, pad) {
    const sc = this.sched, ac = this.ctx();
    const out = this.usesForegroundAudio() ? this.streamOut() : ac.destination;
    const buf = ac.createBuffer(1, m.audio.length + pad, m.sampleRate);
    buf.copyToChannel ? buf.copyToChannel(m.audio, 0) : buf.getChannelData(0).set(m.audio);
    const src = ac.createBufferSource(); src.buffer = buf; src.connect(out);
    if (this.scheduledAhead) { src.__ahead = true; src.__request = m.request; } // joined gaplessly to the chunk before it (tests count playback starts)
    const now = ac.currentTime;
    // the output <audio> adds its own latency, but every chunk goes through the same path: relative timing is exact
    const at = sc.nextAt != null && sc.nextAt >= now + 0.01 ? sc.nextAt : now + (sc.nextAt == null ? 0 : 0.005);
    src.start(at);
    const item = { i: k, src, start: at, end: at + buf.duration, token: sc.token, m };
    sc.items.push(item); sc.nextAt = item.end; sc.last = k;
    src.onended = () => this.scheduledEnded(item);
    this.watchSchedule();
  }
  /** join every following chunk that is already rendered, back to back on the audio clock */
  scheduleAhead() {
    const sc = this.sched;
    if (!sc || this.state !== 'playing' || this.token !== sc.token || sc.waiting) return;
    for (let guard = 0; guard < 64; guard++) {
      if (this.stopAfterCurrent) return;
      const k = sc.last + 1, q = this.queue[k]; if (!q) return;
      const p = this.audio.get(this.keyFor(k));
      if (!p || !p.done) return;
      if (p.failed || !p.value) { sc.waiting = true; return; } // the normal path handles the failure when it gets there
      const m = p.value;
      this.played = k;
      if (!m.audio.length) { sc.last = k; continue; }
      this.scheduledAhead = true;
      try { this.scheduleChunk(k, m, Math.round((q.gap || 0) * m.sampleRate / (this.opts.rate || 1))); } finally { this.scheduledAhead = false; }
    }
  }
  scheduledEnded(item) {
    const sc = this.sched;
    if (!sc || item.token !== sc.token || this.token !== sc.token || this.state !== 'playing') return;
    if (item.i < sc.last) return; // a later chunk is already scheduled right after this one
    // last scheduled chunk ended and the next one is not rendered yet (or failed): continue the usual way
    sc.waiting = true;
    this.i = Math.max(this.i, sc.last);
    this.advanceFromChunk(null);
  }
  /** follow the audio clock: this.i, the highlight and the sleep timer move at the scheduled chunk starts */
  watchSchedule() {
    const sc = this.sched; if (!sc || sc.watch) return;
    const tick = () => {
      if (this.sched !== sc) return;
      sc.watch = null;
      if (this.state !== 'playing' || this.token !== sc.token) return;
      const now = this.ctx().currentTime;
      for (const it of sc.items) {
        if (it.shown || !(now - it.start >= -0.005)) continue;
        it.shown = true;
        if (!it.announced && it.i === sc.first) { it.announced = true; continue; } // speakCurrent already announced this chunk
        if (this.stopAfterCurrent) { this.stopAfterCurrent = false; this.stop(); this.onSleepStop?.(); return; }
        this.i = it.i; this.chunkStarted = performance.now();
        const q = this.queue[it.i]; if (q) this.onSegment?.(q.si, q.frac, q);
        const m = it.m;
        if (globalThis.__proLog && q && m) globalThis.__proLog.push({ i: it.i, si: q.si, entry: q.entry, text: q.text, kind: q.kind, final: q.final, ipa: m.ipa, ms: m.ms, sec: m.audio.length / m.sampleRate, steps: this.gov.steps, fallback: m.fallback || null, split: !!m.split, guarded: m.guarded || 0, ph: q.ph, ahead: true });
      }
      sc.items = sc.items.filter(it => !(it.shown && it.end < now - 1));
      sc.watch = typeof requestAnimationFrame === 'function' ? requestAnimationFrame(tick) : setTimeout(tick, 40);
    };
    tick();
  }
  stopScheduled() {
    const sc = this.sched; if (!sc) return;
    if (sc.watch) { globalThis.cancelAnimationFrame?.(sc.watch); clearTimeout(sc.watch); }
    for (const it of sc.items) { try { it.src.onended = null; it.src.stop(); } catch { /* not started or already stopped */ } }
    this.sched = null;
  }
  cut() {
    this.stopScheduled();
    super.cut();
    if (this.usesForegroundAudio() && this.el?.srcObject) { try { this.el.pause(); } catch { /* already paused */ } }
  }
  async skipFailed(q, token) {
    const m = await this.piperFallback(q, this.synthesisSettings(), () => this.token !== token);
    if (!m || this.token !== token) return false;
    this.played = this.queue.indexOf(q); this.playPcm(m, 0, token); this.chunkStarted = performance.now(); return true;
  }
  /** Interleaved-serial Phonikud (§4.1.8): disabled when SERIAL_SWAP is false (ARM K9(f) RSS > 1.4 GB); kept testable via opts.serialSwap. */
  async maybeSwap(i) {
    if (!this.useSerialSwap || !this.opts.phonikud || this.swapping || this.phOff) return;
    if (!this.queue.some((q, k) => k > i + 1 && q.ph === 'todo')) return;
    const plan = swapPlan(this.swapStats || {});
    if (this.bufferedSec(i) < plan.T) return;
    const started = k => [...this.audio.entries()].some(([x, p]) => parseInt(x) === k && p.st?.started !== false);
    this.swapping = (async () => {
      // let the synthesis already running finish (requests made from now on wait for the swap), then pick the block
      await Promise.all([...this.audio.values()].filter(p => !p.done && p.st?.started).map(p => p.catch(() => {})));
      if (this.state !== 'playing') return;
      const j = this.queue.findIndex((q, k) => k > this.i + 1 && q.ph === 'todo' && !started(k));
      if (j < 0) return;
      // a swap starts at a paragraph boundary, or inside a paragraph when the look-ahead is held for it (the buffer
      // already covers T) – never leaving the buffer to drain below T while it waits
      const block = []; let audio = 0; for (let k = j; k < this.queue.length && audio < 60; k++) { if (this.queue[k].ph !== 'todo') continue; block.push(k); audio += estSec(this.queue[k].text, 1, this.secPerPh); }
      const entries = [...new Set(block.map(k => this.queue[k].entry))];
      const t0 = performance.now(); this.stage = 'swap-load'; sentinelWrite('swap-load');
      terminateBlue('terminated-by-swap');
      await settleMemory(this.opts.settleMs ?? 1500); // settle: let the terminated worker's WASM heap go before the next load
      try {
        if (this.state !== 'playing') return;
        const srcs = entries.map(e => this.queue.find(q => q.entry === e).src);
        const inputs = srcs.map(s => phonikudInput(s));
        const actualChars = inputs.reduce((a, s) => a + s.length, 0);
        const blockPlan = swapPlan(this.swapStats || {}, actualChars);
        const sents = inputs.flatMap((inp, n) => chunkForPhonikud(inp).map(c => ({ n, c })));
        const r = await runPhonikud(sents.map(x => x.c), { threads: Math.min(4, navigator.hardwareConcurrency || 2), keepSentinel: true, timeoutMs: Math.max(30000, 2 * blockPlan.costSec * 1000) });
        const byEntry = entries.map((_, n) => sents.map((x, k) => x.n === n ? r.out[k] : null).filter(x => x != null).join(''));
        entries.forEach((e, n) => this.applyPhonikud(e, byEntry[n], started));
        this.swapStats = { loadMs: r.loadMs, msPer82: r.runMs / Math.max(1, sents.length), settleMs: 1500, blueLoadMs: this.swapStats?.blueLoadMs || 4000 };
        this.swaps++;
      } catch (e) { this.phOff = true; if (e?.code === 'phonikud-timeout') this.onNotice?.('הניקוד המשופר לא הגיב – ממשיכים בניקוד המשוער.'); } // the rest stays on voc-lex / rules ("משוער")
      finally {
        this.stage = 'synth';
        // BlueV3 back only if the reader is still listening (a stop during the swap leaves nothing loaded)
        if (this.state === 'playing') { const tb = performance.now(); sentinelWrite('blue-load'); await getBlue().catch(() => {}); this.swapStats = { ...(this.swapStats || {}), blueLoadMs: performance.now() - tb }; }
        this.lastSwapSec = (performance.now() - t0) / 1000;
      }
      // feasibility (§4.1.8 (4)): the cycle must cost <= 0.85 of the audio it buys, else pre-pass mode
      const D = cycleD({ swapSec: this.lastSwapSec, blockAudioSec: audio, rtf: this.gov.ewma });
      this.lastD = +D.toFixed(3);
      if (audio >= 30 && D > 0.85) { this.phOff = true; this.onNotice?.('המכשיר איטי מדי לניקוד משופר תוך כדי הקראה – ממשיכים בניקוד המשוער.'); return; }
      // exhaustion (§4.1.8 (5)): playback reached text Phonikud has not processed with the buffer < T -> counted; after 2 -> off
      if (this.bufferedSec(this.i) < swapPlan(this.swapStats).T && this.queue[this.i + 1]?.ph === 'todo') { this.exhausted++; if (this.exhausted >= 2) { this.phOff = true; this.onNotice?.('הניקוד המשופר לא מספיק להדביק את ההקראה – ממשיכים בניקוד המשוער.'); } }
    })().finally(() => { this.swapping = null; });
  }
  /** merge Phonikud's output into the not-yet-rendered pieces of one entry (priority: edit > source > Phonikud > voc-lex).
   *  Alignment is by consonant skeleton to the analyzer's own words (a dash, digit or URL never shifts later words).
   *  A piece already rendered or playing keeps its audio; every other piece of the entry is re-pointed word by word. */
  applyPhonikud(e, pointed, started = k => [...this.audio.keys()].some(x => parseInt(x) === k), { includeCurrent = false } = {}) {
    const pieces = this.queue.map((q, k) => [q, k]).filter(([q]) => q.entry === e);
    if (!pieces.length) return 0;
    const src = pieces[0][0].src, base = analyze(src, { lex: this.opts.lex });
    const ana = analyze(src, { lex: this.opts.lex, phonikud: alignPhonikud(base.words, pointed) });
    let changed = 0;
    for (const [q, k] of pieces) {
      q.phSuggest = ana; if (q.ph !== 'todo') continue;
      q.ph = 'done';
      if ((includeCurrent ? k < this.i : k <= this.i) || started(k)) continue; // already voiced / being voiced: shown as a suggestion only
      const r = repointPiece(q.text, ana.words, q.w0 || 0);
      if (r.text !== q.text) { q.text = r.text; q.acc = pieceAcc(q.acc, r.text); changed++; for (const key of [...this.audio.keys()]) if (parseInt(key) === k) { const p = this.audio.get(key); if (p.st) p.st.cancelled = true; this.audio.delete(key); } }
    }
    return changed;
  }
  skip(delta) {
    if (this.shouldRestartCurrent(delta)) { this.replay(); return; }
    const cur = this.queue[this.i]?.si ?? 0, target = Math.max(0, Math.min(this.segCount - 1, cur + delta));
    const k = this.queueIndexFor(target, delta); if (k < 0) return;
    this.i = k; this.gov.reset(); this.played = k - 1; if (this.state === 'playing') this.cut(); this.planOpening(k);
    if (this.state === 'playing') this.speakCurrent(); else this.onSegment?.(this.queue[k].si, this.queue[k].frac, this.queue[k]);
  }
  replay() { const cur = this.queue[this.i]; const k = cur ? this.queue.findIndex(q => q.si === cur.si) : -1; this.played = (k < 0 ? this.i : k) - 1; super.replay(); }
  sentenceStart() {
    let i = this.i;
    while (i > 0 && this.queue[i] && this.queue[i - 1].si === this.queue[i].si) {
      const prev = this.queue[i - 1];
      if (prev.final !== false && /[.!?׃:;]["״”']?$/.test(prev.text)) break;
      i--;
    }
    return i;
  }
  restartWithSettings({ replan = false } = {}) {
    this.dropAudio(-1);
    if (this.state === 'stopped') return;
    this.i = this.sentenceStart();
    this.played = this.i - 1;
    if (replan) this.planOpening(this.i);
    if (this.state === 'playing' && this.token !== this.starting) {
      this.cut();
      this.speakCurrent();
    }
  }
  setRate(r) {
    if (r === this.opts.rate) return;
    this.opts.rate = r;
    this.gov.reset();
    this.restartWithSettings({ replan: true });
  }
  setHavara(h) {
    if (h === this.opts.havara) return;
    this.opts.havara = h;
    this.restartWithSettings();
  }
  setPitch(p) { this.opts.pitch = p; } // pitch shifting is for Piper's timbres only; the pro voices are natural recordings
  setGender(g) { const v = PRO_VOICES.find(x => x.gender === (g === 'female' ? 'female' : 'male')); this.setVoice(g === 'female' ? (this.opts.proFemale || v.id) : (this.opts.proMale || v.id)); }
  setVoice(id) {
    if (id === this.voiceId) return;
    this.voiceId = id;
    this.gov = new Governor(APPROVED_STEPS[id] || [4], { serial: this.useSerialSwap && !!this.opts.phonikud });
    this.restartWithSettings();
  }
  /** BlueV3 is released 60 s after reading stops or pauses (or at once when the page is hidden): phones keep one engine */
  idle() {
    clearInterval(this.hb);
    if (stageOwner !== this) return;
    sentinelClear();
    stageOwner = null;
    if (!blue && !phLock) return;
    blueIdleTimer = setTimeout(() => { if (!stageOwner && !phLock) terminateBlue('released'); }, 60000);
    blueIdleTimer.unref?.();
  }
  pause() { this.phAbort?.abort(); super.pause(); this.idle(); }
  stop(silent) { this.phAbort?.abort(); this.dropAudio(-1); super.stop(silent); this.idle(); }
  finish() { this.stopScheduled(); this.idle(); super.finish(); if (this.usesForegroundAudio() && this.el?.srcObject) { try { this.el.pause(); } catch { /* already paused */ } } }
  fail(code) { this.phAbort?.abort(); this.idle(); super.fail(code === 'piper-play-failed' ? 'pro-play-failed' : code); }
}
/** the inline stress tags of compiled speech (acc.primary) follow a piece: each piece gets the tagged words it holds */
function pieceAcc(acc, text) { return acc && typeof acc === 'object' && typeof acc.primary === 'string' ? { primary: carryPrimary(acc.primary, text) } : acc; }
export { floatToWavBlob };
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { sentinelClear(); abortPhonikud(); if (!phLock) terminateBlue('released'); });
// a page the OS kills in the background is not a crash: keep the sentinel's visibility current; a hidden page that is not
// reading gives its BlueV3 memory or Phonikud worker back
if (typeof document === 'object') document.addEventListener?.('visibilitychange', () => {
  try { const s = JSON.parse(localStorage.getItem(SENTINEL_KEY) || 'null'); if (s) sentinelWrite(s.stage); } catch { /* storage blocked */ }
  if (document.visibilityState === 'hidden') { abortPhonikud(); if (stageOwner?.state !== 'playing' && !phLock) terminateBlue('released'); }
});
