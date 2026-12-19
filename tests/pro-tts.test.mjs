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

// 8. Regression (Dudi, 19.12.2026): skipped words, unopened abbreviations, wrong nikud.
import { readFileSync } from 'node:fs';
import { prepareChavrutaSpeech } from '../tts/chavruta-speech.js';
{
  const letters = s => (String(s).match(/[\u05D0-\u05EA]/g) || []).length;
  const P = t => prepareSpeechForTTS(t, { divineName: 'hashem', guardNames: true, stress: true });
  const say = t => P(prepareChavrutaSpeech(t));
  const bare = s => s.replace(/[\u0591-\u05C7]/g, '').replace(/["\u05F4]/g, '"');

  // 8a. Bracketed text is read, not deleted (real Tanya passages)
  const br1 = 'הרי בשעה שעושה עונות נקרא רשע גמור [ואם אח"כ עשה תשובה נקרא צדיק גמור] ואפילו העובר';
  assert.ok(bare(say(br1)).includes('ואם אַחַר כָּךְ עשה תשובה נקרא צדיק גמור'.replace(/[\u0591-\u05C7]/g, '')), 'bracketed Tanya text is read');
  const br2 = 'תניא [בספ"ג דנדה] משביעים אותו תהי צדיק ואל תהי רשע ואפי\' כל העולם כולו';
  assert.ok(letters(say(br2)) >= letters(br2.replace(/[\[\]]/g, '')) - 2, 'citation in brackets is kept');
  assert.ok(say(br2).includes('דנדה'), 'bracketed citation words kept');
  assert.ok(say('כף הקלע [לבדו]').includes('לבדו'), 'bracketed [לבדו] kept');
  assert.ok(say('והתורה [והתורה היא נצחית]').includes('נצחית'), 'bracketed sentence kept');

  // 8b. Chabad abbreviations are opened (with nikud), including ones the old expandAbbr destroyed
  const cases = [
    ['שמח"ת', 'שמחת תורה'], ['בשמח"ת', 'בשמחת תורה'], ['הו"ע', 'הוא ענין'], ['שזהו"ע', 'שזהו הוא ענין'],
    ['המו"ל', 'המוציא לאור'], ['(עמ\' תנז)', '(עמוד תנז'], ['ארז"ל', 'אמרו רבותינו זכרונם לברכה'],
    ['ואפי\'', 'ואפילו'], ['לעבו\'', 'לעבוד'], ['תהי\'', 'תהיה'], ['ושתי\'', 'ושתיה'], ['ספי\'', 'ספירות'],
    ['שלכאו\'', 'שלכאורה'], ['בנ"י', 'בני ישראל'], ['שבנ"י', 'שבני ישראל'], ['לכאו"א', 'לכל אחד ואחד'],
    ['עאכו"כ', 'על אחת כמה וכמה'], ['כמ"פ', 'כמה פעמים'], ['ביהמ"ק', 'בית המקדש'], ['ש"פ נח', 'שבת פרשת נח'],
    ['בפ\' תשא', 'בפרשת תשא'], ['(ומ"ש בזוהר ח"ג ד\' רל"א', 'דף מאתים'], ['ד\' כוסות', 'ארבע כוסות'],
    ['מצינו בגמרא ה\' חלוקות', 'חמש חלוקות'], ['אהבת ה\' ופחדו', 'אהבת השם'], ['כנ"ל ס"א)', 'סעיף א'],
    ['שבת בראשית תשכ"ז', 'תַּשְׁכַּ"ז'], ['ועד תנש"א', 'תַּנְשַׁ"א'],
  ];
  for (const [src, want] of cases) {
    const got = bare(say(src));
    assert.ok(got.includes(bare(want)), 'abbreviation opened: ' + src + ' -> ' + got + ' (expected ' + want + ')');
  }
  assert.ok(!/ארזל|לעבו /.test(bare(say('ארז"ל לעבו\' ה\''))), 'gershayim/geresh not stripped into stubs');
  assert.ok(bare(say('הס"א')).includes('סטרא אחרא'), 'הס"א stays סטרא אחרא');
  assert.ok(bare(say('מ\'האט')).includes("מ'האט"), 'Yiddish מ\'האט unchanged');
  assert.ok(bare(say('כמו "לא תרצח" ו"לא תגנוב"')).includes('ו "לא תגנוב"') || bare(say('ו"לא תגנוב"')).includes('"לא'), 'opening quote after prefix separated');

  // 8c. Nikud: source nikud preserved; supplementary lexicon points common unvocalised words
  const voc = 'וְצָרִיךְ לְהָבִין, דְּהָא תְּנַן';
  assert.equal(prepareChavrutaSpeech(voc), voc, 'source nikud is preserved unchanged');
  const lex = JSON.parse(readFileSync(new URL('../tts/chavruta-nikud.json', import.meta.url), 'utf8'));
  assert.ok(Object.keys(lex).length > 5000, 'supplementary nikud lexicon loaded');
  for (const [w, want] of [['כל', 'כָּל'], ['הוא', 'הוּא'], ['כולו', 'כּוּלּוֹ'], ['נפש', 'נֶפֶשׁ'], ['בראשית', 'בְּרֵאשִׁית']]) {
    assert.equal(lex[w], want, 'lexicon nikud for ' + w);
  }
  for (const [k, v] of Object.entries(lex)) {
    assert.ok(/^[\u05D0-\u05EA]/.test(v) && !v.includes('\u05BE'), 'lexicon entry well formed: ' + k);
    assert.equal(v.replace(/[^\u05D0-\u05EA]/g, ''), k, 'lexicon entry keeps the letters: ' + k);
  }
  const merged = bridge.mergeLex({ uni: { 'כל': 'כֹּל' }, bi: {}, tri: {} }, lex);
  assert.equal(merged.uni['כל'], 'כֹּל', 'voc-lex wins over the supplementary lexicon');
  assert.equal(merged.uni['כולו'], 'כּוּלּוֹ', 'supplement fills words missing from voc-lex');
  const a = analyze(say('כל העולם כולו נפש האלהית'), { lex: bridge.mergeLex(null, lex) });
  const niq = Object.fromEntries(a.words.map(w => [w.orig.replace(/[\u0591-\u05C7]/g, ''), w.niq]));
  assert.equal(niq['כל'], 'כָּל', 'analyze points כל');
  assert.equal(niq['כולו'], 'כּוּלּוֹ', 'analyze points כולו');
  const ipa = textToIPA(a.text, { data: {} });
  assert.ok(/kol/.test(ipa.replace(/ˈ/g, '')) && /kulo/.test(ipa.replace(/ˈ/g, '')), 'g2p pronounces pointed כל / כולו with vowels: ' + ipa);

  // 8d. Wiring: the pro path uses the new preparation and keeps brackets
  const appSrc = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  const bridgeSrc = readFileSync(new URL('../tts/chavruta-pro-bridge.js', import.meta.url), 'utf8');
  assert.ok(/createProSpeaker\(\s*st\.blocks,\s*cleanPro,/.test(appSrc), 'pro speaker receives cleanPro');
  const cleanProSrc = appSrc.slice(appSrc.indexOf('function cleanPro('), appSrc.indexOf('function collect('));
  assert.ok(cleanProSrc.length > 50 && !cleanProSrc.includes('\\[') && !cleanProSrc.includes('expandAbbr'), 'cleanPro neither drops brackets nor expands abbreviations');
  assert.ok(bridgeSrc.includes('prepareChavrutaSpeech(cleanFn(el, false))'), 'bridge prepares text with prepareChavrutaSpeech');
  assert.ok(bridgeSrc.includes('mergeLex(await loadVoclex(), await loadChavrutaNikud())'), 'bridge merges the supplementary lexicon');
  assert.ok(/\.filter\(e => cleanPro\(e\)\.length > 1\)/.test(appSrc), 'collect keeps blocks that are only bracketed text');

  // 8e. Further abbreviations, letter names and references found in the corpus
  const more = [
    ['לקו"ש חט"ו בתחלתו', 'חלק חמש עשרה'], ['תו"מ חכ"ט', 'תורת מנחם חלק עשרים ותשע'], ['לקו"ש חל"ה', 'חלק שלושים וחמש'],
    ['דתו"מ דעכשיו', 'תורה ומצוות'], ['כנ"ל ס"ג', 'סעיף גימל'], ['(ס"ד)', 'סעיף דלת'], ['בס"ד', 'בסיעתא דשמיא'],
    ['ח"ח ס"ע ה', 'סוף עמוד'], ['סע"א ואילך', 'סוף עמוד אלף'], ['בבא הד\u05F3', 'בבא הרביעית'], ['בחדרו הק\u05F3', 'בחדרו הקדוש'],
    ['ע\u05F3 תשד', 'עמוד שבע מאות וארבע'], ['ע\u05F3 12', 'עמוד'], ['בע\u05F3 5', 'בעמוד'], ['וע\u05F3 12', 'ועיין'],
    ['אור הממכ"ע', 'הממלא כל עלמין'], ['בחי\u05F3 ח"ס', 'חכמה סתימאה'], ['ר"ת', 'ראשי תבות'], ['יחוד זו"ן', 'זעיר ונוקבא'],
    ['באל"ף דל"ת', 'באלף דלת'], ['אות בי"ת', 'אות בית'], ['יו"ד וא"ו', 'יוד ואו'], ['ה"א ראשונה', 'הא ראשונה'],
    ['מ"ם סתומה', 'מם סתומה'], ['נו"ן פשוטה', 'נון פשוטה'], ['ודשמח"ת', 'ודשמחת תורה'],
  ];
  for (const [src, want] of more) {
    const got = bare(say(src));
    assert.ok(got.includes(bare(want)), 'abbreviation opened: ' + src + ' -> ' + got + ' (expected ' + want + ')');
  }
  assert.ok(bare(say('ס"א וקליפה')).includes('סטרא אחרא'), 'ס"א outside reference stays סטרא אחרא');
  const bracketOnly = '[כ"ק אדמו"ר שליט"א צוה לנגן ניגון אדמו"ר האמצעי].';
  assert.ok(bare(say(bracketOnly)).includes('צוה לנגן'), 'a block that is only bracketed text is read');

}

console.log('pro-tts.test.mjs: ALL PASS');
