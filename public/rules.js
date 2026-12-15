// Stroke-rule judge for free writing (report ch. 4.5 steps 3-5, ch. 9.4). No ML.
// Used by the server and by check.mjs. NOT validated by a Quran teacher: all tolerances are guesses.

import { msg } from './i18n.js';

export const LETTERS = {
  alif: { ar: 'ا', say: 'a', dots: 0, pos: null, dir: 'down', shape: 'tall' },
  ba: { ar: 'ب', say: 'ba', dots: 1, pos: 'below', dir: 'rtl', shape: 'wide' },
  ta: { ar: 'ت', say: 'ta', dots: 2, pos: 'above', dir: 'rtl', shape: 'wide' },
  tsa: { ar: 'ث', say: 'tsa', dots: 3, pos: 'above', dir: 'rtl', shape: 'wide' },
  // jim: the dot sits INSIDE the bowl (lower part of the body box) or below it. Stroke direction is a teacher decision, so not checked.
  jim: { ar: 'ج', say: 'ja', dots: 1, pos: 'below', bowl: true, dir: null, shape: 'jim' },
  // From here on: no shape rule (shape null). The rules check dot count, dot position and "dots last"; the shape comes from the image recogniser.
  // Dot counts/positions follow the reference recording (doc/arah_huruf). Not teacher-validated.
  ha: { ar: 'ح', say: 'hha', dots: 0, pos: null, dir: null, shape: null },
  kha: { ar: 'خ', say: 'kha', dots: 1, pos: 'above', dir: null, shape: null },
  dal: { ar: 'د', say: 'da', dots: 0, pos: null, dir: null, shape: null },
  dzal: { ar: 'ذ', say: 'dza', dots: 1, pos: 'above', dir: null, shape: null },
  ra: { ar: 'ر', say: 'ra', dots: 0, pos: null, dir: null, shape: null },
  zay: { ar: 'ز', say: 'za', dots: 1, pos: 'above', dir: null, shape: null },
  sin: { ar: 'س', say: 'sa', dots: 0, pos: null, dir: 'rtl', shape: null },
  syin: { ar: 'ش', say: 'sya', dots: 3, pos: 'above', dir: 'rtl', shape: null },
  sad: { ar: 'ص', say: 'sho', dots: 0, pos: null, dir: null, shape: null },
  dad: { ar: 'ض', say: 'dho', dots: 1, pos: 'above', dir: null, shape: null },
  tha: { ar: 'ط', say: 'tho', dots: 0, pos: null, dir: null, shape: null },
  zha: { ar: 'ظ', say: 'zho', dots: 1, pos: 'above', dir: null, shape: null },
  ain: { ar: 'ع', say: "'a", dots: 0, pos: null, dir: null, shape: null },
  ghain: { ar: 'غ', say: 'gha', dots: 1, pos: 'above', dir: null, shape: null },
  fa: { ar: 'ف', say: 'fa', dots: 1, pos: 'above', dir: null, shape: null },
  qaf: { ar: 'ق', say: 'qa', dots: 2, pos: 'above', dir: null, shape: null },
  kaf: { ar: 'ك', say: 'ka', dots: 0, pos: null, dir: null, shape: null, tolerateMark: true }, // kaf has a small inner mark that is not a dot
  lam: { ar: 'ل', say: 'la', dots: 0, pos: null, dir: null, shape: null },
  mim: { ar: 'م', say: 'ma', dots: 0, pos: null, dir: null, shape: 'mim' },
  nun: { ar: 'ن', say: 'na', dots: 1, pos: 'above', dir: 'rtl', shape: null },
  waw: { ar: 'و', say: 'wa', dots: 0, pos: null, dir: null, shape: null },
  'ha-kecil': { ar: 'ه', say: 'ha', dots: 0, pos: null, dir: null, shape: null },
  ya: { ar: 'ي', say: 'ya', dots: 2, pos: 'below', dir: 'rtl', shape: null },
};

// ponytail: one tolerance object, move to a JSON file the teacher edits when a teacher exists.
export const TOL = { minBodyPx: 40, dotRatio: 0.35, freeDotRatio: 0.25, dirRatio: 0.2, tall: 1.5, wide: 1.3, joinRatio: 0.15, busy: 2.2, straight: 1.3, revStep: 0.08, revStepY: 0.15 };

// Large strokes that continue each other (pen lifted at a corner) are ONE body. The reference app splits jim/mim into
// numbered segments (1-2, then 3-4), so a child may legitimately lift the pen there. Small strokes (dots) are never merged.
function mergeConnected(strokes) {
  const diagOf = (s) => bbox(s.pts).diag;
  const maxD = Math.max(...strokes.map(diagOf));
  const big = (s) => diagOf(s) >= TOL.dotRatio * maxD;
  const out = [];
  for (const s of strokes) {
    const prev = out[out.length - 1];
    if (prev && big(prev) && big(s)) {
      const a = prev.pts[prev.pts.length - 1], b = s.pts[0];
      if (Math.hypot(a[0] - b[0], a[1] - b[1]) <= TOL.joinRatio * maxD) { out[out.length - 1] = { pts: prev.pts.concat(s.pts) }; continue; }
    }
    out.push(s);
  }
  return out;
}

const pathLength = (pts) => pts.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0);

// How many times the stroke turns back on itself in x (ignoring wiggles smaller than `step`).
function reversals(pts, axis, step) {
  let n = 0, dir = 0, ext = pts[0][axis];
  for (const p of pts) {
    const x = p[axis];
    if (dir === 0) { if (x > ext + step) { dir = 1; ext = x; } else if (x < ext - step) { dir = -1; ext = x; } }
    else if (dir === 1) { if (x > ext) ext = x; else if (x < ext - step) { dir = -1; ext = x; n++; } }
    else if (x < ext) ext = x; else if (x > ext + step) { dir = 1; ext = x; n++; }
  }
  return n;
}

// ponytail: coarse jim check from ONE reference image the user supplied (14 Dec), not teacher data.
// Expected: bar from top-left to the right (1 -> 2), diagonal down-left round the bowl, end on the lower right. Returns a hint or ''.
function jimHint(pts, body) {
  const half = Math.max(2, Math.floor(pts.length / 2));
  let peak = 0;
  for (let i = 1; i < half; i++) if (pts[i][0] > pts[peak][0]) peak = i;
  const [sx, sy] = pts[0], [px, py] = pts[peak], last = pts[pts.length - 1];
  if (px - sx < 0.4 * body.w || Math.abs(py - sy) > 0.25 * body.h) return msg('rules.jim.start');
  const after = pts.slice(peak);
  const leftReach = Math.min(...after.map((p) => p[0]));
  const bottom = Math.max(...after.map((p) => p[1]));
  if (leftReach > body.x0 + 0.35 * body.w || bottom - py < 0.6 * body.h) return msg('rules.jim.diag');
  if (last[0] < body.cx || last[1] < body.y0 + 0.5 * body.h) return msg('rules.jim.end');
  return '';
}

// ponytail: coarse mim check from ONE reference image the user supplied (14 Dec), not teacher data.
// Expected: one stroke that starts at the junction, goes up, circles CLOCKWISE back to the start, then runs straight down. Returns a hint or ''.
function mimHint(pts, body) {
  const n = pts.length;
  if (n < 8) return msg('rules.mim.circle');
  const [sx, sy] = pts[0];
  let k = Math.floor(0.3 * n), best = Infinity;
  for (let i = k; i < n; i++) { const d = Math.hypot(pts[i][0] - sx, pts[i][1] - sy); if (d < best) { best = d; k = i; } }
  if (best > 0.15 * body.diag) return msg('rules.mim.close');
  let area = 0; // shoelace over the loop part; with y pointing down, positive = clockwise on screen
  for (let i = 0; i < k; i++) area += pts[i][0] * pts[i + 1][1] - pts[i + 1][0] * pts[i][1];
  if (area <= 0) return msg('rules.mim.cw');
  const last = pts[n - 1];
  if (last[1] - pts[k][1] < 0.35 * body.h || last[1] < body.y1 - 0.15 * body.h) return msg('rules.mim.tail');
  return '';
}

// Same body, different dots (report 4.4). Key = count + position.
const DOT_LETTER = { '1below': 'ba', '2above': 'ta', '3above': 'tsa', '1above': 'nun', '2below': 'ya' };

const NAME = new Proxy({}, { get: (_, k) => String(k)[0].toUpperCase() + String(k).slice(1) });

function bbox(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, diag: Math.hypot(x1 - x0, y1 - y0) };
}

/** strokes: [{pts:[[x,y,t],...]}] in drawing order, y grows downward. Returns {verdict, reasons[], hint, detail}. */
export function judgeWriting(strokes, target) {
  const spec = LETTERS[target];
  const out = (verdict, hint, reasons = [], detail = {}) => ({ verdict, hint, reasons, detail });
  const drawn = (strokes || []).filter((s) => s.pts && s.pts.length);
  if (!drawn.length) return out('try_again', msg('rules.nostroke'), ['no strokes']);
  const real = mergeConnected(drawn);

  const boxes = real.map((s) => bbox(s.pts));
  const bodyIdx = boxes.reduce((m, b, i) => (b.diag > boxes[m].diag ? i : m), 0);
  let body = boxes[bodyIdx];
  const freeBody = !spec.shape; // sin / syin / sad ... can be written in several big strokes
  const bodyIdxs = new Set(freeBody ? boxes.map((b, i) => (b.diag >= TOL.freeDotRatio * body.diag ? i : -1)).filter((i) => i >= 0) : [bodyIdx]);
  if (freeBody && bodyIdxs.size > 1) body = bbox([...bodyIdxs].flatMap((i) => [[boxes[i].x0, boxes[i].y0], [boxes[i].x1, boxes[i].y1]]));
  if (body.diag < TOL.minBodyPx) return out('try_again', msg('rules.toosmall'), ['body too small']);

  // Sanity check on the body shape FIRST: scribbles must not reach the dot/order rules and pass by luck.
  // A messy stroke is "Not sure" for the teacher, never "wrong" (report ch. 4.6).
  const bodyPts = real[bodyIdx].pts;
  const chord = Math.hypot(bodyPts[bodyPts.length - 1][0] - bodyPts[0][0], bodyPts[bodyPts.length - 1][1] - bodyPts[0][1]) || 1;
  const wander = pathLength(bodyPts) / chord; // only meaningful for straight letters (alif)
  const turnsX = reversals(bodyPts, 0, TOL.revStep * body.w);
  const turnsY = reversals(bodyPts, 1, TOL.revStepY * body.h);
  // A U or a shallow curve turns back once. A zigzag turns back many times. (Path/chord punished U shapes, which is wrong.)
  const messy = (spec.shape === 'wide' && (turnsX > 1 || turnsY > 2 || pathLength(bodyPts) / (body.w + body.h) > TOL.busy)) || (spec.shape === 'tall' && wander > TOL.straight) || (spec.shape === 'jim' && (turnsX > 3 || turnsY > 2)) || (spec.shape === 'mim' && pathLength(bodyPts) / (body.w + body.h) > 3);
  // One concrete action instead of "not sure" (report ch. 10 rule 2). A retry is not a mark against the child.
  if (messy) return out('try_again', msg(spec.shape === 'tall' ? 'rules.messy.tall' : spec.shape === 'jim' ? 'rules.messy.jim' : spec.shape === 'mim' ? 'rules.messy.mim' : 'rules.messy.curve'), [`body not a clean ${spec.shape === 'tall' ? 'straight line' : 'curve'} (turns x${turnsX} y${turnsY})`], { turnsX, turnsY, wander });

  const dots = [];
  for (let i = 0; i < boxes.length; i++) {
    if (bodyIdxs.has(i)) continue;
    if (boxes[i].diag > TOL.dotRatio * body.diag) return out('try_again', msg('rules.onestroke'), ['more than one large stroke']);
    dots.push(boxes[i]);
  }

  const margin = Math.max(body.h * 0.25, body.w * 0.05);
  const above = dots.filter((d) => (freeBody ? d.cy < body.y0 + 0.5 * body.h : d.cy < body.cy - margin)).length;
  const below = dots.filter((d) => d.cy > (freeBody ? body.y0 + 0.65 * body.h : body.cy + margin)).length;
  const inside = dots.length - above - below;
  const detail = { strokes: real.length, dots: dots.length, above, below, inside };
  const reasons = [];
  let hint = '';

  // Dot count + position (the biggest error source for children, report 4.4).
  const sameSide = above >= below ? 'above' : 'below';
  const wrote = dots.length && !inside ? DOT_LETTER[`${dots.length}${above && below ? 'mixed' : sameSide}`] : null;
  const placed = spec.bowl ? dots.filter((d) => d.cy >= body.y0 + 0.35 * body.h).length : spec.pos === 'above' ? above : below;
  const dotsOk = spec.tolerateMark || (dots.length === spec.dots && (spec.dots === 0 || placed === spec.dots));
  if (!dotsOk) {
    if (wrote && wrote !== target && spec.shape === 'wide') {
      reasons.push(`dots look like ${wrote}`);
      hint = msg('rules.dots.looklike', { wrote: NAME[wrote], target: NAME[target], dots: spec.dots, where: `@rules.where.${spec.pos === 'above' ? 'above' : 'below'}` });
    } else if (dots.length < spec.dots) {
      reasons.push('dots missing');
      hint = msg('rules.dots.missing'); // ch. 4.6: remind, do not mark wrong
    } else {
      reasons.push(inside ? 'dot inside the body' : 'wrong dot count or position');
      const where = `@rules.where.${spec.pos === 'above' ? 'above' : 'below'}`;
      hint = !spec.dots ? msg('rules.dots.none', { target: NAME[target] })
        : spec.bowl ? msg('rules.dots.jim')
        : inside ? msg('rules.dots.inside', { dots: spec.dots, where })
        : msg('rules.dots.where', { target: NAME[target], dots: spec.dots, where });
    }
  }

  // Order: body first, dots last.
  if (!hint && boxes.some((_, i) => !bodyIdxs.has(i) && i < Math.max(...bodyIdxs))) {
    reasons.push('dot before body');
    hint = msg('rules.order');
  }

  // Direction of the body stroke.
  const bodyOrder = [...bodyIdxs].sort((x, y) => x - y); // first and last BODY stroke (several for sin, syin, ...)
  const first = real[bodyOrder[0]].pts[0], lastPts = real[bodyOrder[bodyOrder.length - 1]].pts, last = lastPts[lastPts.length - 1];
  if (!hint && spec.dir === 'rtl' && first[0] - last[0] < TOL.dirRatio * body.w) {
    reasons.push('body not right-to-left');
    hint = msg('rules.dir.rtl');
  }
  if (!hint && spec.dir === 'down' && last[1] - first[1] < 0.3 * body.h) {
    reasons.push('body not top-to-bottom');
    hint = msg('rules.dir.down');
  }

  if (!hint && spec.shape === 'mim') {
    const h = mimHint(bodyPts, body);
    if (h) { reasons.push('mim shape'); hint = h; }
  }
  if (!hint && spec.shape === 'jim') {
    const h = jimHint(bodyPts, body);
    if (h) { reasons.push('jim shape'); hint = h; }
  }

  // Rough proportion (all the shape check we have without a recogniser).
  if (!hint && spec.shape === 'tall' && body.h < TOL.tall * body.w) { reasons.push('not tall'); hint = msg('rules.shape.tall'); }
  if (!hint && spec.shape === 'wide' && body.w < TOL.wide * body.h) { reasons.push('not wide'); hint = msg('rules.shape.wide', { target: NAME[target] }); }

  if (hint) return out('almost', hint, reasons, detail);
  // jim and mim have no shape check yet, so the rules cannot honestly say Pass (one-sided, report ch. 3.3).
  if (!spec.shape) return out('not_sure', msg('rules.noshape'), ['no shape check for this letter'], detail);
  return out('pass', msg('rules.pass'), [], detail);
}
