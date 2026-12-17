// Nura Quran Lab server. No dependencies: node server.mjs
// Stores attempts on disk, judges writing with rules.js, judges voice with Gemini if GEMINI_API_KEY is set.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { judgeWriting, LETTERS } from './public/rules.js';
import { WORDS, wordAr } from './public/words.js';
import { PAIRS } from './public/pairs.js';
import { HARAKAT, VOWEL, MARK, sayWith } from './public/harakat.js';
import { msg, isLang, DEFAULT_LANG } from './public/i18n.js';

// Hints are stored as language-neutral messages {key, vars} and translated in the browser. Only the coach comment (written by Gemini) is language-specific.
const LANG_NAMES = { id: 'Indonesian', en: 'English' };

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DATA = process.env.DATA_DIR || path.join(ROOT, 'data');
const GEMINI_BASE = process.env.GEMINI_BASE || 'https://generativelanguage.googleapis.com'; // overridable only so tests can use a mock
const DB = path.join(DATA, 'attempts.json');
const EVENTS = path.join(DATA, 'events.json');
const loadEvents = () => { try { return JSON.parse(fs.readFileSync(EVENTS, 'utf8')); } catch { return []; } };
const PORT = process.env.PORT || 5180;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash'; // gemini-2.0-flash returned 404 on this account (14 Dec 2026)
for (const d of ['audio', 'img']) fs.mkdirSync(path.join(DATA, d), { recursive: true });

// ponytail: whole JSON file rewritten on each save; fine for 20-30 children, use SQLite past a few thousand attempts.
const load = () => (fs.existsSync(DB) ? JSON.parse(fs.readFileSync(DB, 'utf8')) : []);
const save = (all) => fs.writeFileSync(DB, JSON.stringify(all, null, 1));

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.png': 'image/png' };

const AZURE_KEY = process.env.AZURE_SPEECH_KEY;
const AZURE_REGION = process.env.AZURE_SPEECH_REGION;
const AZURE_LOCALE = process.env.AZURE_LOCALE || 'ar-SA';
// ponytail: guessed thresholds, one place. Tune only against teacher labels, never by feel.
const AZURE_PASS = 85, AZURE_ALMOST = 60;
const AZURE_ON = Boolean(AZURE_KEY && AZURE_REGION);
const NOT_SURE_HINT = msg('judge.notsure');
const referenceText = (target, harakat = 'fathah') => (target === 'alif' ? { fathah: 'أَ', kasrah: 'إِ', dammah: 'أُ' }[harakat] : LETTERS[target].ar + MARK[harakat]); // letter + vowel mark (default fathah)

// Azure Pronunciation Assessment (REST). Report ch. 8.1: Arabic phoneme detail may come back empty; phonemeCount in `raw` records that.
async function judgeAzure(wavBase64, target, harakat) {
  const header = Buffer.from(JSON.stringify({ ReferenceText: referenceText(target, harakat), GradingSystem: 'HundredMark', Granularity: 'Phoneme', Dimension: 'Comprehensive', EnableMiscue: true })).toString('base64');
  const url = `https://${AZURE_REGION}.stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=${AZURE_LOCALE}&format=detailed`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Ocp-Apim-Subscription-Key': AZURE_KEY, 'Content-Type': 'audio/wav; codecs=audio/pcm; samplerate=16000', Accept: 'application/json', 'Pronunciation-Assessment': header },
    body: Buffer.from(wavBase64, 'base64'),
  });
  if (!res.ok) return { verdict: 'not_sure', hint: NOT_SURE_HINT, reasons: [`azure http ${res.status}`] };
  const j = await res.json();
  const nb = j.NBest?.[0];
  if (j.RecognitionStatus !== 'Success' || !nb) return { verdict: 'not_sure', hint: NOT_SURE_HINT, reasons: [`azure status ${j.RecognitionStatus}`], raw: { status: j.RecognitionStatus } };
  const pa = nb.PronunciationAssessment || {};
  const words = nb.Words || [];
  const miscue = words[0]?.PronunciationAssessment?.ErrorType || 'None';
  const phonemeCount = words.reduce((n, w) => n + (w.Phonemes?.length || 0), 0);
  const acc = pa.AccuracyScore;
  const raw = { status: j.RecognitionStatus, accuracy: acc, fluency: pa.FluencyScore, completeness: pa.CompletenessScore, pron: pa.PronScore, miscue, phonemeCount, heard: nb.Display };
  const reasons = [`accuracy ${acc}`, ...(phonemeCount ? [] : ['no phoneme detail'])];
  if (typeof acc === 'number' && acc >= AZURE_PASS && miscue === 'None') return { verdict: 'pass', hint: msg('judge.voice.pass'), reasons, raw };
  if (typeof acc === 'number' && acc >= AZURE_ALMOST) return { verdict: 'almost', hint: msg('judge.voice.almost'), reasons, raw };
  return { verdict: 'not_sure', hint: NOT_SURE_HINT, reasons, raw }; // low score is not trusted as "wrong" (one-sided, report ch. 3.3)
}

// Single place that talks to Gemini. tokens = usageMetadata.totalTokenCount, logged per call so cost per attempt can be computed later.
async function gemini(parts, { retry429 = false } = {}) {
  let res = await geminiFetch(parts);
  if (res.status === 429 && retry429) { // per-minute quota: only background calls wait and retry, the child's judge call never waits
    await new Promise((r) => setTimeout(r, Math.min(30, Number(res.headers.get('retry-after')) || 15) * 1000));
    res = await geminiFetch(parts);
  }
  if (!res.ok) return { status: res.status };
  const j = await res.json();
  let data = {};
  try { data = JSON.parse(j.candidates?.[0]?.content?.parts?.[0]?.text || '{}'); } catch { /* empty data -> callers treat as not sure */ }
  return { data, tokens: j.usageMetadata?.totalTokenCount };
}
const geminiFetch = (parts) => fetch(`${GEMINI_BASE}/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ contents: [{ parts }], generationConfig: { temperature: 0, responseMimeType: 'application/json' } }),
});

async function judgeGemini(wavBase64, target, harakat) {
  if (harakat) return judgeGeminiVowel(wavBase64, target, harakat);
  const names = Object.values(LETTERS).map((l) => `${l.say} (${l.ar})`).join(', ');
  const prompt = `A child says one Arabic letter sound with fathah. Candidates (name, then the letter): ${names}. `
    + 'Heavy letters (sho, dho, tho, zho) sound deeper than their light twins (sa, da, ta, za). hha is a deep throat h, ha is a soft breathy h, \'a is the throat sound of ain. '
    + 'Which sound is it? Reply JSON only with the name only (no letter): {"heard":"<one candidate name or unclear>","confident":true|false}';
  const g = await gemini([{ text: prompt }, { inlineData: { mimeType: 'audio/wav', data: wavBase64 } }]);
  if (g.status) return { verdict: 'not_sure', hint: msg('judge.notsure.short'), reasons: [`gemini http ${g.status}`], judge: 'gemini' };
  const r = g.data;
  const want = LETTERS[target].say;
  const base = { judge: 'gemini', raw: r, tokens: g.tokens };
  // One-sided: only a confident exact match is a pass (report ch. 3.3).
  const matches = (h) => h === want || h === LETTERS[target].ar; // name or Arabic letter; never the key ('ha' is also a name)
  if (matches(r.heard) && r.confident === true) return { ...base, verdict: 'pass', hint: msg('judge.voice.pass.say', { say: want }), reasons: [] };
  if (r.heard && r.heard !== 'unclear' && !matches(r.heard) && r.confident === true) return { ...base, verdict: 'almost', hint: msg('judge.voice.almost'), reasons: [`heard ${r.heard}`] };
  return { ...base, verdict: 'not_sure', hint: NOT_SURE_HINT, reasons: ['low confidence'] };
}

// Mode Dewasa (Harakat, placement): the letter AND the short vowel must match. Without the vowel check, "bi" asked for "ba" would be a false accept.
async function judgeGeminiVowel(wavBase64, target, harakat) {
  const names = Object.values(LETTERS).map((l) => `${l.say} (${l.ar})`).join(', ');
  const prompt = `A person says one Arabic letter with a short vowel. Candidates (name given with fathah, then the letter): ${names}. Report the letter by its candidate name even if the vowel is not fathah, and report the vowel separately. `
    + 'Heavy letters (sho, dho, tho, zho) sound deeper than their light twins (sa, da, ta, za). hha is a deep throat h, ha is a soft breathy h, \'a is the throat sound of ain. '
    + 'Which letter is it, and which short vowel (a = fathah, i = kasrah, u = dammah)? Reply JSON only: {"heard":"<one candidate name or unclear>","vowel":"a|i|u|unclear","confident":true|false}';
  const g = await gemini([{ text: prompt }, { inlineData: { mimeType: 'audio/wav', data: wavBase64 } }]);
  if (g.status) return { verdict: 'not_sure', hint: msg('judge.notsure.short'), reasons: [`gemini http ${g.status}`], judge: 'gemini' };
  const r = g.data, want = LETTERS[target].say, base = { judge: 'gemini', raw: r, tokens: g.tokens };
  const letterOk = r.heard === want || r.heard === LETTERS[target].ar, vowelOk = r.vowel === VOWEL[harakat];
  const sure = r.confident === true && r.heard && r.heard !== 'unclear';
  if (sure && letterOk && vowelOk) return { ...base, verdict: 'pass', hint: msg('judge.voice.pass.say', { say: sayWith(want, harakat) }), reasons: [] };
  const vowelWrong = !vowelOk && ['a', 'i', 'u'].includes(r.vowel); // an unclear vowel is not evidence of a wrong one
  if (sure && (!letterOk || vowelWrong)) return { ...base, verdict: 'almost', hint: msg('judge.voice.almost'), reasons: [...(letterOk ? [] : [`heard ${r.heard}`]), ...(vowelWrong ? [`vowel ${r.vowel}`] : [])] };
  return { ...base, verdict: 'not_sure', hint: NOT_SURE_HINT, reasons: ['low confidence'] };
}

// Closed-task letter recognition from the PNG (report ch. 6.4 conclusion 2). Not calibrated: always checked against the rules judge.
async function recognizeLetterImage(pngDataUrl) {
  const where = { above: 'above', below: 'below' };
  const names = Object.entries(LETTERS).map(([k, l]) => `${k} (${l.ar}, ${l.dots ? `${l.dots} dot${l.dots > 1 ? 's' : ''} ${l.bowl ? 'inside the bowl' : where[l.pos]}` : 'no dots'})`).join('; ');
  const prompt = `A young child wrote ONE Arabic letter by hand with no guide. Candidates (name, then the letter and its dots): ${names}. `
    + 'Dots matter: letters with the same body differ only by their dots. '
    + 'Which letter is it? If it is scribbles, several letters, or none of the candidates, answer "unclear". '
    + 'Reply JSON only with the name only: {"heard":"<candidate name or unclear>","confident":true|false}';
  const g = await gemini([{ text: prompt }, { inlineData: { mimeType: 'image/png', data: pngDataUrl.split(',')[1] } }]);
  if (g.status) return { error: `gemini-image http ${g.status}` };
  return { heard: typeof g.data.heard === 'string' ? (AR_TO_KEY[g.data.heard.trim()] || g.data.heard.trim().toLowerCase()) : null, confident: g.data.confident === true, tokens: g.tokens };
}

// Teacher-style coach: score 0-10 + one-action comment for TEACHERS AND PARENTS ONLY. The child never sees a number (report ch. 3).
// Score = mean of rubric parts. It is an uncalibrated AI opinion: it is stored next to the teacher label so Metrik can show how far it can be trusted.
const RUBRIC = { writing: ['shape', 'dots', 'neatness'], voice: ['sound', 'clarity'] };
const TRACE_REASONS = ['short', 'reversed', 'start', 'coverage', 'end', 'off', 'dot'];
function cleanTraceComment(c) { // {base, retries, reasons}, built by traceComment() in the browser; never free text from the client
  const o = c && typeof c === 'object' ? c : {};
  return { base: ['great', 'good', 'ok', 'many'].includes(o.base) ? o.base : 'ok', retries: Math.max(0, Math.round(Number(o.retries) || 0)), reasons: (Array.isArray(o.reasons) ? o.reasons : []).filter((r) => TRACE_REASONS.includes(r)) };
}
async function coach(kind, target, mediaPart, result, lang = DEFAULT_LANG, harakat = 'fathah') {
  if (!GEMINI_KEY || process.env.COACH === 'off') return null; // COACH=off halves Gemini calls (free tier is limited per minute)
  const parts = RUBRIC[kind];
  const task = kind === 'writing'
    ? 'wrote ONE Arabic letter by hand. shape = how close the body is to the real letter; dots = correct number and position of dots (10 if the letter has no dots); neatness = steadiness and proportion.'
    : `said ONE Arabic letter with ${harakat}. sound = how close it is to the target sound; clarity = clear, steady, no noise or hesitation.`;
  // Honesty rules (teacher feedback: an open-loop, wobbly fa got 8/10 "sudah bagus"):
  // 1) the automatic checker's verdict is NOT given, so the rating is independent and cannot be anchored on "pass";
  // 2) flaws are listed first, then scored; 3) the score is capped by the number of flaws (code below), the model cannot talk its way past it.
  const prompt = `You are an honest, strict Quran teacher writing a private assessment for the teacher and parents (the child will never see it). Do not flatter. A child ${task} Target letter: ${target} (${LETTERS[target].ar}). `
    + `Step 1: list the concrete visible flaws compared with the correct letter, in "flaws" (max 3 short ${LANG_NAMES[lang]} phrases, e.g. "kepala huruf tidak menutup", "ekor bergelombang", "titik terlalu jauh"). Empty list only if it is practically textbook. `
    + `Step 2: rate each part 0-10. Anchors: 10 = textbook; 8 = clearly the right letter, only tiny flaws; 6 = recognisable but with clear flaws; 4 = ambiguous or could be read as another letter; 2 = mostly wrong; 0 = unreadable. A typical hand-made attempt by a 5-year-old is 4-7. When unsure between two scores, choose the lower one. `
    + `Step 3: "comment": at most 2 short ${LANG_NAMES[lang]} sentences for the teacher; name the biggest flaw first (no praise that the flaws contradict), then ONE concrete action for the next try. `
    + `Reply JSON only: {"flaws":["..."],${parts.map((p) => `"${p}":0-10`).join(',')},"comment":"..."}`;
  const g = await gemini([{ text: prompt }, mediaPart], { retry429: true });
  if (g.status) return { error: `coach http ${g.status}` };
  const nums = parts.map((p) => Number(g.data[p]));
  if (nums.some((n) => !Number.isFinite(n))) return { error: 'coach returned no scores' };
  const clamp = (n) => Math.max(0, Math.min(10, n));
  const flaws = (Array.isArray(g.data.flaws) ? g.data.flaws : []).map((f) => String(f).slice(0, 80)).slice(0, 3);
  const cap = Math.max(2, 10 - 2 * flaws.length); // each flaw the model itself named lowers the ceiling by 2 (guess, uncalibrated)
  const azureAcc = result.judges?.find((j) => j.id === 'azure')?.raw?.accuracy; // Azure's own 0-100 is a better voice score than an LLM guess
  const useAzure = kind === 'voice' && typeof azureAcc === 'number';
  return {
    score: useAzure ? Math.round(azureAcc / 10) : Math.min(cap, Math.round(clamp((nums.reduce((a, b) => a + b, 0) / nums.length + Math.min(...nums)) / 2))), // blend with the weakest part so one wrong part (e.g. wrong dots) is not averaged away
    source: useAzure ? 'azure' : 'gemini',
    parts: Object.fromEntries(parts.map((p, i) => [p, Math.min(clamp(nums[i]), useAzure ? 10 : cap)])),
    flaws,
    comment: String(g.data.comment || '').slice(0, 300),
    tokens: g.tokens,
  };
}

const AR_TO_KEY = Object.fromEntries(Object.entries(LETTERS).map(([k, l]) => [l.ar, k])); // Gemini sometimes answers with the letter itself
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// Writing = rules judge + image recognizer. Pass only when both agree. Without a Gemini key it is the rules judge alone.
async function judgeWritingCombined(strokes, png, target) {
  const rules = judgeWriting(strokes, target);
  const judges = [{ id: 'rules', verdict: rules.verdict, hint: rules.hint, reasons: rules.reasons, ms: 0 }];
  if (!GEMINI_KEY || rules.verdict === 'try_again') return { ...rules, judge: 'rules', judges };

  const t0 = Date.now();
  let g;
  try { g = await recognizeLetterImage(png); } catch (e) { g = { error: `gemini-image error: ${e.message}` }; }
  const sure = g.confident === true && typeof g.heard === 'string';
  const reasons = [...rules.reasons];
  // jim/mim have no shape rules, so the recognizer is the only shape evidence for them.
  const noShapeOnly = rules.verdict === 'not_sure' && rules.reasons.length === 1 && rules.reasons[0] === 'no shape check for this letter';
  let verdict, hint, gv;
  if (!sure) { verdict = gv = 'not_sure'; hint = msg('judge.notsure.look'); reasons.push(g.error || 'gemini-image not confident'); }
  else if (g.heard === 'unclear') { verdict = gv = 'try_again'; hint = msg('judge.write.unreadable'); reasons.push('gemini-image: unreadable'); }
  else if (g.heard !== target) { verdict = gv = 'almost'; hint = msg('judge.write.looklike', { heard: cap(g.heard), target: cap(target) }); reasons.push(`gemini-image: looks like ${g.heard}`); }
  else {
    gv = 'pass';
    if (rules.verdict === 'pass' || noShapeOnly) { verdict = 'pass'; hint = msg('rules.pass'); reasons.length = 0; }
    else { verdict = rules.verdict; hint = rules.hint; } // recognised, but a dot/order/direction rule still objects
  }
  judges.push({ id: 'gemini-image', verdict: gv, reasons: g.error ? [g.error] : [], raw: { heard: g.heard, confident: g.confident }, tokens: g.tokens, ms: Date.now() - t0 });
  return { verdict, hint, reasons, judge: 'rules+gemini-image', judges, detail: rules.detail };
}

// Runs every configured judge on the same clip and keeps each result. Combined verdict is one-sided:
// Pass only if all judges pass; any Not sure wins over Almost. No judge configured = honest Not sure.
async function judgeVoice(wavBase64, target, harakat) {
  const list = [AZURE_ON && ['azure', judgeAzure], GEMINI_KEY && ['gemini', judgeGemini]].filter(Boolean);
  if (!list.length) return { verdict: 'not_sure', hint: NOT_SURE_HINT, reasons: ['no voice judge configured'], judge: 'none', judges: [] };
  const judges = await Promise.all(list.map(async ([id, fn]) => {
    const t0 = Date.now();
    try { return { id, ...(await fn(wavBase64, target, harakat)), ms: Date.now() - t0 }; }
    catch (e) { return { id, verdict: 'not_sure', hint: NOT_SURE_HINT, reasons: [`error: ${e.message}`], ms: Date.now() - t0 }; }
  }));
  const verdict = judges.every((j) => j.verdict === 'pass') ? 'pass' : judges.some((j) => j.verdict === 'not_sure') ? 'not_sure' : 'almost';
  const hint = verdict === 'not_sure' ? NOT_SURE_HINT : judges.find((j) => j.verdict === verdict).hint;
  return { verdict, hint, reasons: judges.flatMap((j) => j.reasons.map((r) => `${j.id}: ${r}`)), judge: judges.map((j) => j.id).join('+'), judges };
}

const readBody = (req) => new Promise((ok, fail) => {
  const chunks = [];
  let size = 0;
  req.on('data', (c) => { size += c.length; if (size > 15e6) { fail(new Error('too big')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => ok(Buffer.concat(chunks).toString()));
  req.on('error', fail);
});

const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://x');
    const p = url.pathname;

    if (req.method === 'GET' && p === '/api/attempts') {
      const track = url.searchParams.get('track');
      if (track !== 'adult' && track !== 'child') return json(res, 200, load());
      const who = url.searchParams.get('who'); // one profile's rows without the heavy fields; the adult list never contains a child's rows
      return json(res, 200, load().filter((a) => (track === 'adult' ? a.track === 'adult' : a.track !== 'adult') && (!who || a.who === who)).map(({ strokes, rejected, ...r }) => r));
    }
    if (req.method === 'GET' && p === '/api/config') return json(res, 200, { letters: LETTERS, voiceJudges: [AZURE_ON && 'azure', GEMINI_KEY && 'gemini'].filter(Boolean), writingJudges: ['rules', GEMINI_KEY && 'gemini-image'].filter(Boolean) });

    if (req.method === 'POST' && p === '/api/attempt') {
      const b = JSON.parse(await readBody(req));
      const wordDef = b.kind === 'word' ? WORDS.find((w) => w.id === b.word) : null; // Kata mode: same rules as trace, the "letter" is a word
      if (b.kind === 'word' ? !wordDef : (!LETTERS[b.letter] || !['voice', 'writing', 'trace'].includes(b.kind))) return json(res, 400, { error: 'bad letter or kind' });
      // Mode Dewasa: voice attempts only. A Tahsin pair (fathah judge), a harakat item (vowel-aware judge), or a placement item (single letter, pair or harakat).
      const adultPair = b.track === 'adult' && b.pair ? PAIRS.find((x) => x.id === b.pair && x.letters.includes(b.letter)) : null;
      const adultHarakat = b.track === 'adult' && HARAKAT.includes(b.harakat) ? b.harakat : null;
      const adultContext = b.track === 'adult' && b.context === 'placement' ? 'placement' : null;
      if (b.track === 'adult' && (b.kind !== 'voice' || !LETTERS[b.letter] || (b.pair && !adultPair) || (b.harakat && !adultHarakat) || !(adultPair || adultHarakat || adultContext))) return json(res, 400, { error: 'bad adult attempt' });
      const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const t0 = Date.now();
      let result;
      const row = { id, at: new Date().toISOString(), kind: b.kind, ...(b.track === 'adult' && { track: 'adult' }), ...(adultPair && { pair: adultPair.id }), ...(adultHarakat && { harakat: adultHarakat }), ...(adultContext && { context: adultContext }), letter: wordDef ? wordDef.letters.join('+') : b.letter, ...(wordDef && { word: { id: wordDef.id, ar: wordAr(LETTERS, wordDef) } }), device: String(b.device || '').slice(0, 200), who: String(b.who || '').slice(0, 40) };
      if (b.kind === 'voice') {
        fs.writeFileSync(path.join(DATA, 'audio', `${id}.wav`), Buffer.from(b.wav, 'base64'));
        row.quality = b.quality;
        result = await judgeVoice(b.wav, b.letter, row.harakat);
      } else if (b.kind === 'trace' || b.kind === 'word') {
        // Trace mode is a closed task on a template: no AI call. The client sends its own deterministic 0-10 score (teachers/parents only).
        fs.writeFileSync(path.join(DATA, 'img', `${id}.png`), Buffer.from(b.png.split(',')[1], 'base64'));
        row.strokes = b.strokes;
        const c = b.coach || {};
        const parts = Object.fromEntries(Object.entries(c.parts || {}).slice(0, 8).map(([k, n]) => [String(k).slice(0, 20), Math.max(0, Math.min(10, Math.round(Number(n) || 0)))]));
        row.coach = { score: Math.max(0, Math.min(10, Math.round(Number(c.score) || 0))), source: 'trace', retries: Math.max(0, Math.round(Number(c.retries) || 0)), parts, comment: cleanTraceComment(c.comment) };
        row.rejected = Array.isArray(b.rejected) ? b.rejected.slice(0, 30).map((r) => ({ seg: Number(r.seg) || 0, reason: String(r.reason || '').slice(0, 20), pts: (Array.isArray(r.pts) ? r.pts.slice(0, 400) : []) })) : [];
        result = { verdict: 'pass', hint: msg('judge.trace.done'), reasons: [], judge: 'trace', judges: [{ id: 'trace', verdict: 'pass', reasons: [], ms: 0 }] };
      } else {
        fs.writeFileSync(path.join(DATA, 'img', `${id}.png`), Buffer.from(b.png.split(',')[1], 'base64'));
        row.strokes = b.strokes;
        result = await judgeWritingCombined(b.strokes, b.png, b.letter);
      }
      Object.assign(row, { verdict: result.verdict, hint: result.hint, reasons: result.reasons, judge: result.judge, raw: result.raw, judges: result.judges, ms: Date.now() - t0, label: null });
      const all = load();
      all.push(row);
      save(all);
      json(res, 200, { id, verdict: row.verdict, hint: row.hint, reasons: row.reasons }); // child gets no score
      if (b.kind === 'trace' || b.kind === 'word') return;
      const media = b.kind === 'voice' ? { inlineData: { mimeType: 'audio/wav', data: b.wav } } : { inlineData: { mimeType: 'image/png', data: b.png.split(',')[1] } };
      coach(b.kind, b.letter, media, result, isLang(b.lang) ? b.lang : DEFAULT_LANG, row.harakat).catch((e) => ({ error: e.message })).then((c) => {
        if (!c) return;
        const now = load(), r = now.find((a) => a.id === id);
        if (r) { r.coach = c; save(now); } // row may have been deleted meanwhile
      });
      return;
    }

    if (req.method === 'POST' && p === '/api/delete') {
      const b = JSON.parse(await readBody(req));
      const all = load();
      const want = new Set(b.ids || [b.id]);
      const rows = all.filter((a) => want.has(a.id)); // ids must exist in the DB, so they are never raw paths
      if (!rows.length) return json(res, 404, { error: 'not found' });
      for (const row of rows) {
        fs.rmSync(path.join(DATA, 'audio', `${row.id}.wav`), { force: true });
        fs.rmSync(path.join(DATA, 'img', `${row.id}.png`), { force: true });
      }
      save(all.filter((a) => !want.has(a.id)));
      return json(res, 200, { ok: true, deleted: rows.length });
    }

    // Adult guest becomes a named profile: move the guest's adult rows to the new name so progress and streak continue. Adult rows only.
    if (req.method === 'POST' && p === '/api/rename-who') {
      const b = JSON.parse(await readBody(req)), from = String(b.from || '').slice(0, 40), to = String(b.to || '').trim().slice(0, 40);
      if (!from || !to || to === 'tamu') return json(res, 400, { error: 'bad name' });
      const all = load();
      let n = 0;
      for (const a of all) if (a.track === 'adult' && a.who === from) { a.who = to; n++; }
      save(all);
      const ev = loadEvents(); for (const e of ev) if (e.who === from) e.who = to; if (ev.length) fs.writeFileSync(EVENTS, JSON.stringify(ev));
      return json(res, 200, { ok: true, moved: n });
    }

    // Adult usage signals (spec section 7): one tiny row per screen opened. No audio, no free text; only a fixed screen name.
    if (req.method === 'POST' && p === '/api/event') {
      const b = JSON.parse(await readBody(req));
      const screen = String(b.screen || '');
      if (!/^[a-z][a-zA-Z]{1,24}$/.test(screen)) return json(res, 400, { error: 'bad screen' });
      const rows = loadEvents();
      rows.push({ at: new Date().toISOString(), who: String(b.who || 'tamu').slice(0, 40), sid: String(b.sid || '').slice(0, 24), screen });
      fs.writeFileSync(EVENTS, JSON.stringify(rows.slice(-5000)));
      return json(res, 200, { ok: true });
    }
    if (req.method === 'GET' && p === '/api/events') {
      const who = url.searchParams.get('who');
      return json(res, 200, loadEvents().filter((e) => !who || e.who === who));
    }
    if (req.method === 'POST' && p === '/api/delete-events') { // used when a profile's data is deleted
      const b = JSON.parse(await readBody(req)), who = String(b.who || '');
      if (!who) return json(res, 400, { error: 'bad name' });
      const rows = loadEvents(); fs.writeFileSync(EVENTS, JSON.stringify(rows.filter((e) => e.who !== who)));
      return json(res, 200, { ok: true });
    }

    // Judge consistency: run the configured judges again on the stored recording and keep both verdicts side by side. Spends API calls, so it is a button, not automatic.
    if (req.method === 'POST' && p === '/api/rejudge') {
      const b = JSON.parse(await readBody(req));
      const row0 = load().find((a) => a.id === b.id);
      const file = row0 && path.join(DATA, 'audio', `${row0.id}.wav`);
      if (!row0 || row0.kind !== 'voice' || !fs.existsSync(file)) return json(res, 404, { error: 'not found' });
      const r = await judgeVoice(fs.readFileSync(file).toString('base64'), row0.letter, row0.harakat);
      const all = load(), row = all.find((a) => a.id === b.id); // reload: the file may have changed during the judge call
      if (!row) return json(res, 404, { error: 'not found' });
      row.rejudge = { verdict: r.verdict, at: new Date().toISOString(), judges: (r.judges || []).map((j) => ({ id: j.id, verdict: j.verdict, ms: j.ms })) };
      save(all);
      return json(res, 200, { ok: true, verdict: r.verdict, same: r.verdict === row.verdict });
    }

    if (req.method === 'POST' && p === '/api/label') {
      const b = JSON.parse(await readBody(req));
      if (!['correct', 'almost', 'wrong', null].includes(b.label)) return json(res, 400, { error: 'bad label' });
      const all = load();
      const row = all.find((a) => a.id === b.id);
      if (!row) return json(res, 404, { error: 'not found' });
      row.label = b.label;
      row.labelNote = String(b.note || '').slice(0, 200);
      save(all);
      return json(res, 200, { ok: true });
    }

    // Static files: public/ plus recorded media under /data/audio and /data/img.
    let file;
    if (p.startsWith('/data/audio/') || p.startsWith('/data/img/')) file = path.join(DATA, p.split('/')[2], path.basename(p));
    else file = path.join(ROOT, 'public', p === '/' ? 'index.html' : path.normalize(p).replace(/^(\.\.[/\\])+/, ''));
    if (!(file.startsWith(ROOT) || file.startsWith(DATA)) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('not found'); }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  } catch (e) {
    json(res, 500, { error: String(e.message || e) });
  }
}).listen(PORT, () => console.log(`Nura Quran Lab: http://localhost:${PORT}  (voice judges: ${[AZURE_ON && 'azure', GEMINI_KEY && 'gemini'].filter(Boolean).join(' + ') || 'none -> always "not sure"'})`));
