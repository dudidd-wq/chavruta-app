// Unit tests for Chavruta's pro-tts integration (Codi's v1.0.261 engine).
import assert from 'node:assert/strict';
import { PRO_PACK, VOCLEX, PHONIKUD_VOCAB, PHONIKUD_MODEL } from '../tts/pro-files.js';
import { VOICE_FILES } from '../tts/voice-files.js';
import { PRO_VOICES, packBytes, trimSilence } from '../tts/pro-voice.js';
import { analyze, splitChunk } from '../tts/analyzer.js';
import { guardSpeech, assertSafeIPA } from '../tts/pro-guard.js';
import { prepareSpeechForTTS } from '../tts/divine-tts.js';
import { textToIPA } from '../tts/g2p.js';
import * as bridge from '../tts/chavruta-pro-bridge.js';
import { splitFollowText, followPauseChunks, lettersOf } from '../tts/tts-live-hl.js';

// 1. Voices: 4 natural Hebrew voices (2 male, 2 female)
assert.deepEqual(
  PRO_VOICES.map(v => [v.id, v.gender, v.name]),
  [
    ['daniel', 'male', 'אליהו'],
    ['jonathan', 'male', 'שמעון'],
    ['yael', 'female', 'רחל'],
    ['noa', 'female', 'שרה'],
  ]
);

// 2. Asset URLs: absolute HTTPS URLs pointing to hosted chitas-reader / HuggingFace
const CHITAS_PREFIX = 'https://dudidd-wq.github.io/chitas-reader/voice/';
for (const [k, f] of Object.entries(PRO_PACK)) {
  assert.ok(f.url.startsWith(CHITAS_PREFIX), `PRO_PACK[${k}] must point to chitas-reader: ${f.url}`);
  assert.ok(f.size > 0 && /^[0-9a-f]{64}$/.test(f.sha256), `PRO_PACK[${k}] valid size+sha256`);
}
assert.ok(VOCLEX.url.startsWith(CHITAS_PREFIX), 'VOCLEX url');
assert.ok(PHONIKUD_VOCAB.url.startsWith(CHITAS_PREFIX), 'PHONIKUD_VOCAB url');
assert.ok(PHONIKUD_MODEL.url.startsWith('https://huggingface.co/Phonikud/'), 'PHONIKUD_MODEL url');
for (const [k, f] of Object.entries(VOICE_FILES)) {
  assert.ok(f.url.startsWith(CHITAS_PREFIX), `VOICE_FILES[${k}] must point to chitas-reader: ${f.url}`);
  assert.ok(f.size > 0, `VOICE_FILES[${k}] valid size`);
}
assert.ok(packBytes() > 90_000_000 && packBytes() < 150_000_000, 'packBytes in expected ~105MB range');

// 3. Divine-Name guard + prepareSpeechForTTS + Analyzer + G2P on Hebrew text
const sample = 'שְׁמַע יִשְׂרָאֵל יְהֹוָה אֱלֹהֵינוּ יְהֹוָה אֶחָד.';
const guarded = guardSpeech(sample);
assert.ok(guarded.guarded > 0, 'Divine-Name guard protects written Tetragrammaton');
assert.ok(!guarded.text.includes('יְהֹוָה'), 'Tetragrammaton replaced before G2P');
const prepared = prepareSpeechForTTS(sample, { divineName: 'hashem', guardNames: true });
assert.ok(!prepared.includes('יְהֹוָה'), 'prepareSpeechForTTS protects Name');
const ana = analyze(prepared);
assert.ok(ana.words.length >= 4, 'analyze produces word list');
const chunks = splitChunk(ana.text, { rate: 1 });
assert.ok(chunks.length >= 1 && chunks[0].text.length > 0, 'splitChunk produces playable piece');
const trace = [];
const ipa = textToIPA(ana.text, { data: {}, havara: 'israeli', trace });
assert.ok(typeof ipa === 'string' && ipa.length > 5, 'g2p produces IPA');
assertSafeIPA(ipa, trace);

// 4. Gapless edge silence trimmer (v1.0.261)
const sr = 24000;
const padded = new Float32Array(sr);
for (let i = Math.floor(sr * 0.25); i < Math.floor(sr * 0.75); i++) padded[i] = 0.2 * Math.sin(i * 0.1);
const trimmed = trimSilence(padded, sr);
assert.ok(trimmed.length < padded.length * 0.75 && trimmed.length > sr * 0.48, `trimSilence trims edges: ${trimmed.length}`);

// 5. Bridge exports (engine + live highlight)
assert.equal(bridge.PRO_VERSION, '1.0.261');
assert.equal(typeof bridge.createProSpeaker, 'function');
assert.equal(typeof bridge.installAndTest, 'function');
assert.equal(typeof bridge.enableCOI, 'function');
assert.equal(typeof bridge.disableCOI, 'function');
assert.ok(bridge.ERR_HE['pro-not-installed'], 'Hebrew error strings present');
for (const fn of ['prepareLiveBlock', 'showLiveChunk', 'clearLiveChunks', 'restoreLiveBlocks']) {
  assert.equal(typeof bridge[fn], 'function', `bridge.${fn} exported`);
}
assert.equal(bridge.LIVE_HL_PREFIX, 'chv-hl-');

// 6. Live highlight: display split into ~2-line chunks never drops or adds characters
const para = 'והנה כתיב וידעת היום והשבות אל לבבך כי הוי׳ הוא האלקים בשמים ממעל ועל הארץ מתחת אין עוד. ' +
  'וצריך להבין, וכי תעלה על דעתך שיש אלקים נשרה במים מתחת לארץ, שצריך להזהיר כל כך והשבות אל לבבך? ' +
  'אך הענין הוא, דכתיב לעולם הוי׳ דברך נצב בשמים, ופירש הבעל שם טוב ז״ל, כי דברך שאמרת יהי רקיע בתוך המים, תיבות ואותיות אלו הן נצבות ועומדות לעולם בתוך רקיע השמים.';
const parts = splitFollowText(para, 44);
assert.ok(parts.length >= 4, `long paragraph splits into several follow chunks (${parts.length})`);
assert.equal(parts.join(''), para, 'follow chunks concatenate back to the display text');
assert.ok(parts.every(p => lettersOf(p) > 0), 'no letter-free follow chunk');
assert.deepEqual(splitFollowText('כותרת קצרה', 44), ['כותרת קצרה'], 'short block stays one chunk');

// 7. Live highlight: prepared speech is sliced onto the display chunks; concatenation unchanged
const follow = parts.map((text, i) => ({ id: `chv-hl-1-${i}`, letters: lettersOf(text), text }));
const pauseList = [{ c: para.slice(0, 120), gap: 0.3 }, { c: para.slice(120), gap: 0.5 }];
const sliced = followPauseChunks(pauseList, follow);
assert.equal(sliced.map(x => x.c).join(''), para, 'sliced speech concatenates to the prepared text');
const ids = [...new Set(sliced.map(x => x.hl?.id))];
assert.ok(ids.length >= 3 && ids.every(id => /^chv-hl-1-\d+$/.test(id)), `slices carry follow chunk ids (${ids.join(',')})`);
const order = sliced.map(x => Number(x.hl.id.split('-').pop()));
assert.ok(order.every((v, i) => i === 0 || v >= order[i - 1]), 'chunk ids advance in reading order');
assert.ok(Math.abs(sliced.reduce((a, x) => a + (x.gap || 0), 0) - 0.8) < 1e-9, 'original pause gaps preserved');
const single = followPauseChunks([{ c: 'כותרת קצרה', gap: 0 }], [{ id: 'chv-hl-2-0', letters: 9 }]);
assert.equal(single.length, 1);
assert.equal(single[0].hl?.id, 'chv-hl-2-0', 'single-chunk block maps to its own id');

console.log('pro-tts.test.mjs: ALL PASS');
