// Placement test (spec 4.5): about 10 mixed items -> a capability map and a start point, not a headline number. Pure logic; the screens are in adult.js.
// Everything here is a guess until teacher labels exist: which items, what counts as weak, what is recommended first.
import { PAIRS } from './pairs.js';

export const PLACEMENT_ITEMS = [
  { id: 'p1', area: 'letters', letter: 'ba' }, { id: 'p2', area: 'letters', letter: 'jim' }, { id: 'p3', area: 'letters', letter: 'mim' },
  { id: 'p4', area: 'pairs', letter: 'tsa', pair: 'tsa-sin-sad' }, { id: 'p5', area: 'pairs', letter: 'ha', pair: 'ha-hakecil' }, { id: 'p6', area: 'pairs', letter: 'qaf', pair: 'qaf-kaf' },
  { id: 'p7', area: 'harakat', letter: 'ba', harakat: 'kasrah' }, { id: 'p8', area: 'harakat', letter: 'sin', harakat: 'dammah' }, { id: 'p9', area: 'harakat', letter: 'kaf', harakat: 'kasrah' },
  { id: 'p10', area: 'ayat' }, // self-report: no judge here can assess a whole verse, so this item is NOT a measurement
];
export const AYAT_ITEM = 'p10';
export const AYAT_SAMPLE = { ar: 'قُلْ هُوَ اللَّهُ أَحَدٌ', translit: 'Qul huwallahu ahad', ref: '112:1' }; // draft: to be checked by the validator teacher
export const AREAS = ['letters', 'pairs', 'harakat'];

/** weak (a Hampir somewhere) | strong (all Pas) | partial (some Pas, others unmeasured) | unknown (nothing measured). Not-sure, try-again and skipped are "unmeasured". */
export function areaStatus(verdicts) {
  if (verdicts.includes('almost')) return 'weak';
  const pass = verdicts.filter((v) => v === 'pass').length;
  return !pass ? 'unknown' : pass === verdicts.length ? 'strong' : 'partial';
}
export const buildMap = (results) => Object.fromEntries(AREAS.map((a) => [a, areaStatus(PLACEMENT_ITEMS.filter((i) => i.area === a).map((i) => results[i.id] || 'skipped'))]));

/** Start point. Order of concern: a weak hard pair, then a weak harakat, then a weak plain letter (review it with fathah), then Murajaah when everything is strong. */
export function recommend(results) {
  const weak = (area) => PLACEMENT_ITEMS.find((i) => i.area === area && results[i.id] === 'almost');
  const wp = weak('pairs'); if (wp) return { kind: 'tahsin', pair: wp.pair, reason: 'weak' };
  const wh = weak('harakat'); if (wh) return { kind: 'harakat', letter: wh.letter, harakat: wh.harakat, reason: 'weak' };
  const wl = weak('letters'); if (wl) return { kind: 'harakat', letter: wl.letter, harakat: 'fathah', reason: 'weak' };
  const map = buildMap(results);
  if (AREAS.every((a) => map[a] === 'strong')) return { kind: 'murajaah', reason: 'strong' }; // Murajaah is phase 3: the screen says it is not available yet
  return { kind: 'tahsin', pair: PAIRS[0].id, reason: AREAS.some((a) => map[a] !== 'unknown') ? 'partial' : 'nodata' };
}
