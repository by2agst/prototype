// Weekly report, stages and certificate (spec 5.3). Pure logic first (testable in node), canvas drawing last.
import { SESSION_GAP_MIN, MINUTES_PER_ATTEMPT } from './tolerances.js';
import { streak, dayKey, pairStatus, itemState } from './adult-logic.js';
import { HARAKAT } from './harakat.js';
import { SURAHS, surahStatus, hafalCount } from './surah.js';

const monday = (now) => { const d = new Date(now.getFullYear(), now.getMonth(), now.getDate()); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };

/** Practice sessions: consecutive entries (attempts + murajaah) closer than SESSION_GAP_MIN. Minutes are an ESTIMATE: span of each session + a minute per session. */
export function sessionsOf(entries) {
  const ts = entries.map((e) => +new Date(e.at)).sort((a, b) => a - b), out = [];
  for (const x of ts) { const s = out.at(-1); if (s && x - s.end < SESSION_GAP_MIN * 60000) s.end = x; else out.push({ start: x, end: x }); }
  return out;
}
/**
 * rows: adult attempts; log: murajaah log; pairs: PAIRS; letterKeys. Everything from "this week" (Monday first) except status counts, which are current.
 * Returns plain numbers; no score.
 */
export function weeklyReport({ rows, log, pairs, letterKeys, now = new Date() }) {
  const from = +monday(now), inWeek = (e) => +new Date(e.at) >= from;
  const ses = sessionsOf([...rows.filter(inWeek), ...log.filter(inWeek)]);
  const minutes = Math.round(ses.reduce((n, s) => n + (s.end - s.start) / 60000 + MINUTES_PER_ATTEMPT, 0));
  const pairSt = pairs.map((p) => pairStatus(rows, p));
  const hk = HARAKAT.flatMap((h) => letterKeys.map((k) => itemState(rows, k, h)));
  return {
    sessions: ses.length, minutes, attempts: rows.filter(inWeek).length, ayat: log.filter(inWeek).length,
    steady: pairSt.filter((x) => x === 'steady').length + hk.filter((x) => x === 'pass').length,
    almost: pairSt.filter((x) => x === 'almost').length + hk.filter((x) => x === 'almost').length,
    streak: streak([...rows, ...log], now), hafal: hafalCount(log),
  };
}

/** Stages for the certificate. Criteria are guesses (draft): a stage is passed when its whole material is currently good. */
export const STAGES = ['tahsin', 'harakat', 'murajaah'];
export function stagesPassed({ rows, log, pairs, letterKeys }) {
  return {
    tahsin: pairs.every((p) => pairStatus(rows, p) === 'steady'),
    harakat: HARAKAT.every((h) => letterKeys.every((k) => itemState(rows, k, h) === 'pass')),
    murajaah: SURAHS.every((s) => surahStatus(log, s) === 'hafal'),
  };
}

/** Ready-to-send text for WhatsApp. Plain facts, no score, says it is a prototype draft. */
export function reportText(r, name, t) {
  return [t('report.share.head', { name: name || t('profile.guest') }), t('report.share.line1', { sessions: r.sessions, minutes: r.minutes }),
    t('report.share.line2', { steady: r.steady, almost: r.almost }), t('report.share.line3', { streak: r.streak, hafal: r.hafal }), t('report.share.foot')].join('\n');
}
export const whatsappUrl = (text) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const reminderText = (r, t) => t('remind.text', { time: r.time });

/** Certificate as a PNG blob drawn on a canvas. `labels` are already translated strings. Marked draft: not validated by a teacher. */
export function drawCertificate(doc, { name, stageLabel, date, labels }) {
  const c = doc.createElement('canvas'); c.width = 1200; c.height = 850;
  const g = c.getContext('2d');
  g.fillStyle = '#fffdf8'; g.fillRect(0, 0, 1200, 850);
  g.strokeStyle = '#8a6d3b'; g.lineWidth = 8; g.strokeRect(30, 30, 1140, 790); g.lineWidth = 2; g.strokeRect(48, 48, 1104, 754);
  g.fillStyle = '#3b2f1e'; g.textAlign = 'center';
  g.font = '700 54px Georgia, serif'; g.fillText(labels.title, 600, 190);
  g.font = '28px Georgia, serif'; g.fillText(labels.given, 600, 290);
  g.font = '700 64px Georgia, serif'; g.fillText(name, 600, 390);
  g.font = '28px Georgia, serif'; g.fillText(labels.passed, 600, 470);
  g.font = '700 44px Georgia, serif'; g.fillText(stageLabel, 600, 550);
  g.font = '26px Georgia, serif'; g.fillText(date, 600, 650);
  g.fillStyle = '#a33'; g.font = '22px Georgia, serif'; g.fillText(labels.draft, 600, 760);
  return new Promise((resolve) => c.toBlob(resolve, 'image/png'));
}
export { dayKey };
