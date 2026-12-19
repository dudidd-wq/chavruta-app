// Local "quality voice" (Piper he_IL-noa-medium, CC BY 4.0) – install on request, then speak with it.
// Nothing is downloaded until the user presses the "קול איכותי" button (installVoice). Files are kept in Cache Storage
// ('voice-v1'), outside the service worker's precache, and the synthesis runs on the device in a Web Worker.
// PiperSpeaker has the interface of tts.js's Speaker (load/startAt/play/pause/toggle/stop/skip/setRate, same callbacks).
import { Speaker } from './tts.js';
import { pauseChunks } from './tts-prep.js';
import { prepareSpeechForTTS } from './divine-tts.js';
import { followPauseChunks } from './tts-live-hl.js';
import { VOICE_FILES } from './voice-files.js';
import { timbreFor, f0Stats } from './voice-pitch.js';
import { markVoiceInstalled, markVoiceRemovedByUser } from './voice-ux.js';
import { guardSpeech } from './pro-guard.js';
import { pointEinAffirmations } from './analyzer.js';

export const VOICE_CACHE = 'voice-v1';
const COMMON = ['ort', 'wasm', 'stress'];
// 1.0.88: 'natural' = the real male voice (its own model and config, ~63 MB); 'full' / 'int8' = noa
export const voiceKeys = variant => [...COMMON, ...(variant === 'natural' ? ['naturalConfig', 'natural'] : ['config', variant === 'int8' ? 'int8' : 'full'])];
/** Which installed model a voice choice reads with: the natural male voice has its own model, the others use noa. */
export const modelFor = (gender, variant) => gender === 'natural' ? 'natural' : variant === 'int8' ? 'int8' : 'full';
export const voiceBytes = variant => voiceKeys(variant).reduce((a, k) => a + VOICE_FILES[k].size, 0);
export const mb = n => Math.round(n / 1e6);
const abs = u => new URL(u, document.baseURI).href;

/** Can this browser run the local voice? (WebAssembly, module workers, Web Audio, Cache Storage) */
export function piperSupported() {
  if (globalThis.__piperUnsupported) return false;
  return typeof WebAssembly === 'object' && typeof Worker === 'function' && typeof caches === 'object' && !!(globalThis.AudioContext || globalThis.webkitAudioContext) && typeof BigInt64Array === 'function';
}
/** Which variants are fully installed: {full:bool, int8:bool}. Reads the cache only – never downloads. */
export async function voiceStatus() {
  const st = { full: false, int8: false, natural: false };
  if (typeof caches !== 'object') return st;
  try {
    const c = await caches.open(VOICE_CACHE);
    const ok = async k => !!(await c.match(abs(VOICE_FILES[k].url)));
    const all = async keys => (await Promise.all(keys.map(ok))).every(Boolean);
    for (const v of ['full', 'int8', 'natural']) st[v] = await all(voiceKeys(v));
  } catch { /* storage blocked */ }
  return st;
}
/** Bytes still to download for a model (files already in the cache are not fetched again). */
export async function voiceMissingBytes(variant) {
  let n = 0;
  try { const c = await caches.open(VOICE_CACHE); for (const k of voiceKeys(variant)) if (!(await c.match(abs(VOICE_FILES[k].url)))) n += VOICE_FILES[k].size; }
  catch { n = voiceBytes(variant); }
  return n;
}
/** Download (once) and store the voice. onProgress(doneBytes, totalBytes). Only call from a user's click. */
export async function installVoice(variant, onProgress = () => {}, signal) {
  const c = await caches.open(VOICE_CACHE), keys = voiceKeys(variant), total = voiceBytes(variant);
  let done = 0;
  for (const k of keys) {
    const url = abs(VOICE_FILES[k].url);
    if (await c.match(url)) { done += VOICE_FILES[k].size; onProgress(done, total); continue; }
    const r = await fetch(url, { cache: 'no-store', signal });
    if (!r.ok) throw new Error(`HTTP ${r.status} – ${VOICE_FILES[k].url}`);
    const parts = [], rd = r.body?.getReader();
    if (rd) for (;;) { const { done: end, value } = await rd.read(); if (end) break; parts.push(value); done += value.length; onProgress(Math.min(done, total), total); }
    else { const b = new Uint8Array(await r.arrayBuffer()); parts.push(b); done += b.length; onProgress(done, total); }
    const blob = new Blob(parts);
    if (blob.size !== VOICE_FILES[k].size) throw new Error(`size mismatch ${VOICE_FILES[k].url}: ${blob.size}`);
    await c.put(url, new Response(blob, { headers: { 'Content-Type': r.headers.get('Content-Type') || 'application/octet-stream' } }));
  }
  // remove entries of older file versions (a changed file has a new ?v= hash)
  const want = new Set(Object.values(VOICE_FILES).map(f => abs(f.url)));
  for (const req of await c.keys()) if (!want.has(req.url)) await c.delete(req);
  try { await navigator.storage?.persist?.(); } catch { /* optional */ }
  markVoiceInstalled(variant);
}
export async function removeVoice() { worker?.terminate(); worker = null; workerVariant = null; await caches.delete(VOICE_CACHE); markVoiceRemovedByUser(); }

// ---------------- worker (one per page, kept between lessons: loading the model takes a few seconds) ----------------
let worker = null, workerVariant = null, ready = null, seq = 0;
const pending = new Map();
function getWorker(variant) {
  if (worker && workerVariant === variant) return ready;
  worker?.terminate();
  workerVariant = variant;
  worker = new Worker(new URL('./piper-worker.js', import.meta.url), { type: 'module' });
  ready = new Promise((res, rej) => {
    worker.onmessage = ({ data: m }) => {
      if (m.type === 'ready') res(m.ms);
      else if (m.type === 'error' && m.id == null) { rej(Object.assign(new Error(m.message), { code: m.code })); worker?.terminate(); worker = null; }
      else { const p = pending.get(m.id); if (!p) return; pending.delete(m.id); m.type === 'audio' ? p.res(m) : p.rej(Object.assign(new Error(m.message), { code: m.code })); }
    };
    worker.onerror = e => { rej(Object.assign(new Error(e.message || 'worker error'), { code: 'worker' })); worker = null; };
  });
  worker.postMessage({ type: 'init', variant });
  return ready;
}
async function synth(text, accents, rate, timbre, havara, guardNames = false) {
  const id = ++seq;
  if (guardNames) ({ text, accents } = guardSpeech(text, accents));
  return new Promise((res, rej) => { pending.set(id, { res, rej }); worker.postMessage({ type: 'synth', id, text, accents, rate, timbre, havara, guardNames }); });
}


export { timbreFor };
/** One chunk from Piper (the pro voice's per-chunk fallback, plan §4.2: same gender – ILSpeech for a man, noa for a woman). */
export async function synthWithPiper(model, text, accents, rate, timbre, havara) { await getWorker(model); return synth(text, accents, rate, timbre, havara, true); }

/** 16-bit mono WAV blob from float32 PCM in [-1, 1]. Used by the iOS <audio> playback path. */
export function floatToWavBlob(samples, sampleRate) {
  const n = samples.length, bytes = n * 2, buf = new ArrayBuffer(44 + bytes), d = new DataView(buf);
  const w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); d.setUint32(4, 36 + bytes, true); w(8, 'WAVE'); w(12, 'fmt ');
  d.setUint32(16, 16, true);
  d.setUint16(20, 1, true);
  d.setUint16(22, 1, true);
  d.setUint32(24, sampleRate, true);
  d.setUint32(28, sampleRate * 2, true);
  d.setUint16(32, 2, true);
  d.setUint16(34, 16, true);
  w(36, 'data'); d.setUint32(40, bytes, true);
  for (let i = 0; i < n; i++) {
    let x = samples[i];
    if (x > 1) x = 1; else if (x < -1) x = -1;
    d.setInt16(44 + i * 2, x < 0 ? Math.round(x * 0x8000) : Math.round(x * 0x7fff), true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

export function isLikelyIOS(ua = globalThis.navigator?.userAgent || '', platform = globalThis.navigator?.platform || '', maxTouch = globalThis.navigator?.maxTouchPoints || 0) {
  if (/iP(hone|ad|od)/i.test(ua)) return true;
  if (/Macintosh/i.test(ua) && maxTouch > 1) return true;
  if (platform === 'MacIntel' && maxTouch > 1) return true;
  return false;
}

/** <audio> path: forced by the __piperUseAudioEl test hook, or when lockscreen is on and the UA looks like iOS. */
export function shouldUseAudioElement(opts = {}, hook = globalThis.__piperUseAudioEl, ios = isLikelyIOS()) {
  if (hook === true) return true;
  if (hook === false) return false;
  return !!(opts.lockscreen && ios);
}


export class PiperSpeaker extends Speaker {
  /** opts.variant: 'full' | 'int8'; opts.voiceGender: 'male' (default – the noa model with the male timbre of
   *  voice-pitch.js, no extra download) | 'female' (the model's own voice) */
  load(segments, opts, meta) {
    this.stop(true);
    this.opts = opts; this.meta = meta; this.queue = [];
    segments.forEach((s, si) => {
      const chunks = [];
      // the voice needs the vowels: niqqud is always kept for it (the "stress" setting concerns the browser's engine)
      s.parts.forEach((html, pi) => {
        const primary = !!s.primaryParts?.[pi];
        const nameOptions = { divineName: s.divineNames?.[pi] ?? opts.divineName, guardNames: this.isPro || opts.guardNames, source: html };
        const prepared = prepareSpeechForTTS(html, { ...nameOptions, stress: true, chol: pi === 0 ? s.chol : undefined, cites: opts.skipCites !== false && !!s.cites?.[pi], primaryStress: primary, unit: opts.unit });
        // t362u: follow sub-utterances are slices of this already-prepared text (concat unchanged; mid-slice gap is 0).
        const text = this.isPro ? pointEinAffirmations(prepared) : prepared;
        for (const { c, gap, hl } of followPauseChunks([...pauseChunks(text)], s.hls?.[pi], nameOptions)) chunks.push(primary
          ? { c: c.replace(/\u05AB/g, ''), acc: { primary: c }, gap, hl }
          : { c, acc: s.accParts?.[pi] ?? (pi === 0 ? s.acc : null), gap, hl });
      });
      const total = chunks.reduce((a, x) => a + x.c.length, 0) || 1; let done = 0;
      for (const { c, acc, gap, hl } of chunks) { this.queue.push({ si, text: c, acc, gap, hl, frac: done / total }); done += c.length; }
    });
    this.segCount = segments.length; this.bad = 0; this.audio = new Map();
  }
  ctx() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!PiperSpeaker.ac) PiperSpeaker.ac = new AC();
    if (PiperSpeaker.ac.state === 'suspended') PiperSpeaker.ac.resume().catch(() => {});
    return PiperSpeaker.ac;
  }
  usesForegroundAudio() { return shouldUseAudioElement(this.opts); }
  play() {
    if (!this.queue.length) return false;
    // already starting or playing: a second play() (Media Session 'play', a double tap, a re-entrant
    // playbackState change) must not open another BufferSource / <audio> of the same chunk – that was
    // heard as two voices in unison, a little apart, including during ordinary read-aloud (1.0.241).
    if (this.state === 'playing') return true;
    if (!this.usesForegroundAudio()) this.ctx(); // created/resumed inside the user's click; skipped for the iOS <audio> path
    this.state = 'playing'; this.onState?.('playing');
    this.mediaSession(true);
    getWorker(modelFor(this.opts.voiceGender, this.opts.variant)).then(() => this.speakCurrent(), e => this.fail('piper-' + (e.code || 'load-failed')));
    return true;
  }
  fetchChunk(i) {
    const q = this.queue[i]; if (!q) return null;
    const g = timbreFor(this.opts.voiceGender, this.opts.pitch), key = i + '@' + (this.opts.rate || 1) + '@' + (this.opts.voiceGender || 'male') + '@' + (this.opts.havara || 'israeli') + '@' + (this.opts.pitch || 0);
    if (!this.audio.has(key)) { const p = synth(q.text, q.acc, this.opts.rate || 1, g, this.opts.havara || 'israeli', this.opts.guardNames); p.catch(() => {}); this.audio.set(key, p); }
    return this.audio.get(key);
  }
  async speakCurrent() {
    if (this.state !== 'playing' || !worker) return;
    this.chunkStarted = 0;
    if (this.i >= this.queue.length) { this.finish(); return; }
    const i = this.i, q = this.queue[i], token = this.token = Symbol();
    this.onSegment?.(q.si, q.frac, q);
    let m;
    try { m = await this.fetchChunk(i); } catch (e) { if (this.token === token) this.fail('piper-' + (e.code || 'synth-failed')); return; }
    for (const k of [1, 2]) this.fetchChunk(i + k);   // synthesise ahead while this chunk plays
    for (const k of this.audio.keys()) if (parseInt(k) < i - 1) this.audio.delete(k);
    if (this.token !== token || this.state !== 'playing') return;
    if (!m.audio.length) { this.i++; this.speakCurrent(); return; }   // nothing to say (e.g. punctuation only) – not a sleep-timer stop
    // 1.0.96: q.gap – seconds of silence after the chunk (the Gemara's pause at a comma / period), appended to the buffer
    const pad = Math.round((q.gap || 0) * m.sampleRate / (this.opts.rate || 1));
    this.playPcm(m, pad, token);
    this.chunkStarted = performance.now();
    // test hook only (the tests define __piperLog): what was played, incl. the timbre and its measured mean F0
    if (globalThis.__piperLog) globalThis.__piperLog.push({ text: q.text, ipa: m.ipa, ms: m.ms, sec: m.audio.length / m.sampleRate, gender: ['female', 'deep', 'natural'].includes(this.opts.voiceGender) ? this.opts.voiceGender : 'male', havara: this.opts.havara || 'israeli', pitch: this.opts.pitch || 0, f0: f0Stats(m.audio, m.sampleRate).mean });
  }
  playPcm(m, pad, token) {
    // always release whatever is already coming out of the speaker before starting the new chunk
    try { this.src?.stop(); } catch { /* not started or already stopped */ }
    this.src = null;
    if (this.usesForegroundAudio()) {
      const samples = pad ? new Float32Array(m.audio.length + pad) : m.audio;
      if (pad) samples.set(m.audio, 0);
      const blob = floatToWavBlob(samples, m.sampleRate);
      if (this.audioUrl) URL.revokeObjectURL(this.audioUrl);
      this.audioUrl = URL.createObjectURL(blob);
      const el = this.ensureAudioEl();
      el.onended = null;
      try { el.pause(); } catch { /* not playing */ }
      el.src = this.audioUrl;
      el.onended = () => { if (this.token !== token || this.state !== 'playing') return; this.advanceFromChunk(null); };
      const p = el.play();
      if (p && p.catch) p.catch(() => { if (this.token === token && this.state === 'playing') this.fail('piper-play-failed'); });
      return;
    }
    const ac = this.ctx(), buf = ac.createBuffer(1, m.audio.length + pad, m.sampleRate);
    buf.copyToChannel ? buf.copyToChannel(m.audio, 0) : buf.getChannelData(0).set(m.audio);
    const src = this.src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination);
    src.onended = () => { if (this.token !== token || this.state !== 'playing') return; this.advanceFromChunk(null); };
    src.start();
  }
  ensureAudioEl() {
    if (!this.el) {
      this.el = new Audio();
      this.el.preload = 'auto';
      try { this.el.setAttribute('playsinline', ''); } catch { /* not in DOM */ }
      this.el.playsInline = true;
    }
    return this.el;
  }
  releaseAudio() {
    if (this.el) {
      this.el.onended = null;
      try { this.el.pause(); this.el.removeAttribute('src'); this.el.load(); } catch { /* already released */ }
    }
    if (this.audioUrl) { URL.revokeObjectURL(this.audioUrl); this.audioUrl = null; }
  }
  cut() { this.token = null; try { this.src?.stop(); } catch { /* not started */ } this.src = null; this.releaseAudio(); }
  finish() { this.releaseAudio(); super.finish(); }
  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused'; this.cut(); this.chunkStarted = 0; this.onState?.('paused');
    if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
    this.keepAlive?.pause();
  }
  stop(silent) { this.cut(); this.state = 'stopped'; this.stopAfterCurrent = false; this.chunkStarted = 0; this.mediaSession(false); if (!silent) this.onState?.('stopped'); }
  interruptPlayback() { this.cut(); this.chunkStarted = 0; }
  skip(delta) {
    if (this.shouldRestartCurrent(delta)) { this.replay(); return; }
    const cur = this.queue[this.i]?.si ?? 0, target = Math.max(0, Math.min(this.segCount - 1, cur + delta));
    const k = this.queueIndexFor(target, delta);
    if (k >= 0) { this.i = k; if (this.state === 'playing') { this.cut(); this.speakCurrent(); } else this.onSegment?.(this.queue[k].si, this.queue[k].frac, this.queue[k]); }
  }
  setRate(r) { this.opts.rate = r; if (this.state === 'playing') { this.cut(); this.speakCurrent(); } }
  /** 1.0.91: pronunciation tradition ('israeli' | 'chabad'); the current chunk is said again in the new one */
  /** 1.0.92: manual pitch offset in semitones (voice-pitch.js clampPitch); the current chunk is said again */
  setPitch(p) { this.opts.pitch = p; if (this.state === 'playing') { this.cut(); this.speakCurrent(); } }
  setHavara(h) { this.opts.havara = h; if (this.state === 'playing') { this.cut(); this.speakCurrent(); } }
  setGender(g) {
    const m0 = modelFor(this.opts.voiceGender, this.opts.variant); this.opts.voiceGender = g;
    const m1 = modelFor(g, this.opts.variant);
    if (this.state !== 'playing') return;
    this.cut();
    if (m1 === m0) { this.speakCurrent(); return; }
    // another model (natural ↔ noa): load it in the worker first; the caller checked that it is installed
    getWorker(m1).then(() => this.speakCurrent(), e => this.fail('piper-' + (e.code || 'load-failed')));
  }
}
