// Run: node check.mjs  -> fails loudly if the rule judge breaks.
import assert from 'node:assert/strict';
import { judgeWriting, LETTERS } from './public/rules.js';

const line = (pts) => ({ pts: pts.map(([x, y], i) => [x, y, i]) });
const dot = (x, y) => line([[x, y], [x + 2, y + 2]]);
// Ba body: flat, drawn right to left, 200 wide x 60 tall.
const baBody = line([[300, 200], [250, 240], [200, 255], [150, 240], [100, 200]]);

const v = (strokes, t) => judgeWriting(strokes, t).verdict;
import { tm } from './public/i18n.js';
import { WORDS, wordAr } from './public/words.js';
import { EXAMPLES } from './public/examples.js';
import { PAIRS } from './public/pairs.js';
import { HARAKAT, sayWith, arabicWithMark, harakatItems } from './public/harakat.js';
import { SURAHS, TOTAL_AYAT, ayatKey, hiddenText, surahStatus, hafalCount } from './public/surah.js';
import { sessionsOf, weeklyReport, stagesPassed, reportText, whatsappUrl } from './public/report.js';
import { longestStreak, missionDays, usageSignals } from './public/adult-logic.js';
import { PLACEMENT_ITEMS, AREAS, areaStatus, buildMap, recommend } from './public/placement.js';
import { streak, daysThisWeek, pairStatus, todayMission, recommendedPair, voiceStats, itemState, harakatProgress, MISSION_TARGET } from './public/adult-logic.js';
const hint = (strokes, t) => tm(judgeWriting(strokes, t).hint, 'id');

assert.equal(v([baBody, dot(200, 330)], 'ba'), 'pass');
assert.equal(v([baBody, dot(200, 330), dot(230, 330)], 'ba'), 'almost'); // looks like ya
assert.match(hint([baBody, dot(200, 330), dot(230, 330)], 'ba'), /Ya/);
assert.match(hint([baBody, dot(200, 130)], 'ba'), /Nun/); // dot above
assert.equal(v([baBody], 'ba'), 'almost'); // missing dot -> reminder, not "wrong"
assert.equal(v([dot(200, 330), baBody], 'ba'), 'almost'); // dot first
assert.equal(v([line([[100, 200], [150, 240], [200, 255], [250, 240], [300, 200]]), dot(200, 330)], 'ba'), 'almost'); // left to right
assert.equal(v([], 'ba'), 'try_again');
assert.equal(v([line([[0, 0], [5, 5]])], 'ba'), 'try_again');
assert.equal(v([baBody, line([[100, 100], [300, 120], [250, 300]])], 'ba'), 'try_again'); // messy second stroke
assert.equal(v([line([[100, 100], [100, 250]])], 'alif'), 'pass');
assert.equal(v([line([[100, 100], [100, 250]]), dot(100, 300)], 'alif'), 'almost');
// Scribbles must never pass, with or without dots (the bug seen in the browser).
const scribble = line([[560, 760], [610, 700], [715, 610], [630, 770], [700, 640], [790, 660], [610, 720], [640, 880], [820, 750], [790, 820]]);
assert.equal(v([scribble], 'ba'), 'try_again');
assert.equal(v([scribble, dot(700, 900)], 'ba'), 'try_again');
assert.equal(v([line([[100, 100], [160, 300], [100, 200], [180, 120], [90, 260]])], 'alif'), 'try_again');
// Real browser cases (screenshots 14 Dec): a U-shaped ba is a valid ba; a zigzag is not.
const uRtl = line([[765, 650], [772, 740], [760, 780], [700, 800], [620, 795], [560, 765], [590, 670]]);
assert.equal(v([uRtl, dot(640, 825)], 'ba'), 'pass');
const uLtr = line([[590, 670], [560, 765], [620, 795], [700, 800], [760, 780], [772, 740], [765, 650]]);
assert.match(hint([uLtr, dot(640, 825)], 'ba'), /kanan/); // right shape, wrong direction -> hint, not rejected
const zigzag = line([[600, 660], [630, 770], [690, 735], [710, 800], [770, 695], [790, 750], [805, 810]]);
assert.equal(v([zigzag, dot(700, 900)], 'ba'), 'try_again');
// jim with a ba-shaped body (right to left curve) must not pass.
assert.equal(v([line([[300, 200], [250, 240], [200, 255], [150, 240], [100, 200]]), dot(200, 330)], 'jim'), 'almost');
assert.match(hint([line([[300, 200], [250, 240], [200, 255], [150, 240], [100, 200]]), dot(200, 330)], 'jim'), /kiri atas/);
// mim, reference image 14 Dec: start at 1, up, clockwise loop back through 1, then straight down. Coordinates = reference x10.
const mim = (p) => line(p.map(([x, y]) => [x * 10, y * 10]));
const mimGood = [[50, 36], [50, 22], [53, 16], [61, 15], [68, 17], [71, 25], [71, 32], [64, 35], [57, 36], [50, 36], [42, 37], [39, 43], [39, 52], [40, 65], [41, 79]];
assert.equal(v([mim(mimGood)], 'mim'), 'pass');
assert.equal(v([mim(mimGood.slice(0, 10))], 'mim'), 'almost'); // loop but no tail
assert.match(hint([mim(mimGood.slice(0, 10))], 'mim'), /ke bawah/);
const mimCcw = [[50, 36], [50, 22], [47, 16], [39, 15], [32, 17], [29, 25], [29, 32], [36, 35], [43, 36], [50, 36], [58, 37], [61, 43], [61, 52], [60, 65], [59, 79]];
assert.match(hint([mim(mimCcw)], 'mim'), /searah jarum jam/); // counter-clockwise loop
assert.match(hint([mim([[50, 36], [55, 20], [65, 16], [72, 30], [70, 50], [60, 65], [50, 79]])], 'mim'), /lingkaran/); // open arc, no loop
assert.equal(v([mim(mimGood), dot(450, 700)], 'mim'), 'almost'); // mim has no dot
console.log('rules ok');

// Screenshot 14:06: left-to-right U with the dot inside the bowl -> concrete dot message, not "not sure".
const uInside = line([[607, 597], [580, 690], [650, 725], [740, 735], [825, 715], [822, 593]]);
const r = judgeWriting([uInside, dot(692, 673)], 'ba');
assert.equal(r.verdict, 'almost');
assert.match(tm(r.hint, 'id'), /di dalam huruf.*bawah/);
console.log('dot-inside ok');

// Screenshots 14 Dec (jim): bar left->right, diagonal, bowl, dot inside the bowl = matches the user's reference -> pass.
const jimBody = line([[295, 612], [610, 612], [440, 745], [320, 960], [330, 1040], [450, 1070], [570, 1050], [630, 990], [608, 878]]);
const jr = judgeWriting([jimBody, dot(503, 918)], 'jim');
assert.equal(jr.verdict, 'pass');
// Same bowl but the bar is missing (starts at the right end): concrete hint.
const jimNoBar = line([[610, 612], [440, 745], [320, 960], [330, 1040], [450, 1070], [570, 1050], [630, 990], [608, 878]]);
assert.match(tm(judgeWriting([jimNoBar, dot(503, 918)], 'jim').hint, 'id'), /kiri atas/);
assert.equal(judgeWriting([jimBody, dot(503, 640)], 'jim').verdict, 'almost'); // dot up in the top arm
assert.equal(judgeWriting([jimBody], 'jim').verdict, 'almost'); // dot missing
console.log('jim ok');

// Reference app (doc/arah_huruf): jim and mim are numbered in segments, so lifting the pen at the corner must still pass.
const jimBar = line([[295, 612], [450, 612], [610, 612]]);
const jimRest = line([[610, 612], [440, 745], [320, 960], [330, 1040], [450, 1070], [570, 1050], [630, 990], [608, 878]]);
assert.equal(v([jimBar, jimRest, dot(503, 918)], 'jim'), 'pass');
const mimLoop = line([[500, 360], [500, 220], [530, 160], [610, 150], [680, 170], [710, 250], [710, 320], [640, 350], [570, 360], [500, 360]]);
const mimTail = line([[500, 360], [420, 370], [390, 430], [390, 520], [400, 650], [410, 790]]);
assert.equal(v([mimLoop, mimTail], 'mim'), 'pass');
// Two big strokes that do NOT connect are still "more than one large stroke".
assert.equal(v([jimBar, line([[900, 900], [700, 1000], [800, 1100]]), dot(503, 918)], 'jim'), 'try_again');
console.log('merge ok');

// ---- 28 letters: shape-less letters rely on dot rules; a clean write is "not_sure, no shape check" (the image recogniser then decides) ----
const only = (strokes, t) => { const r = judgeWriting(strokes, t); return `${r.verdict}|${r.reasons.join(',')}`; };
const NOSHAPE = 'not_sure|no shape check for this letter';
const uBody = line([[765, 650], [772, 740], [760, 780], [700, 800], [620, 795], [560, 765], [590, 670]]); // right-to-left U (nun / ya body)
assert.equal(only([uBody, dot(675, 560)], 'nun'), NOSHAPE);                                   // nun: 1 dot above
assert.equal(v([uBody, dot(675, 880)], 'nun'), 'almost');                                      // nun with the dot below
assert.equal(only([uBody, dot(640, 880), dot(710, 880)], 'ya'), NOSHAPE);                      // ya: 2 dots below
assert.equal(v([uBody, dot(640, 560), dot(710, 560)], 'ya'), 'almost');                        // ya with dots above
assert.equal(v([uBody, dot(675, 560), dot(700, 560)], 'nun'), 'almost');                       // nun with 2 dots
assert.equal(v([uBody], 'syin'), 'almost');                                                    // syin without dots
assert.equal(only([uBody, dot(640, 560), dot(710, 560), dot(675, 520)], 'syin'), NOSHAPE);     // syin: 3 dots above
assert.equal(v([uBody, dot(675, 560)], 'ra'), 'almost');                                       // ra has no dot
assert.equal(only([uBody], 'lam'), NOSHAPE);
// sin written as three separate big strokes (two teeth + bowl), right to left: allowed, not "more than one large stroke"
const tooth = (x) => line([[x, 700], [x - 10, 650], [x - 30, 650], [x - 40, 700]]);
const bowl = line([[500, 700], [480, 780], [400, 800], [330, 770], [320, 700]]);
assert.equal(only([tooth(800), tooth(700), bowl], 'sin'), NOSHAPE);
// kaf: small inner mark is not a dot
assert.equal(only([line([[780, 600], [780, 790], [700, 800], [600, 790], [580, 740]]), dot(700, 700)], 'kaf'), NOSHAPE);
// zha: tall stem + loop written separately, dot level with the stem top (above the body centre) must be accepted
assert.equal(only([line([[700, 400], [700, 700]]), line([[700, 700], [800, 690], [900, 720], [800, 760], [650, 760]]), dot(760, 420)], 'zha'), NOSHAPE);
// Existing six letters keep their stricter shape checks
assert.equal(v([baBody, dot(200, 300)], 'ba'), 'pass');
console.log('28 letters ok');

// ---- Telusuri (trace) mode: pure matching logic ----
const { judgeTraceStroke, judgeDotTap, traceScore, traceComment, traceCommentText, samplePolyline: sampleTrace } = await import('./public/trace.js');
const SZ = 360;
const tpts = (arr) => arr.map(([x, y]) => ({ x: (x / 100) * SZ, y: (y / 100) * SZ }));
const targetBa = sampleTrace(tpts([[82, 42], [83, 55], [76, 63], [60, 65], [42, 65], [26, 62], [18, 53], [18, 41]]), 6);
const jitter = (pts, d) => pts.map((p, i) => ({ x: p.x + Math.sin(i) * d, y: p.y + Math.cos(i * 1.7) * d }));
const shift = (pts, dx, dy) => pts.map((p) => ({ x: p.x + dx, y: p.y + dy }));
const good = judgeTraceStroke(shift(targetBa, 2, 2), targetBa, SZ, 0);
assert.equal(good.ok, true); assert.ok(good.accuracy > 0.9, `accuracy ${good.accuracy}`);
// The score must depend on the drawn LINE: drift, tremble and scribbling all lower it (a pass/fail-only score is always ~10).
const drift = judgeTraceStroke(shift(targetBa, 14, 14), targetBa, SZ, 0), shaky = judgeTraceStroke(jitter(targetBa, 6), targetBa, SZ, 0);
assert.ok(drift.ok && shaky.ok, 'drift and shaky strokes still pass the gate');
assert.ok(drift.accuracy < good.accuracy - 0.15, `drift ${drift.accuracy} vs good ${good.accuracy}`);
assert.ok(shaky.accuracy < good.accuracy - 0.15, `shaky ${shaky.accuracy} vs good ${good.accuracy}`);
const backAndForth = [...targetBa, ...[...targetBa].reverse(), ...targetBa]; // back and forth along the path
assert.ok(judgeTraceStroke(backAndForth, targetBa, SZ, 0).accuracy < good.accuracy - 0.1, 'scribbling lowers the score');
console.log('line quality: good', good.accuracy.toFixed(2), 'drift', drift.accuracy.toFixed(2), 'shaky', shaky.accuracy.toFixed(2));
assert.equal(judgeTraceStroke([...targetBa].reverse(), targetBa, SZ, 0).reason, 'reversed');            // drawn from the wrong end
assert.equal(judgeTraceStroke(targetBa.slice(0, 5), targetBa, SZ, 0).reason, 'short');                  // lifted too early
assert.equal(judgeTraceStroke(targetBa.slice(15), targetBa, SZ, 0).reason, 'start');                     // started in the middle
assert.equal(judgeTraceStroke(targetBa.slice(0, Math.floor(targetBa.length * 0.8)), targetBa, SZ, 0).ok, false); // stopped 20% early
assert.equal(judgeTraceStroke(jitter(targetBa, 90), targetBa, SZ, 0).ok, false);                         // far off the path
assert.match(tm(judgeTraceStroke([...targetBa].reverse(), targetBa, SZ, 1).hint, 'id'), /angka 3/);                // segment 2 starts at badge 3
// dots: only the next dot counts
assert.equal(judgeDotTap({ x: 100, y: 100 }, { x: 110, y: 105 }, SZ), true);
assert.equal(judgeDotTap({ x: 100, y: 100 }, { x: 250, y: 105 }, SZ), false);
// score: deterministic, retries cost points but never below 0
const { dotAccuracy } = await import('./public/trace.js');
assert.equal(dotAccuracy({ x: 100, y: 100 }, { x: 100, y: 100 }, SZ), 1);
assert.ok(dotAccuracy({ x: 100 + SZ * 0.1, y: 100 }, { x: 100, y: 100 }, SZ) < 0.6, 'a tap at the edge of the radius scores about 0.5');
assert.ok(traceScore([0.5], 0, [1, 1, 1]) <= 7, 'perfect dots must not hide a shaky line'); assert.equal(traceScore([1, 1], 0, [1, 1]), 10);
assert.equal(traceScore([1, 1], 0), 10); assert.equal(traceScore([0.9], 2), 7); assert.equal(traceScore([0.3], 9), 0);
assert.match(traceCommentText(traceComment(7, 2, ['reversed', 'start']), 'id'), /Mengulang 2 kali.*terbalik/);
assert.match(traceCommentText(traceComment(7, 2, ['reversed', 'start']), 'en'), /Retried 2 times.*wrong direction/);
assert.match(traceCommentText(traceComment(10, 0, []), 'en'), /No retries needed/);
console.log('trace ok');

// ---- i18n: both languages must have the same keys and the same {placeholders} ----
const { DICT } = await import('./public/locales.js');
const { t, msg } = await import('./public/i18n.js');
const baseKeys = (k) => k.replace(/_one$/, '');
const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
for (const k of Object.keys(DICT.id)) { assert.ok(DICT.en[k] !== undefined, `en is missing "${k}"`); assert.equal(ph(DICT.en[k]), ph(DICT.id[k]), `placeholders differ in "${k}"`); }
for (const k of Object.keys(DICT.en)) assert.ok(DICT.id[baseKeys(k)] !== undefined, `id is missing "${baseKeys(k)}"`);
assert.equal(t('trace.stroke', { n: 1, total: 3 }, 'en'), 'Stroke 1/3');
assert.equal(t('letter.strokes', { n: 1 }, 'en'), '1 stroke'); assert.equal(t('letter.strokes', { n: 2 }, 'en'), '2 strokes');
assert.equal(t('trace.hints', { state: '@trace.hints.on' }, 'en'), 'Guide dots: on');                 // "@key" vars are translated too
assert.equal(t('does.not.exist'), 'does.not.exist');                                                  // missing key stays visible
assert.match(tm(judgeWriting([baBody], 'ba').hint, 'en'), /dot|Dot/);                                   // rules messages translate
assert.match(tm('old plain string', 'en'), /old plain string/);                                        // rows saved before i18n
for (const l of Object.keys(LETTERS)) assert.ok(DICT.id[`tip.${l}`] && DICT.en[`tip.${l}`], `tip for ${l}`);
console.log('i18n ok');

// Kata (word) mode: only letters that never join the next letter, so the stand-alone stroke data is valid inside a word.
const NON_JOINING = ['alif', 'dal', 'dzal', 'ra', 'zay', 'waw'];
assert.equal(new Set(WORDS.map((w) => w.id)).size, WORDS.length, 'word ids must be unique');
for (const w of WORDS) {
  assert.ok(w.letters.length >= 2 && w.letters.length <= 4, `${w.id}: 2-4 letters`);
  for (const k of w.letters) { assert.ok(EXAMPLES[k] && LETTERS[k], `${w.id}: unknown letter ${k}`); assert.ok(NON_JOINING.includes(k), `${w.id}: ${k} joins the next letter, it needs positional stroke data`); }
  assert.ok(DICT.id[`word.m.${w.id}`] && DICT.en[`word.m.${w.id}`], `${w.id}: meaning missing in id or en`);
}
assert.equal(wordAr(LETTERS, WORDS.find((w) => w.id === 'dar')), 'دار');
console.log('words ok:', WORDS.map((w) => wordAr(LETTERS, w)).join(' '));

// Mode Dewasa phase 1: pair data, streak, mission, pair status, voice metrics.
assert.equal(PAIRS.length, 8, '8 hard-pair groups');
for (const p of PAIRS) {
  assert.ok(p.letters.length >= 2 && p.letters.every((k) => LETTERS[k]), `${p.id}: letters must exist`);
  assert.ok(DICT.id[`pair.${p.id}.how`] && DICT.en[`pair.${p.id}.how`], `${p.id}: explanation missing`);
  for (const k of p.letters) assert.ok(DICT.id[`fix.${k}`] && DICT.en[`fix.${k}`], `${k}: correction missing`);
}
const NOW = new Date(2026, 11, 17, 15, 0), at = (daysAgo, h = 10) => new Date(2026, 11, 17 - daysAgo, h).toISOString();
const row = (daysAgo, pair, verdict, extra = {}) => ({ at: at(daysAgo), pair, letter: PAIRS.find((p) => p.id === pair).letters[0], verdict, ...extra });
assert.equal(streak([], NOW), 0);
assert.equal(streak([row(0, 'qaf-kaf', 'pass'), row(1, 'qaf-kaf', 'pass'), row(2, 'qaf-kaf', 'pass')], NOW), 3);
assert.equal(streak([row(1, 'qaf-kaf', 'pass'), row(2, 'qaf-kaf', 'pass')], NOW), 2, 'no practice yet today does not break the streak');
assert.equal(streak([row(2, 'qaf-kaf', 'pass'), row(3, 'qaf-kaf', 'pass')], NOW), 0, 'a missed day breaks it');
assert.equal(streak([row(0, 'qaf-kaf', 'pass'), row(0, 'qaf-kaf', 'almost'), row(2, 'qaf-kaf', 'pass')], NOW), 1, 'two attempts on a day count once; gap breaks');
assert.equal(daysThisWeek([row(0, 'qaf-kaf', 'pass'), row(1, 'qaf-kaf', 'pass'), row(5, 'qaf-kaf', 'pass')], NOW), 2, 'Thursday: Wed + Thu count, last Saturday does not'); // 17 Dec 2026 is a Thursday
assert.equal(pairStatus([], PAIRS[0]), 'new');
const ps = (...v) => v.map((x, i) => row(0, PAIRS[0].id, x, { at: new Date(2026, 11, 17, 8, i).toISOString() }));
assert.equal(pairStatus(ps('pass', 'pass', 'pass'), PAIRS[0]), 'steady');
assert.equal(pairStatus(ps('pass', 'pass'), PAIRS[0]), 'trying', 'two Pas are not yet steady');
assert.equal(pairStatus(ps('almost', 'pass', 'pass'), PAIRS[0]), 'almost');
assert.equal(pairStatus(ps('almost', 'pass', 'pass', 'pass'), PAIRS[0]), 'steady', 'only the last three count');
assert.equal(pairStatus(ps('not_sure', 'not_sure', 'pass'), PAIRS[0]), 'trying');
assert.equal(recommendedPair([], PAIRS).id, PAIRS[0].id);
assert.equal(recommendedPair(ps('pass', 'pass', 'pass'), PAIRS).id, PAIRS[1].id, 'a steady pair is skipped for a new one');
let m = todayMission([], PAIRS, NOW);
assert.deepEqual([m.pair.id, m.done, m.target, m.complete], [PAIRS[0].id, 0, MISSION_TARGET, false]);
const todays = [1, 2, 3].map((i) => row(0, 'dad-dal', 'almost', { at: new Date(2026, 11, 17, 9, i).toISOString() }));
m = todayMission(todays, PAIRS, NOW);
assert.deepEqual([m.pair.id, m.done, m.complete], ['dad-dal', 3, true], 'mission follows the first pair practised today and does not swap when done');
const vs = voiceStats([
  { verdict: 'pass', label: 'wrong', ms: 10 }, { verdict: 'pass', label: 'correct', ms: 30 }, { verdict: 'almost', label: 'correct', ms: 20 },
  { verdict: 'not_sure', label: 'correct', ms: 40 }, { verdict: 'almost', label: null, rejudge: { verdict: 'pass' } }, { verdict: 'pass', label: 'almost', rejudge: { verdict: 'pass' } },
]);
assert.deepEqual([vs.n, vs.labelled, vs.passes, vs.falseAccept, vs.correct, vs.falseReject, vs.notSure, vs.rejudged, vs.inconsistent], [6, 5, 3, 1, 3, 1, 1, 2, 1]);
assert.equal(vs.agree, 2, 'pass+correct and not_sure count as agreement; wrong-pass and almost-vs-correct do not');
console.log('adult logic ok');

// Mode Dewasa phase 2: harakat items, placement test, mission ignoring placement rows.
const letterKeys = Object.keys(LETTERS);
assert.equal(harakatItems(letterKeys).length, 84, '28 letters x 3 harakat = 84 items');
for (const l of letterKeys) assert.match(LETTERS[l].say, /[ao]$/, `${l}: say must end in a/o so sayWith works`);
assert.deepEqual([sayWith('ba', 'kasrah'), sayWith('sho', 'dammah'), sayWith('a', 'kasrah'), sayWith("'a", 'dammah')], ['bi', 'shu', 'i', "'u"]);
assert.equal(arabicWithMark('ba', 'ب', 'kasrah'), 'بِ'); assert.equal(arabicWithMark('alif', 'ا', 'kasrah'), 'إِ');
for (const h of HARAKAT) assert.ok(DICT.id[`harakat.how.${h}`] && DICT.en[`harakat.fix.${h}`], `${h}: texts missing`);
const hrow = (letter, harakat, verdict, min) => ({ at: new Date(2026, 11, 17, 8, min).toISOString(), letter, harakat, verdict });
assert.equal(itemState([], 'ba', 'kasrah'), 'new');
assert.equal(itemState([hrow('ba', 'kasrah', 'almost', 1), hrow('ba', 'kasrah', 'pass', 2)], 'ba', 'kasrah'), 'pass', 'latest attempt decides');
assert.equal(itemState([hrow('ba', 'kasrah', 'pass', 1), hrow('ba', 'kasrah', 'not_sure', 2)], 'ba', 'kasrah'), 'trying');
assert.equal(itemState([hrow('ba', 'fathah', 'pass', 1)], 'ba', 'kasrah'), 'new', 'harakat are tracked separately');
const hp = harakatProgress([hrow('ba', 'kasrah', 'pass', 1), hrow('ta', 'kasrah', 'almost', 2), hrow('ba', 'fathah', 'pass', 3)], letterKeys);
assert.deepEqual([hp.kasrah.pass, hp.kasrah.tried, hp.fathah.pass, hp.dammah.tried, hp.fathah.total], [1, 2, 1, 0, 28]);
// placement
assert.equal(PLACEMENT_ITEMS.length, 10);
for (const i of PLACEMENT_ITEMS) if (i.letter) assert.ok(LETTERS[i.letter], `${i.id}: unknown letter`);
for (const i of PLACEMENT_ITEMS.filter((x) => x.pair)) assert.ok(PAIRS.find((p) => p.id === i.pair)?.letters.includes(i.letter), `${i.id}: letter must belong to its pair`);
const allPass = Object.fromEntries(PLACEMENT_ITEMS.map((i) => [i.id, 'pass']));
assert.deepEqual(['pass', 'pass'].map((_, n) => areaStatus(n ? ['pass', 'pass'] : ['pass', 'almost'])), ['weak', 'strong']);
assert.equal(areaStatus(['pass', 'not_sure']), 'partial'); assert.equal(areaStatus(['not_sure', 'skipped']), 'unknown');
assert.deepEqual(recommend(allPass), { kind: 'murajaah', reason: 'strong' });
assert.deepEqual(recommend({ ...allPass, p5: 'almost' }), { kind: 'tahsin', pair: 'ha-hakecil', reason: 'weak' }, 'a weak hard pair comes first');
assert.deepEqual(recommend({ ...allPass, p5: 'almost', p7: 'almost' }).kind, 'tahsin', 'pair beats harakat');
assert.deepEqual(recommend({ ...allPass, p8: 'almost' }), { kind: 'harakat', letter: 'sin', harakat: 'dammah', reason: 'weak' });
assert.deepEqual(recommend({ ...allPass, p2: 'almost' }), { kind: 'harakat', letter: 'jim', harakat: 'fathah', reason: 'weak' }, 'a weak plain letter is reviewed with fathah');
assert.deepEqual(recommend({}), { kind: 'tahsin', pair: PAIRS[0].id, reason: 'nodata' }, 'no AI judge = nothing measured = honest default start');
assert.equal(recommend({ ...Object.fromEntries(PLACEMENT_ITEMS.map((i) => [i.id, 'not_sure'])), p1: 'pass' }).reason, 'partial');
assert.equal(buildMap({}).letters, 'unknown'); assert.equal(buildMap(allPass).pairs, 'strong'); assert.ok(AREAS.every((a) => ['letters', 'pairs', 'harakat'].includes(a)));
// the mission must not be hijacked by placement or harakat rows, and may follow the placement start point
const plRow = { at: new Date(2026, 11, 17, 7).toISOString(), pair: 'dad-dal', letter: 'dad', verdict: 'pass', context: 'placement' };
assert.equal(todayMission([plRow, hrow('ba', 'kasrah', 'pass', 2)], PAIRS, NOW).pair.id, PAIRS[0].id, 'placement/harakat rows do not choose the mission pair');
assert.equal(todayMission([], PAIRS, NOW, 'qaf-kaf').pair.id, 'qaf-kaf', 'mission follows the placement start point');
const steadyYesterday = [1, 2, 3].map((i) => row(1, PAIRS[0].id, 'pass', { at: new Date(2026, 11, 16, 8, i).toISOString() }));
assert.equal(todayMission(steadyYesterday, PAIRS, NOW, PAIRS[0].id).pair.id, PAIRS[1].id, 'a steady preferred pair is not forced');
console.log('adult phase 2 logic ok');

// Mode Dewasa phase 3-4: murajaah data and status, usage signals, weekly report, stages.
assert.equal(SURAHS.length, 6); assert.equal(TOTAL_AYAT, 28);
for (const su of SURAHS) for (const a of su.ayat) assert.ok(a.ar && a.tr && a.id && a.en, `${su.name}: ayat needs Arabic, transliteration, id and en`);
assert.equal(hiddenText('قُلْ هُوَ اللَّهُ أَحَدٌ', 0), 'قُلْ هُوَ اللَّهُ أَحَدٌ'); assert.equal(hiddenText('قُلْ هُوَ اللَّهُ', 2), '');
assert.match(hiddenText('قُلْ هُوَ اللَّهُ', 1), /^قُلْ ﹍ ﹍$/); assert.equal(hiddenText('وَالْعَصْرِ', 1), 'وَالْعَصْرِ');
const ik = SURAHS.find((x) => x.id === 112), lg = (n, self, level, h = 8) => ({ at: new Date(2026, 11, 17, h, n).toISOString(), key: ayatKey(112, n), self, level });
assert.equal(surahStatus([], ik), 'new'); assert.equal(surahStatus([lg(1, 'halting', 0)], ik), 'learning');
const full = [1, 2, 3, 4].map((n) => lg(n, 'fluent', 2));
assert.equal(surahStatus(full, ik), 'hafal'); assert.equal(surahStatus([...full, lg(2, 'halting', 2, 9)], ik), 'learning', 'latest entry decides');
assert.equal(surahStatus([1, 2, 3, 4].map((n) => lg(n, 'fluent', 1)), ik), 'learning', 'fluent with some text visible is not hafal');
assert.equal(hafalCount(full), 1);
const day = (d, h = 8, extra = {}) => ({ at: new Date(2026, 11, d, h).toISOString(), ...extra });
assert.equal(longestStreak([day(1), day(2), day(3), day(5), day(6)]), 3); assert.equal(longestStreak([]), 0);
assert.equal(missionDays([...[1, 2, 3].map((h) => day(10, h, { pair: 'qaf-kaf' })), ...[1, 2].map((h) => day(11, h, { pair: 'qaf-kaf' })), ...[1, 2, 3].map((h) => day(12, h, { pair: 'qaf-kaf', context: 'placement' }))]), 1, 'placement and short days do not count');
const ev = [{ at: day(10, 8).at, sid: 'a', screen: 'home' }, { at: day(10, 9).at, sid: 'a', screen: 'tahsin' }, { at: day(10, 20).at, sid: 'b', screen: 'home' }, { at: day(11, 8).at, sid: 'c', screen: 'report' }];
const us = usageSignals(ev, []);
assert.deepEqual([us.sessions, us.activeDays, us.perDay, us.stops.tahsin, us.stops.home, us.stops.report], [3, 2, 1.5, 1, 1, 1], 'stop point = last screen of a session');
assert.equal(usageSignals([], []).perDay, 0);
assert.equal(sessionsOf([day(10, 8), { at: new Date(2026, 11, 10, 8, 10).toISOString() }, day(10, 12)]).length, 2, 'a 30 minute gap starts a new session');
const NOW17 = new Date(2026, 11, 17, 12), cfgKeys = Object.keys(LETTERS);
const pr = (letter, harakat, n, verdict = 'pass') => ({ at: new Date(2026, 11, 16, 8, n).toISOString(), letter, harakat, verdict });
const rep = weeklyReport({ rows: [pr('ba', 'kasrah', 1), pr('ta', 'kasrah', 2, 'almost'), { ...pr('qaf', undefined, 3), pair: 'qaf-kaf' }], log: [lg(1, 'fluent', 2, 9)], pairs: PAIRS, letterKeys: cfgKeys, now: NOW17 });
assert.deepEqual([rep.steady, rep.almost, rep.sessions, rep.attempts, rep.ayat], [1, 1, 2, 3, 1], 'attempts on the 16th and a verse on the 17th are two sessions in the same week (Mon 14th onwards)');
assert.equal(weeklyReport({ rows: [], log: [], pairs: PAIRS, letterKeys: cfgKeys, now: NOW17 }).sessions, 0);
const none = stagesPassed({ rows: [], log: [], pairs: PAIRS, letterKeys: cfgKeys });
assert.deepEqual(none, { tahsin: false, harakat: false, murajaah: false });
const allHarakat = HARAKAT.flatMap((h) => cfgKeys.map((k, i) => pr(k, h, i % 50)));
const allSurah = SURAHS.flatMap((su) => su.ayat.map((_, i) => ({ at: new Date(2026, 11, 17, 8, i).toISOString(), key: ayatKey(su.id, i + 1), self: 'fluent', level: 2 })));
const sp = stagesPassed({ rows: allHarakat, log: allSurah, pairs: PAIRS, letterKeys: cfgKeys });
assert.deepEqual([sp.harakat, sp.murajaah, sp.tahsin], [true, true, false]);
const tt = (k, v = {}) => `${k}${JSON.stringify(v)}`;
assert.ok(reportText(rep, 'Budi', tt).includes('report.share.head') && reportText(rep, '', (k) => (k === 'profile.guest' ? 'Tamu' : k)).includes('report.share.head'));
assert.ok(whatsappUrl('a b\nc').startsWith('https://wa.me/?text=a%20b%0Ac'));
console.log('adult phase 3-4 logic ok');
