// Trace (Telusuri) mode logic: pure functions, no DOM, so check.mjs can test them in Node.
// The matching idea (start, end, direction, coverage, off-track) is adapted from doc/hijaiyah_guide_latihan_menulis_huruf_arab.html.
// Differences: every failure has a reason + one Indonesian action (report ch. 10 rule 2), strokes may be lifted per segment,
// and a deterministic 0-10 score is produced for teachers and parents only. ALL tolerances are guesses, calibrate with teacher labels.

import { msg, t } from './i18n.js';

export const TRACE_TOL = {
  // The guide file used tol 0.155 with start x1.15 and end x1.25. Tested here: that accepted a stroke that stopped 20% early,
  // so it is tightened. Still a guess; a 5-year-old's finger may need it looser. Calibrate with real traces.
  tol: 0.12,         // fraction of canvas size: how far a finger may drift from the template
  startMul: 1.0,     // start point tolerance multiplier
  endMul: 1.0,       // end point tolerance multiplier
  coverage: 0.72,    // share of template samples that must have a user point within tol
  offTrack: 0.25,    // share of user points allowed to be further than tol * offMul from the template
  offMul: 1.4,
  minPoints: 4,
  minLength: 0.3,    // user path must be at least this fraction of the template length
  dotHit: 0.11,      // dot tap radius as fraction of canvas size
  maxRetryPenalty: 3,
};

export const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const pathLen = (pts) => pts.reduce((n, p, i) => (i ? n + dist(p, pts[i - 1]) : 0), 0);

/** Evenly spaced points along a polyline (step in px). */
export function samplePolyline(pts, step = 10) {
  if (!pts.length) return [];
  const out = [pts[0]];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i], seg = dist(a, b);
    if (!seg) continue;
    let d = step - carry;
    while (d <= seg) { const t = d / seg; out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }); d += step; }
    carry = seg - (d - step);
  }
  const last = pts[pts.length - 1];
  if (dist(out[out.length - 1], last) > 4) out.push(last);
  return out;
}

const nearest = (p, set) => { let m = Infinity; for (const q of set) { const d = dist(p, q); if (d < m) m = d; } return m; };

/**
 * user, target: [{x,y}] in px. size: canvas px. segNo: 0-based segment index (badge numbers are 2n+1 and 2n+2).
 * Returns {ok, reason, hint, accuracy, m}. accuracy is 0..1 and only meaningful when ok.
 */
export function judgeTraceStroke(user, target, size, segNo = 0) {
  const T = TRACE_TOL, tol = size * T.tol, startNo = segNo * 2 + 1, endNo = startNo + 1;
  const sampled = samplePolyline(target, 10);
  const tl = pathLen(target);
  if (user.length < T.minPoints || pathLen(user) < T.minLength * tl) {
    return { ok: false, reason: 'short', hint: msg('trace.hint.short', { from: startNo, to: endNo }), accuracy: 0, m: {} };
  }
  const us = user[0], ue = user[user.length - 1], ts = target[0], te = target[target.length - 1];
  const startDist = dist(us, ts), endDist = dist(ue, te);
  const reversed = dist(us, te) < dist(us, ts) && dist(ue, ts) < dist(ue, te);
  const coverage = sampled.filter((t) => nearest(t, user) <= tol).length / sampled.length;
  const offTrack = user.filter((u) => nearest(u, sampled) > tol * T.offMul).length / user.length;
  const m = { startDist: startDist / size, endDist: endDist / size, coverage, offTrack };
  // One reason at a time, most useful first.
  let reason = '', hint = '';
  if (reversed) { reason = 'reversed'; hint = msg('trace.hint.reversed', { from: startNo }); }
  else if (startDist > tol * T.startMul) { reason = 'start'; hint = msg('trace.hint.start', { from: startNo }); }
  else if (coverage < T.coverage) { reason = 'coverage'; hint = msg('trace.hint.coverage'); }
  else if (endDist > tol * T.endMul) { reason = 'end'; hint = msg('trace.hint.end', { to: endNo }); }
  else if (offTrack > T.offTrack) { reason = 'off'; hint = msg('trace.hint.off'); }
  if (reason) return { ok: false, reason, hint, accuracy: 0, m };
  const q = strokeQuality(user, target, sampled, size, startDist, endDist);
  return { ok: true, reason: '', hint: '', accuracy: q.quality, m: { ...m, ...q } };
}

const clamp01 = (x) => Math.max(0, Math.min(1, x));
const meanTurn = (pts) => { // mean absolute turning angle (rad) of a path resampled every 10 px: high = wobbly or zigzag
  const r = samplePolyline(pts, 10); if (r.length < 3) return 0;
  let sum = 0;
  for (let i = 2; i < r.length; i++) {
    const a = Math.atan2(r[i - 1].y - r[i - 2].y, r[i - 1].x - r[i - 2].x), b = Math.atan2(r[i].y - r[i - 1].y, r[i].x - r[i - 1].x);
    let d = Math.abs(b - a); if (d > Math.PI) d = 2 * Math.PI - d; sum += d;
  }
  return sum / (r.length - 2);
};

/**
 * How well the child's actual line follows the template, 0..1. This is the part that makes the score depend on HOW the line was drawn,
 * not only on "passed or not". All scales are guesses (uncalibrated): compare with teacher labels in Metrik before trusting them.
 */
export function strokeQuality(user, target, sampledTarget, size, startDist, endDist) {
  const tol = size * TRACE_TOL.tol;
  const meanDev = user.reduce((n, u) => n + nearest(u, sampledTarget), 0) / user.length / size;      // average drift, fraction of canvas
  const precision = 1 - clamp01((meanDev - 0.005) / 0.045);                                             // <=0.5% is free, >=5% scores 0
  const smooth = 1 - clamp01((meanTurn(user) - meanTurn(target) - 0.05) / 0.35);                        // extra turning vs the template = tremble/zigzag
  const ratio = pathLen(user) / pathLen(target);
  const length = 1 - clamp01((ratio - 1.1) / 0.5);                                                       // scribbling back and forth makes the path much longer
  const edges = 1 - clamp01((startDist + endDist) / (2 * tol));
  const quality = clamp01(0.4 * precision + 0.25 * smooth + 0.15 * length + 0.2 * edges);
  return { quality, precision, smooth, length, edges, meanDev, ratio };
}

/** Dot tap: only the NEXT dot counts, so the reference order (e.g. tsa: top, right, left) is enforced. */
export function judgeDotTap(pos, dotPx, size) {
  return dist(pos, dotPx) <= size * TRACE_TOL.dotHit;
}

/** How close the tap landed to the dot, 0.5..1 (it already passed judgeDotTap, so it is inside the radius): the centre scores 1, the edge of the radius 0.5. */
export function dotAccuracy(pos, dotPx, size) {
  return 1 - 0.5 * clamp01(dist(pos, dotPx) / (size * TRACE_TOL.dotHit));
}

/** Deterministic 0-10 score for teachers and parents: mean line quality of the accepted strokes, minus 1 per retry (max 3). Not shown to the child. */
export function traceScore(lineAccs, retries, dotAccs = []) {
  const avg = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
  // Lines weigh 70%, dots 30%: easy dot taps must not hide a shaky line (a letter has more dots than strokes, so a plain mean would let them).
  const mean = !lineAccs.length ? 0 : dotAccs.length ? 0.7 * avg(lineAccs) + 0.3 * avg(dotAccs) : avg(lineAccs);
  const penalty = Math.min(TRACE_TOL.maxRetryPenalty, retries);
  return Math.max(0, Math.min(10, Math.round(mean * 10) - penalty));
}

/** Language-neutral comment for the teacher; turn it into text with traceCommentText. */
export function traceComment(score, retries, reasonsSeen) {
  return { base: score >= 9 ? 'great' : score >= 7 ? 'good' : score >= 5 ? 'ok' : 'many', retries, reasons: [...new Set(reasonsSeen)] };
}

const REASON_KEYS = ['short', 'reversed', 'start', 'coverage', 'end', 'off', 'dot'];
export function traceCommentText(c, lang) {
  if (!c || typeof c !== 'object') return c ?? ''; // rows saved before i18n hold plain text
  const reasons = c.reasons.filter((r) => REASON_KEYS.includes(r)).map((r) => t(`trace.reason.${r}`, {}, lang)).join(', ');
  const base = t(`trace.comment.${c.base}`, {}, lang);
  const retries = c.retries ? `${t(reasons ? 'trace.comment.retries_reasons' : 'trace.comment.retries', { n: c.retries, reasons }, lang)}.` : t('trace.comment.noretry', {}, lang);
  return `${base} ${retries}`;
}
