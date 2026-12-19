// Phonikud tokenizer + decoder (pure; used by phonikud-worker.js and tests). Character-level WordPiece of the model's
// tokenizer.json: NFKC + lowercase, one token per character, [CLS] ... [SEP]. Decoding = the upstream
// PhonikudModel.decode: 29 niqqud classes (argmax), shin/sin dot on ש only, and 3 sigmoid flags by logit > 0
// (hatama U+05AB, vocal shva U+05BD, prefix '|' – the prefix flag is not written into the text here).
export const NIKUD_CLASSES = ['', '<MAT_LECT>', '\u05BC', '\u05B0', '\u05B1', '\u05B2', '\u05B3', '\u05B4', '\u05B5', '\u05B6', '\u05B7', '\u05B8', '\u05B9', '\u05BA', '\u05BB', '\u05B0\u05BC', '\u05B1\u05BC', '\u05B2\u05BC', '\u05B3\u05BC', '\u05B4\u05BC', '\u05B5\u05BC', '\u05B6\u05BC', '\u05B7\u05BC', '\u05B8\u05BC', '\u05B9\u05BC', '\u05BA\u05BC', '\u05BB\u05BC', '\u05C7', '\u05C7\u05BC'];
export const SHIN_CLASSES = ['\u05C1', '\u05C2'];
export const HATAMA = '\u05AB', VSHVA = '\u05BD';
/** production chunk: <= 82 tokens (about 80 characters, the size measured in the G0 bench) cut at clause boundaries */
export const CHUNK_TOKENS = 82;
export function encodePhonikud(text, vocab) {
  const ids = [1], offsets = [[0, 0]];
  for (let i = 0; i < text.length; i++) { const ch = text[i].normalize('NFKC').toLowerCase(); ids.push(vocab[ch] ?? 0); offsets.push([i, i + 1]); }
  ids.push(2); offsets.push([0, 0]);
  return { ids, offsets };
}
const argmax = (t, i, k) => { let b = 0, bv = -Infinity; for (let j = 0; j < k; j++) { const v = t.data[i * k + j]; if (v > bv) { bv = v; b = j; } } return b; };
export function decodePhonikud(text, offsets, N, S, A, { stress = true } = {}) {
  const kN = N.dims[2], kS = S.dims[2], kA = A.dims[2]; let out = '';
  for (let i = 0; i < offsets.length; i++) {
    const [a, b] = offsets[i]; if (b - a !== 1) continue;
    const ch = text[a];
    if (!/[\u05D0-\u05EA]/.test(ch)) { out += ch; continue; }
    let nik = NIKUD_CLASSES[argmax(N, i, kN)];
    if (nik === '<MAT_LECT>') nik = '';
    const shin = ch === 'ש' ? SHIN_CLASSES[argmax(S, i, kS)] : '';
    const hat = stress && A.data[i * kA] > 0 ? HATAMA : '', vs = A.data[i * kA + 1] > 0 ? VSHVA : '';
    out += ch + shin + nik + hat + vs;
  }
  return out;
}
/** Split a text into Phonikud chunks of <= CHUNK_TOKENS characters at clause boundaries (punctuation, then spaces). */
export function chunkForPhonikud(text, max = CHUNK_TOKENS - 2) {
  const out = []; let rest = String(text);
  while (rest.length > max) {
    let cut = -1; for (const re of [/[.,;:?!׃]\s/g, /\s/g]) { let m; re.lastIndex = 0; while ((m = re.exec(rest)) && m.index < max) cut = m.index + 1; if (cut > max / 3) break; }
    if (cut <= 0) cut = max;
    out.push(rest.slice(0, cut)); rest = rest.slice(cut);
  }
  if (rest) out.push(rest);
  return out;
}
