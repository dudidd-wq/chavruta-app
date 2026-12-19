// Phonikud worker (plan §4.1.3, §4.1.8): niqqud + stress for unvocalised Hebrew. A separate worker that the page
// terminates after each pass (WASM memory never shrinks). Model: int8 .onnx (MIT, Phonikud/phonikud-onnx, pinned
// commit) from Cache Storage only; lean session options (no CPU arena / memory pattern, basic graph optimisation).
// Input is stripped of all marks U+0591–U+05C7 (§4.1.2); output is aligned character by character to the input.
// Messages in: {type:'init', threads} · {type:'run', id, sentences:[string]}   out: {type:'ready', ms, threads} ·
// {type:'result', id, out:[string], ms} · {type:'error', id?, code, message}
import { PHONIKUD_MODEL, PHONIKUD_VOCAB } from './pro-files.js';
import { VOICE_FILES } from './voice-files.js';
import { decodePhonikud, encodePhonikud, CHUNK_TOKENS } from './phonikud-core.js';
const CACHE = 'voice-pro-v1', base = new URL('../', self.location.href);
let s = null, ort = null, vocab = null, loading = null;
async function cached(url) { const r = await (await caches.open(CACHE)).match(url); if (!r) throw Object.assign(new Error('phonikud missing'), { code: 'not-installed' }); return r; }
async function init(m) {
  const t = performance.now();
  ort = await import(new URL(VOICE_FILES.ort.url, base).href);
  ort.env.wasm.numThreads = self.crossOriginIsolated === true && typeof SharedArrayBuffer === 'function' ? Math.max(1, Math.min(4, m.threads || 4)) : 1;
  ort.env.wasm.wasmPaths = { wasm: new URL(VOICE_FILES.wasm.url, base).href };
  vocab = (await (await cached(new URL(PHONIKUD_VOCAB.url, base).href)).json()).vocab;
  const bytes = new Uint8Array(await (await cached(PHONIKUD_MODEL.url)).arrayBuffer());
  s = await ort.InferenceSession.create(bytes, { executionProviders: ['wasm'], enableCpuMemArena: false, enableMemPattern: false, graphOptimizationLevel: 'basic' });
  return { ms: Math.round(performance.now() - t), threads: ort.env.wasm.numThreads };
}
// §4.1.2: the model sees letters only – every mark U+0591–U+05C7 is removed before encoding (a partly pointed source
// word is merged with the prediction afterwards by analyzer.mergeNiqqud, letter by letter)
export const stripForPhonikud = t => String(t).replace(/[\u0591-\u05C7]/g, '');
async function runOne(raw) {
  const text = stripForPhonikud(raw);
  const { ids, offsets } = encodePhonikud(text, vocab), L = ids.length;
  const T = a => new ort.Tensor('int64', BigInt64Array.from(a.map(BigInt)), [1, L]);
  const feeds = { input_ids: T(ids), attention_mask: T(ids.map(() => 1)), token_type_ids: T(ids.map(() => 0)) }; let r;
  try { r = await s.run(feeds); return decodePhonikud(text, offsets, r.nikud_logits, r.shin_logits, r.additional_logits); }
  finally { for (const v of Object.values(feeds)) v.dispose?.(); if (r) for (const v of Object.values(r)) v.dispose?.(); }
}
self.onmessage = async ({ data: m }) => {
  if (m.type === 'init') { try { loading ??= init(m); self.postMessage({ type: 'ready', ...(await loading) }); } catch (e) { loading = null; self.postMessage({ type: 'error', code: e.code || 'load-failed', message: String(e?.message || e) }); } return; }
  if (m.type === 'run') {
    try { if (!s) await loading; const t = performance.now(), out = [];
      for (const sent of m.sentences) out.push(await runOne(sent));
      self.postMessage({ type: 'result', id: m.id, out, ms: Math.round(performance.now() - t) });
    } catch (e) { self.postMessage({ type: 'error', id: m.id, code: 'run-failed', message: String(e?.message || e) }); }
  }
};
void CHUNK_TOKENS;
