// Pro voice worker (plan §4.2): BlueV3 from Cache Storage ('voice-pro-v1'; never the network), IPA from the shared G2P.
// Threads only when this worker is cross-origin isolated (COI from the service worker, §8.2) and SharedArrayBuffer
// exists; otherwise 1 thread and a report (never a crash). Messages in:
//   {type:'init', threads, voices:[names]} · {type:'synth', id, text, accents, havara, voice, steps, final, cont, speed, seed}
//   {type:'ipa', id, text, accents, havara} (analysis view) · {type:'release'}
// Messages out: {type:'ready', ms, threads, coi} · {type:'audio', id, audio, sampleRate, ipa, ms, suspect, unknown}
//   {type:'ipa', id, ipa, trace, guarded} · {type:'error', id?, code, message}  (audio also carries guarded: Names replaced)
import { createBlue, SR } from './blue-core.js';
import { textToIPA } from './g2p.js';
import { PRO_PACK } from './pro-files.js';
import { VOICE_FILES } from './voice-files.js';
import { runtimeCheck } from './pro-checks.js';
import { guardSpeech, assertSafeIPA } from './pro-guard.js';

const CACHE = 'voice-pro-v1', base = new URL('../', self.location.href);
let blue = null, loading = null, stress = null, threads = 1; const voices = new Map();
async function cached(rel) {
  const r = await (await caches.open(CACHE)).match(new URL(rel, base).href);
  if (!r) throw Object.assign(new Error('pro file missing: ' + rel), { code: 'not-installed' });
  return r;
}
async function init(m) {
  const t = performance.now();
  const iso = self.crossOriginIsolated === true && typeof SharedArrayBuffer === 'function';
  // the ORT bundle is imported by URL (the service worker serves it from the voice caches): its pthread workers need a
  // real same-origin script URL under COI (measured in G0 with coi-bench)
  const ort = await import(new URL(VOICE_FILES.ort.url, base).href);
  threads = iso ? Math.max(1, Math.min(4, m.threads || 4)) : 1;
  ort.env.wasm.numThreads = threads; ort.env.wasm.proxy = false;
  ort.env.wasm.wasmPaths = { wasm: new URL(VOICE_FILES.wasm.url, base).href };
  stress = await (await cached(VOICE_FILES.stress.url)).json();
  const vocab = await (await cached(PRO_PACK['vocab.json'].url)).json();
  const ld = k => async () => new Uint8Array(await (await cached(PRO_PACK[k].url)).arrayBuffer());
  blue = await createBlue(ort, { files: { dp: ld('duration_predictor_style.onnx'), te: ld('text_encoder.onnx'), ve: ld('vector_estimator.onnx'), voc: ld('vocoder.onnx') }, vocab });
  return { ms: Math.round(performance.now() - t), threads, coi: iso };
}
async function voice(name) {
  if (!voices.has(name)) voices.set(name, await (await cached(PRO_PACK[`voices/${name}.json`].url)).json());
  return voices.get(name);
}
// Divine-Name guard (§4.1.7 C) before G2P: a Name that reached the worker written is read as הַשֵּׁם, never as written.
// Inline stress tags (accents.primary) belong to the unguarded text: they are dropped when the guard changed it.
function guarded(m) { return { ...m, ...guardSpeech(m.text, m.accents) }; }
const ipaOf = (m, trace) => textToIPA(m.text, { data: stress || {}, accents: m.accents || null, havara: m.havara || 'israeli', trace });
self.onmessage = async ({ data: m }) => {
  if (m.type === 'init') {
    try { loading ??= init(m); self.postMessage({ type: 'ready', ...(await loading) }); }
    catch (e) { loading = null; self.postMessage({ type: 'error', code: e.code || 'load-failed', message: String(e?.message || e) }); }
    return;
  }
  if (m.type === 'ipa') {
    try {
      if (!blue) await loading;
      const trace = [], g = guarded(m), ipa = ipaOf(g, trace);
      assertSafeIPA(ipa, trace);
      self.postMessage({ type: 'ipa', id: m.id, ipa, trace, guarded: g.guarded || 0 });
    } catch (e) { self.postMessage({ type: 'error', id: m.id, code: e.code || 'ipa-failed', message: String(e?.message || e) }); }
    return;
  }
  if (m.type === 'release') { try { await blue?.release(); } finally { blue = null; loading = null; } return; }
  if (m.type === 'synth') {
    try {
      if (!blue) await loading;
      const g = guarded(m), t = performance.now(), trace = [], ipa = ipaOf(g, trace), v = await voice(m.voice);
      // the IPA and geresh checks (§4.1.7 C): never voice a written Tetragrammaton or output a geresh letter as a bare consonant
      assertSafeIPA(ipa, trace);
      const o = { voice: v, steps: m.steps || 4, final: m.final !== false, cont: m.final === false ? (m.cont || ',') : '', speed: m.speed || 1 };
      let r = await blue.synth(ipa, { ...o, seed: m.seed }), chk = runtimeCheck(r.audio, SR, ipa);
      // coarse runtime check (§4.2): internal silence / extreme length -> render once more with another seed
      if (!chk.ok) { r = await blue.synth(ipa, { ...o, seed: ((m.seed ?? 0) + 7919) >>> 0 }); chk = runtimeCheck(r.audio, SR, ipa); }
      const suspect = !chk.ok ? chk.reason : (r.dropped?.length ? 'unknown-ipa' : false);
      self.postMessage({ type: 'audio', id: m.id, audio: r.audio, sampleRate: SR, ipa, ms: Math.round(performance.now() - t), suspect, unknown: r.unknown || [], dropped: r.dropped || [], guarded: g.guarded || 0 }, [r.audio.buffer]);
    } catch (e) { self.postMessage({ type: 'error', id: m.id, code: e.code || 'synth-failed', message: String(e?.message || e) }); }
  }
};
