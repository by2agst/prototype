// Pure logic for Mode Dewasa (no DOM, so check.mjs can test it): streak, weekly days, today's mission, pair status, voice metrics.
// All thresholds are guesses until teacher labels exist.
import { HARAKAT } from './harakat.js';
import { MISSION_TARGET, STEADY_RUN } from './tolerances.js'; // all guessed thresholds live in tolerances.js
export { MISSION_TARGET, STEADY_RUN };
const pad = (n) => String(n).padStart(2, '0');
export const dayKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; // local calendar day
const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const byAt = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
const days = (rows) => new Set(rows.map((r) => dayKey(new Date(r.at))));

/** Consecutive practice days. A day without practice yet today does not break the streak until the day is over. */
export function streak(rows, now = new Date()) {
  const set = days(rows);
  let d = set.has(dayKey(now)) ? now : addDays(now, -1), n = 0;
  while (set.has(dayKey(d))) { n++; d = addDays(d, -1); }
  return n;
}

/** Distinct practice days in the current week (Monday first). */
export function daysThisWeek(rows, now = new Date()) {
  const set = days(rows), back = (now.getDay() + 6) % 7;
  let n = 0;
  for (let i = 0; i <= back; i++) if (set.has(dayKey(addDays(now, -i)))) n++;
  return n;
}

/** new | steady (last STEADY_RUN all Pas) | almost (a Hampir among the last STEADY_RUN) | trying. Not-sure attempts are not evidence either way. */
export function pairStatus(rows, pair) {
  const mine = rows.filter((r) => r.pair === pair.id).sort(byAt);
  if (!mine.length) return 'new';
  const last = mine.slice(-STEADY_RUN);
  if (last.length >= STEADY_RUN && last.every((r) => r.verdict === 'pass')) return 'steady';
  return last.some((r) => r.verdict === 'almost') ? 'almost' : 'trying';
}

export function recommendedPair(rows, pairs, preferredId) {
  const pref = pairs.find((p) => p.id === preferredId); // the placement test's start point, unless that pair is already steady
  if (pref && pairStatus(rows, pref) !== 'steady') return pref;
  for (const s of ['new', 'almost', 'trying']) { const p = pairs.find((x) => pairStatus(rows, x) === s); if (p) return p; }
  return pairs[0]; // everything steady: review from the start
}

/** Today's mission keeps the pair of the first attempt made today, so finishing it does not silently swap the mission. */
export function todayMission(allRows, pairs, now = new Date(), preferredId) {
  const rows = allRows.filter((r) => r.pair && r.context !== 'placement'); // the mission is about Tahsin pairs; a placement item must not pick it
  const today = rows.filter((r) => dayKey(new Date(r.at)) === dayKey(now)).sort(byAt);
  const pair = (today.length && pairs.find((p) => p.id === today[0].pair)) || recommendedPair(rows, pairs, preferredId);
  const done = today.filter((r) => r.pair === pair.id).length;
  return { pair, done, target: MISSION_TARGET, complete: done >= MISSION_TARGET };
}

export const lastPractice = (rows) => rows.slice().sort(byAt).at(-1) || null;

const median = (xs) => { const s = xs.slice().sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
/** Raw numbers for one list of voice attempts (rows may carry label and rejudge). FA is among labelled Pas; FR among labelled Benar; not-sure is an abstention, neither. */
export function voiceStats(list) {
  const lab = list.filter((a) => a.label);
  const passes = lab.filter((a) => a.verdict === 'pass'), correct = lab.filter((a) => a.label === 'correct');
  const rejudged = list.filter((a) => a.rejudge);
  return {
    n: list.length, labelled: lab.length,
    falseAccept: passes.filter((a) => a.label === 'wrong').length, passes: passes.length,
    falseReject: correct.filter((a) => a.verdict === 'almost' || a.verdict === 'try_again').length, correct: correct.length,
    notSure: list.filter((a) => a.verdict === 'not_sure').length,
    agree: lab.filter((a) => (a.verdict === 'pass' && a.label === 'correct') || (a.verdict === 'almost' && a.label === 'almost') || a.verdict === 'not_sure' || a.verdict === 'try_again').length,
    rejudged: rejudged.length, inconsistent: rejudged.filter((a) => a.rejudge.verdict !== a.verdict).length,
    ms: median(list.map((a) => a.ms).filter(Number.isFinite)),
    tokens: median(list.map((a) => (a.judges || []).reduce((n, j) => n + (j.tokens || 0), 0)).filter((n) => n > 0)),
  };
}

/** State of one harakat item from its latest attempt: new | pass | almost | trying (not sure / try again). */
export function itemState(rows, letter, harakat) {
  const last = rows.filter((r) => r.letter === letter && r.harakat === harakat).sort(byAt).at(-1);
  return !last ? 'new' : last.verdict === 'pass' ? 'pass' : last.verdict === 'almost' ? 'almost' : 'trying';
}
/** Per harakat: how many of the letters are currently Pas, and how many were tried at all. */
export const harakatProgress = (rows, letterKeys) => Object.fromEntries(HARAKAT.map((h) => [h, {
  total: letterKeys.length, pass: letterKeys.filter((l) => itemState(rows, l, h) === 'pass').length, tried: letterKeys.filter((l) => itemState(rows, l, h) !== 'new').length,
}]));

// ---------- usage signals (spec section 7): do adults need and want to learn? Computed from attempts + screen events + murajaah log. ----------
/** rows: anything with `at`. Longest run of consecutive practice days. */
export function longestStreak(rows) {
  const ds = [...days(rows)].sort(); let best = 0, run = 0, prev = null;
  for (const d of ds) { const [y, m, dd] = d.split('-').map(Number), cur = new Date(y, m - 1, dd); run = prev && Math.round((cur - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = cur; }
  return best;
}
/** Days on which one pair reached the mission target (adult attempts only, placement excluded). */
export function missionDays(rows, target = MISSION_TARGET) {
  const per = {};
  for (const r of rows) if (r.pair && r.context !== 'placement') { const k = `${dayKey(new Date(r.at))}|${r.pair}`; per[k] = (per[k] || 0) + 1; }
  return new Set(Object.entries(per).filter(([, n]) => n >= target).map(([k]) => k.split('|')[0])).size;
}
/** events: [{at, who, sid, screen}]. Sessions per day, and where each session ended (its last screen). */
export function usageSignals(events, rows = []) {
  const bySid = {};
  for (const e of events.slice().sort(byAt)) (bySid[e.sid || e.at] ||= []).push(e);
  const perDay = {}, stops = {};
  for (const list of Object.values(bySid)) { const d = dayKey(new Date(list[0].at)); perDay[d] = (perDay[d] || 0) + 1; const s = list.at(-1).screen; stops[s] = (stops[s] || 0) + 1; }
  const sessions = Object.keys(bySid).length, activeDays = Object.keys(perDay).length;
  return { sessions, activeDays, perDay: activeDays ? sessions / activeDays : 0, missionDays: missionDays(rows), longestStreak: longestStreak(rows), stops };
}
