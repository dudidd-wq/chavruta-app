// Pro voice (BlueV3 v3.0.1, weights MIT; vocoder OpenRAIL-M; voices LibriTTS-R CC BY 4.0) for chitas-reader:
// IPA -> 44.1 kHz audio. Port of the blue_onnx release path (MIT, Maxim Melichov): tagged text ids,
// duration_predictor_style, text_encoder, Euler flow steps (CFG baked into the graph), vocoder.
// Pure module: no DOM, works in a Worker and in Node (tests/bench). Every ORT tensor is disposed.
export const SR = 44100, FRAME = 512 * 6, LDIM = 144;
const REPL = { '“': '"', '”': '"', '‘': "'", '’': "'", '´': "'", '`': "'", '–': '-', '‑': '-', '—': '-', '_': ' ', '[': ' ', ']': ' ', '|': ' ', '^': ' ', '$': ' ' };
/** same normalisation as blue_onnx ipa_text.normalize_ipa */
export function normalizeIPA(t, { final = true, cont = '', seg = false } = {}) {
  t = String(t).trim().normalize('NFD');
  for (const [k, v] of Object.entries(REPL)) t = t.split(k).join(v);
  for (const p of [',', '.', '!', '?', ';', ':', "'"]) t = t.split(' ' + p).join(p);
  t = t.replace(/r/g, 'ʁ').replace(/g/g, 'ɡ').replace(/\s+/g, ' ').trim();
  if (!t.replace(/[\s.!?;:,'"]/g, '')) return ''; // empty / punctuation-only chunk: nothing to say (never a stray mark)
  if (seg) return t.replace(/\.+$/, ''); // non-last language segment: keep its own ? / , but no closing full stop
  if (!final) { t = t.replace(/[\s.!?;:,]+$/, ''); return t + cont; } // non-final sub-chunk: no synthetic sentence end, one continuation mark at most (plan §4.1.7)
  if (!/[.!?;:,'"')\]}…]$/.test(t)) t += '.';
  return t;
}
/** characters we map onto symbols the model knows (verified by tests); anything else is reported, never id 0 */
const FOLD = { 'ʃ': 'ʃ', 'ˌ': '', '\u0300': '', '\u0301': '', 'ː': '', 'x': 'χ', 'ħ': 'χ', 'ʕ': 'ʔ', 'ɑ': 'a', 'ɛ': 'e', 'ɔ': 'o', 'ɪ': 'i', 'ʊ': 'u', 'ə': 'e', 'w': 'v' };
/** -> { ids, unknown, phonemes }. `ipa` is a string (one language) or segments [{lang, ipa}] (e.g. Hebrew with an English span);
 *  each segment is wrapped in its own <lang> tags like encode_tagged; r -> ʁ only inside Hebrew segments. */
export function encodeIPA(ipa, c2i, lang = 'he', { final = true, cont = '' } = {}) {
  const segs = Array.isArray(ipa) ? ipa : [{ lang, ipa }], ids = [], unknown = [], dropped = []; let phonemes = 0;
  segs.forEach((sg, k) => {
    const L = sg.lang || 'he'; const last = k === segs.length - 1; let t = normalizeIPA(sg.ipa, last ? { final, cont } : { seg: true });
    if (L !== 'he') t = t.replace(/ʁ/g, 'r');
    for (const c of `<${L}>`) ids.push(c2i[c]);
    for (const ch of t) {
      if (c2i[ch] != null) { ids.push(c2i[ch]); phonemes++; continue; }
      const f = FOLD[ch];
      if (f != null) { unknown.push(ch); for (const c of f) if (c2i[c] != null) { ids.push(c2i[c]); phonemes++; } else dropped.push(c); continue; }
      unknown.push(ch); dropped.push(ch); // dropped: the analyzer guarantees this never happens for words (it announces instead)
    }
    for (const c of `</${L}>`) ids.push(c2i[c]);
  });
  if (ids.some(i => i == null)) throw new Error('blue-vocab-tag');
  return { ids, unknown, dropped, phonemes };
}
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
export function randn(n, seed) { const r = rng(seed), a = new Float32Array(n); for (let i = 0; i < n; i += 2) { const u = Math.max(r(), 1e-12), v = r(), m = Math.sqrt(-2 * Math.log(u)); a[i] = m * Math.cos(2 * Math.PI * v); if (i + 1 < n) a[i + 1] = m * Math.sin(2 * Math.PI * v); } return a; }
/** FNV-1a of the IPA: a stable per-text seed, so the same chunk always renders the same audio */
export function seedOf(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
/** trim to the predicted length, cut trailing low-energy tail, 8 ms fades, fixed per-voice gain + soft limiter */
export function finish(wav, dur, gain = 1) {
  let n = Math.min(wav.length, Math.round(dur * SR));
  const win = 441; let end = n;
  const keep = Math.round(SR * 0.06); // energy tail cut only in the last 15%, and always >= 60 ms after the last voiced window
  for (let i = n - win; i > n * 0.85; i -= win) { let e = 0; for (let j = i; j < i + win; j++) e += wav[j] * wav[j]; if (Math.sqrt(e / win) > 0.004) { end = Math.min(n, i + win + keep); break; } }
  n = end;
  const out = new Float32Array(n), fade = Math.round(SR * 0.008);
  for (let i = 0; i < n; i++) {
    let v = wav[i] * gain;
    v = Math.abs(v) > 0.8 ? Math.sign(v) * (0.8 + 0.2 * Math.tanh((Math.abs(v) - 0.8) / 0.2)) : v; // soft limit, ceiling ~ -1 dBFS
    const f = i < fade ? i / fade : (i > n - fade ? (n - i) / fade : 1);
    out[i] = v * f;
  }
  return out;
}
export async function createBlue(ort, { files, vocab, opts = {} }) {
  const so = { executionProviders: opts.ep || ['wasm'] /* onnxruntime-node callers pass ['cpu'] */, graphOptimizationLevel: 'all' };
  const sessions = {};
  // serial, one model buffer alive at a time: files[k] may be bytes or an async loader () => Uint8Array (fetch / cache read)
  const parts = opts.parts || ['dp', 'te', 've', 'voc', ...(files.ve1 ? ['ve1'] : [])]; // ve1: optional no-CFG vector estimator (cond branch only) // a pipeline worker may load only ['dp','te','ve'] or ['voc']
  for (const k of parts) { let b = typeof files[k] === 'function' ? await files[k]() : files[k]; files[k] = null; sessions[k] = await ort.InferenceSession.create(b, so); b = null; }
  const { dp, te, ve, voc, ve1 } = sessions, c2i = vocab.char_to_id;
  const T = (type, data, dims) => new ort.Tensor(type, data, dims);
  const styles = new Map();
  function styleTensors(voice) {
    if (!styles.has(voice)) styles.set(voice, {
      sdp: T('float32', Float32Array.from(voice.style_dp.data.flat(3)), voice.style_dp.dims),
      sttl: T('float32', Float32Array.from(voice.style_ttl.data.flat(3)), voice.style_ttl.dims),
    });
    return styles.get(voice);
  }
  let queue = Promise.resolve(); // synth calls are serialised: look-ahead requests never share or dispose each other's tensors
  let released = false;
  function synth(ipa, o = {}) { if (released) return Promise.reject(new Error('blue-released')); const run = queue.then(() => synth1(ipa, o)); /* calls made before release() still run: release1 is queued after them */ queue = run.catch(() => {}); return run; }
  async function synth1(ipa, o = {}) {
    const { voice, steps = 8, cfg = 4, speed = 1, seed, lang = 'he', gain = 1, cfgSteps = steps } = o; // cfgSteps: guided steps first, the rest on ve1
    const live = new Set(); // tensors created in this call: disposed in finally
    const mk = (...a) => { const t = T(...a); live.add(t); return t; };
    const own = o => { for (const v of Object.values(o)) live.add(v); return o; };
    const { ids, unknown, dropped, phonemes } = encodeIPA(ipa, c2i, lang, { final: o.final !== false, cont: o.cont || "" }), n = ids.length;
    if (!phonemes) return { audio: new Float32Array(0), sampleRate: SR, duration: 0, phonemes, unknown, dropped }; // empty chunk: silence, no model run
    const { sdp, sttl } = styleTensors(voice);
    try {
      const tid = mk('int64', BigInt64Array.from(ids.map(BigInt)), [1, n]), tmask = mk('float32', new Float32Array(n).fill(1), [1, 1, n]);
      let dur = own(await dp.run({ text_ids: tid, style_dp: sdp, text_mask: tmask })).duration.data[0];
      dur /= Math.max(speed * (voice.speed_scale?.[lang] ?? 1), 1e-6);
      const emb = own(await te.run({ text_ids: tid, style_ttl: sttl, text_mask: tmask })).text_emb;
      const L = Math.max(1, Math.ceil(Math.floor(dur * SR) / FRAME));
      let x = mk('float32', randn(LDIM * L, seed ?? seedOf(JSON.stringify(ipa))), [1, LDIM, L]);
      const lmask = mk('float32', new Float32Array(L).fill(1), [1, 1, L]), tot = mk('float32', Float32Array.of(steps), [1]), cs = mk('float32', Float32Array.of(cfg), [1]);
      for (let s = 0; s < steps; s++) {
        const cur = mk('float32', Float32Array.of(s), [1]);
        const r = await (s >= cfgSteps && ve1 ? ve1 : ve).run({ noisy_latent: x, text_emb: emb, style_ttl: sttl, latent_mask: lmask, text_mask: tmask, current_step: cur, total_step: tot, cfg_scale: cs });
        const nx = r.denoised_latent; live.delete(x); x.dispose?.(); x = nx; live.add(x); // previous Euler state freed at once
        live.delete(cur); cur.dispose?.();
      }
      if (o.latentOnly) return { latent: x.data.slice(), L, duration: dur, phonemes, unknown, dropped, gain };
      const wv = own(await voc.run({ latent: x })).waveform;
      const audio = finish(wv.data, dur, gain);
      return { audio, sampleRate: SR, duration: dur, phonemes, unknown, dropped };
    } finally { for (const t of live) { try { t.dispose?.(); } catch { /* already released */ } } live.clear(); }
  }
  /** pipeline stage 2 (vocoder worker): latent from synth(..., {latentOnly:true}) -> audio */
  function vocode(lat) { if (released) return Promise.reject(new Error('blue-released')); const run = queue.then(async () => { const t = T('float32', lat.latent, [1, LDIM, lat.L]); let w;
    try { w = await voc.run({ latent: t }); return { audio: finish(w.waveform.data, lat.duration, lat.gain), sampleRate: SR, duration: lat.duration, phonemes: lat.phonemes, unknown: lat.unknown, dropped: lat.dropped }; }
    finally { t.dispose?.(); if (w) for (const v of Object.values(w)) v.dispose?.(); } }); queue = run.catch(() => {}); return run; }
  function release() { released = true; const run = queue.then(() => release1()); queue = run.catch(() => {}); return run; } // waits for in-flight synth
  async function release1() { for (const t of styles.values()) { t.sdp.dispose?.(); t.sttl.dispose?.(); } styles.clear(); for (const s of Object.values(sessions)) await s.release?.(); }
  return { synth, vocode, release, sampleRate: SR };
}
