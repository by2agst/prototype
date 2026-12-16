// Telusuri (trace) screen. Layout and the shake-on-mistake animation follow doc/hijaiyah_guide_latihan_menulis_huruf_arab.html.
// Differences: reasons are shown as text, no "salah" counter (soft "retry N"), pointer events, progress saved per child code, result sent to the server.
import { EXAMPLES } from './examples.js';
import { t, tm, msg } from './i18n.js';
import { dotAccuracy, dist, samplePolyline, judgeTraceStroke, judgeDotTap, traceScore, traceComment } from './trace.js';

const $ = (s, r = document) => r.querySelector(s);
const SVGNS = 'http://www.w3.org/2000/svg';

let audioCtx, offResize;
export function tone(type) { // small synthesized sounds, no files. Mistake sound is soft on purpose (no buzzer for a child).
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain(), t = audioCtx.currentTime;
    o.connect(g); g.connect(audioCtx.destination);
    const P = { step: ['sine', [520, 740], 0.12, 0.08], done: ['triangle', [523, 659, 784], 0.35, 0.1], oops: ['triangle', [300, 240], 0.18, 0.05] }[type];
    o.type = P[0];
    P[1].forEach((f, i) => o.frequency.setValueAtTime(f, t + i * (P[2] / P[1].length)));
    g.gain.setValueAtTime(P[3], t); g.gain.exponentialRampToValueAtTime(0.001, t + P[2]);
    o.start(t); o.stop(t + P[2]);
  } catch { /* audio blocked before the first tap: ignore */ }
}

// Samples the SVG path of each segment into px points. Uses a hidden <svg> so it also works in Safari.
let sampler;
export function sampleSegments(letter, size) {
  if (!sampler) {
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('width', '0'); svg.setAttribute('height', '0'); svg.style.position = 'absolute';
    sampler = document.createElementNS(SVGNS, 'path'); svg.appendChild(sampler); document.body.appendChild(svg);
  }
  const k = size / 100, e = EXAMPLES[letter];
  const segments = e.body.split(/(?=M)/).filter(Boolean).map((d) => {
    sampler.setAttribute('d', d);
    const total = sampler.getTotalLength(), n = Math.max(8, Math.round(total * k / 4)), pts = [];
    for (let i = 0; i <= n; i++) { const p = sampler.getPointAtLength((total * i) / n); pts.push({ x: p.x * k, y: p.y * k }); }
    return { d, pts, units: total };
  });
  return { segments, dots: e.dots.map(([x, y]) => ({ x: x * k, y: y * k })) };
}


const NAME = { 'ha-kecil': 'Ha (Bulat)' }; // display names; the others are the capitalised key
const segCount = (l) => EXAMPLES[l].body.split(/(?=M)/).filter(Boolean).length;

// ----- shared shell: the three child modes (Ucapkan, Tulis, Telusuri) all render with these pieces so the UI stays consistent -----
export const ICON = {
  sound: '<svg viewBox="0 0 24 24" style="color:#dc2626"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 010 7.07M19.07 4.93a10 10 0 010 14.14"/></svg>',
  play: '<svg viewBox="0 0 24 24" style="color:#d97706"><polygon points="5 3 19 12 5 21 5 3"/></svg>',
  reset: '<svg viewBox="0 0 24 24" style="color:#57534e"><path d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/></svg>',
};
export const letterName = (l) => NAME[l] || l.replace(/(^|-)\w/g, (m) => m.toUpperCase());
export const letterDesc = (l) => EXAMPLES[l].dots.length ? t('letter.strokes_dots', { n: segCount(l), d: EXAMPLES[l].dots.length }) : t('letter.strokes', { n: segCount(l) });
export const headerHtml = (sub, badge) => `<header class="tr-head"><div><h1><span>Hijaiyah Guide</span> <span class="badge red">${t('hdr.letters')}</span></h1><p>${sub}</p></div><span class="badge" id="trProgress">${badge}</span></header>`;
export const letterCardHtml = (cfg, l) => `<div class="tr-letter"><div><span class="tr-ar" id="trAr">${cfg.letters[l].ar}</span></div><div><span class="tr-name" id="trName">${letterName(l)}</span><small id="trDesc">${letterDesc(l)}</small></div></div>`;
export const lettersHtml = (cfg, cur, done = new Set()) => Object.keys(cfg.letters).map((k) => `<button class="tr-l ${k === cur ? 'cur' : ''} ${done.has(k) ? 'ok' : ''}" data-l="${k}" aria-label="Huruf ${k}">${cfg.letters[k].ar}</button>`).join('');
export const pickerHtml = (cfg, cur, done, auto) => `<div class="tr-pick"><span>${t('picker.title')}</span>${auto ? `<label><input type="checkbox" id="trAuto" checked> ${t('picker.auto')}</label>` : ''}</div><div class="tr-letters" id="trLetters">${lettersHtml(cfg, cur, done)}</div>`;
const doneKey = (who) => `trace-done:${who || '-'}`;
const loadDone = (who) => new Set(JSON.parse(localStorage.getItem(doneKey(who)) || '[]'));

/** cfg: /api/config. ctx: {state, api, playExample(letter), rerender()}. */
export function mountTrace(root, cfg, ctx) {
  const letters = Object.keys(cfg.letters);
  const S = { size: 360, done: loadDone(ctx.state.who), seg: 0, dotsDone: 0, tries: 0, reasons: [], accs: [], qs: [], lines: [], taps: [], dotAccs: [], rejected: [], strokes: [], user: [], drawing: false, hints: true, demo: null, auto: true, timer: 0, tpl: null, finished: false };

  root.innerHTML = `
    <main class="tr-shell">
      ${headerHtml(t('hdr.sub.trace'), '')}
      <div class="tr-wrap" id="trWrap">
        <div class="tr-grid"></div>
        <canvas id="trCv"></canvas>
        <div class="tr-float">
          <button class="chip" id="trSound" title="${t('btn.sound.title')}">${ICON.sound}<span>${t('btn.sound')}</span></button>
          <span><button class="chip" id="trDemo" title="${t('btn.demo.title')}">${ICON.play}<span>${t('btn.demo')}</span></button><button class="chip" id="trReset" title="${t('btn.reset.title')}">${ICON.reset}<span>${t('btn.reset')}</span></button></span>
        </div>
        <div class="tr-banner hide" id="trBanner"><div><b>${t('trace.done.title')}</b><br><small id="trNextTxt"></small></div><button class="chip go" id="trNext">${t('trace.next')}</button></div>
      </div>
      <div class="tr-status"><span id="trStroke"></span><span class="sep">·</span><span id="trTries"></span><span class="sep">·</span><button class="lnk" id="trHint"></button></div>
      <div class="tr-msg" id="trMsg" aria-live="polite"></div>
      ${letterCardHtml(cfg, ctx.state.letter)}
      ${pickerHtml(cfg, ctx.state.letter, S.done, true)}
    </main>`;

  const cv = $('#trCv', root), c = cv.getContext('2d'), wrap = $('#trWrap', root);
  const letter = () => ctx.state.letter;
  const info = () => EXAMPLES[letter()];

  function resize() {
    S.size = Math.floor(cv.getBoundingClientRect().width) || 360;
    const dpr = window.devicePixelRatio || 1;
    cv.width = cv.height = S.size * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    S.tpl = sampleSegments(letter(), S.size);
    draw();
  }

  const path2d = (d) => new Path2D(d);
  function strokeD(d, width, color) { // draw an SVG path string in 0..100 space scaled to the canvas
    c.save(); c.scale(S.size / 100, S.size / 100); c.lineWidth = width / (S.size / 100); c.strokeStyle = color; c.lineCap = c.lineJoin = 'round'; c.stroke(path2d(d)); c.restore();
  }
  function diamond(p, r, fill, line) { // round dot, same look as a dot drawn in Tulis (the guide file used diamonds)
    c.save(); c.beginPath(); c.arc(p.x, p.y, r * 0.95, 0, 7);
    c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = 2; c.strokeStyle = line; c.stroke(); } c.restore();
  }
  function badge(p, n, bg) {
    const r = Math.max(12, S.size * 0.038);
    c.save(); c.shadowColor = 'rgba(0,0,0,.16)'; c.shadowBlur = 4; c.shadowOffsetY = 2;
    c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fillStyle = bg; c.fill(); c.shadowColor = 'transparent';
    c.fillStyle = '#fff'; c.font = `700 ${Math.round(r * 1.1)}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(n), p.x, p.y + 0.5); c.restore();
  }
  function stroke(pts, width, color) {
    if (!pts.length) return; c.save(); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = width; c.lineCap = c.lineJoin = 'round';
    if (pts.length === 1) { c.beginPath(); c.arc(pts[0].x, pts[0].y, width / 2, 0, 7); c.fill(); }
    else { c.beginPath(); c.moveTo(pts[0].x, pts[0].y); pts.slice(1).forEach((p) => c.lineTo(p.x, p.y)); c.stroke(); }
    c.restore();
  }

  function draw() {
    const { size } = S, T = S.tpl, e = info(), nSeg = T.segments.length;
    c.clearRect(0, 0, size, size);
    T.segments.forEach((s) => strokeD(s.d, size * 0.072, '#f3e8d2'));                    // cream silhouette
    T.dots.forEach((p) => diamond(p, size * 0.044 * 1.12, '#f3e8d2'));
    S.lines.forEach((l) => stroke(l, size * 0.058, '#1c1917'));                                   // finished strokes: the child's OWN line, not the template
    if (S.exporting) S.rejected.forEach((r) => stroke(r.pts, size * 0.014, 'rgba(220,38,38,.6)'));  // for the teacher image only: rejected attempts, thin red
    S.taps.forEach((p) => diamond(p, size * 0.044, '#1c1917'));                                    // dots exactly where the child tapped, not where the template has them
    if (S.demo) return drawDemo();
    if (S.drawing && S.user.length) stroke(S.user, size * 0.058, '#dc2626');
    if (!S.hints || S.finished) return;
    let n = nSeg * 2 + 1;
    if (S.seg < nSeg) {
      const seg = T.segments[S.seg], sp = samplePolyline(seg.pts, Math.max(9, size * 0.028));
      c.save(); c.fillStyle = '#f97316'; sp.forEach((p) => { c.beginPath(); c.arc(p.x, p.y, Math.max(3.6, size * 0.0115), 0, 7); c.fill(); }); c.restore();
      const up = Math.round(size * 0.048);
      badge({ x: seg.pts[0].x, y: seg.pts[0].y - up }, S.seg * 2 + 1, '#dc2626');
      badge({ x: seg.pts.at(-1).x, y: seg.pts.at(-1).y - up }, S.seg * 2 + 2, '#18181b');
      T.dots.forEach((p, i) => { if (i >= S.dotsDone) badge(p, n++, '#dc2626'); });
    } else {
      T.dots.forEach((p, i) => { if (i >= S.dotsDone) { if (i === S.dotsDone) diamond(p, size * 0.044 * 1.15, '#ffedd5', '#f97316'); badge(p, n, i === S.dotsDone ? '#dc2626' : '#a3a3a3'); n++; } });
    }
  }

  function drawDemo() {
    const { size } = S, T = S.tpl, d = S.demo;
    for (let i = 0; i < Math.min(d.i, T.segments.length); i++) strokeD(T.segments[i].d, size * 0.068, '#1c1917');
    if (d.i < T.segments.length) {
      const seg = T.segments[d.i];
      c.save(); c.scale(size / 100, size / 100); c.lineWidth = (size * 0.068) / (size / 100); c.strokeStyle = '#dc2626'; c.lineCap = c.lineJoin = 'round';
      c.setLineDash([seg.units * d.p, seg.units * 2]); c.stroke(path2d(seg.d)); c.restore();
      const tip = seg.pts[Math.min(seg.pts.length - 1, Math.floor(seg.pts.length * d.p))];
      c.beginPath(); c.arc(tip.x, tip.y, size * 0.04, 0, 7); c.fillStyle = '#f97316'; c.fill();
    } else {
      const k = d.i - T.segments.length;
      T.dots.forEach((p, j) => { if (j <= k) diamond(p, size * 0.044 * (j === k ? Math.min(1, d.p * 1.4) : 1), j === k ? '#dc2626' : '#1c1917'); });
    }
  }
  function startDemo() {
    clearTimeout(S.timer);
    const total = S.tpl.segments.length + S.tpl.dots.length;
    $('#trBanner', root).classList.add('hide');
    S.demo = { i: 0, p: 0 };
    const step = () => {
      if (!S.demo) return;
      const dot = S.demo.i >= S.tpl.segments.length;
      S.demo.p += dot ? 0.09 : 0.03;
      if (S.demo.p >= 1) { S.demo.p = 0; S.demo.i++; if (S.demo.i >= total) { draw(); setTimeout(stopDemo, 500); return; } }
      draw(); S.demo.raf = requestAnimationFrame(step);
    };
    S.demo.raf = requestAnimationFrame(step);
  }
  function stopDemo() { if (S.demo) cancelAnimationFrame(S.demo.raf); S.demo = null; draw(); }

  function mistake(reason, hint) {
    S.tries++; S.reasons.push(reason); tone('oops');
    wrap.classList.remove('shake', 'flash'); void wrap.offsetWidth; wrap.classList.add('shake', 'flash');
    setTimeout(() => wrap.classList.remove('flash'), 400);
    $('#trMsg', root).textContent = tm(hint); ui();
  }

  function ui() {
    const e = info(), T = S.tpl, nSeg = T.segments.length, total = nSeg + T.dots.length;
    $('#trStroke', root).textContent = t('trace.stroke', { n: Math.min(S.seg + S.dotsDone, total), total });
    $('#trTries', root).textContent = t('trace.tries', { n: S.tries });
    $('#trHint', root).textContent = t('trace.hints', { state: `@trace.hints.${S.hints ? 'on' : 'off'}` });
    $('#trAr', root).textContent = cfg.letters[letter()].ar;
    $('#trName', root).textContent = letterName(letter());
    $('#trDesc', root).textContent = letterDesc(letter());
    $('#trProgress', root).textContent = t('trace.progress', { n: S.done.size, total: letters.length });
    $('#trLetters', root).innerHTML = lettersHtml(cfg, letter(), S.done);
  }

  function reset() {
    clearTimeout(S.timer); stopDemo();
    Object.assign(S, { seg: 0, dotsDone: 0, tries: 0, reasons: [], accs: [], qs: [], lines: [], taps: [], dotAccs: [], rejected: [], strokes: [], user: [], drawing: false, finished: false });
    $('#trBanner', root).classList.add('hide'); $('#trMsg', root).textContent = '';
    S.tpl = sampleSegments(letter(), S.size); ui(); draw();
  }
  function pick(k) { ctx.state.letter = k; reset(); }
  const next = () => pick(letters[(letters.indexOf(letter()) + 1) % letters.length]);

  async function finish() {
    S.finished = true; S.done.add(letter()); localStorage.setItem(doneKey(ctx.state.who), JSON.stringify([...S.done]));
    const score = traceScore(S.accs, S.tries, S.dotAccs), retries = S.tries;
    tone('done'); ui(); draw();
    $('#trBanner', root).classList.remove('hide');
    $('#trNextTxt', root).textContent = t(S.auto ? 'trace.done.auto' : 'trace.done.manual');
    if (S.auto) S.timer = setTimeout(next, 1350);
    S.exporting = true; draw(); const png = cv.toDataURL('image/png'); S.exporting = false; draw(); // teacher image: cream template + the child's real line (+ rejected tries in thin red)
    const avg = (k) => Math.round(10 * S.qs.reduce((n, m) => n + m[k], 0) / Math.max(1, S.qs.length));
    const r1 = (n) => Math.round(n * 10) / 10;
    try { // teachers/parents see the score in the Guru tab; the child never does
      await ctx.api('/api/attempt', { kind: 'trace', letter: letter(), who: ctx.state.who, device: navigator.userAgent, strokes: S.strokes, png,
        rejected: S.rejected.map((r) => ({ seg: r.seg, reason: r.reason, pts: r.pts.map((p) => [r1(p.x), r1(p.y), p.t]) })),
        coach: { score, source: 'trace', retries, parts: { presisi: avg('precision'), kehalusan: avg('smooth'), panjang: avg('length'), 'awal-akhir': avg('edges'), ...(S.dotAccs.length ? { titik: Math.round(10 * S.dotAccs.reduce((n, d) => n + d, 0) / S.dotAccs.length) } : {}), mengulang: retries }, comment: traceComment(score, retries, S.reasons) } });
    } catch { /* offline or server down: the child's screen does not depend on it */ }
  }

  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: Math.round(performance.now()) }; };
  cv.onpointerdown = (e) => {
    if (S.demo) stopDemo();
    if (S.finished) return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const p = pos(e), T = S.tpl;
    if (S.seg >= T.segments.length) { // dot phase: tap the NEXT dot only (reference order)
      if (judgeDotTap(p, T.dots[S.dotsDone], S.size)) { const da = dotAccuracy(p, T.dots[S.dotsDone], S.size); S.dotAccs.push(da); S.taps.push({ x: p.x, y: p.y }); S.dotsDone++; S.strokes.push({ pts: [[p.x, p.y, p.t]] }); tone('step'); $('#trMsg', root).textContent = ''; ui(); draw(); if (S.dotsDone >= T.dots.length) finish(); }
      else mistake('dot', msg('trace.tapdot', { n: T.segments.length * 2 + S.dotsDone + 1 }));
      return;
    }
    S.drawing = true; S.user = [p]; draw();
  };
  cv.onpointermove = (e) => { if (!S.drawing) return; const p = pos(e); if (dist(S.user.at(-1), p) >= 3) { S.user.push(p); draw(); } };
  cv.onpointerup = cv.onpointercancel = () => {
    if (!S.drawing) return; S.drawing = false;
    const T = S.tpl, r = judgeTraceStroke(S.user, T.segments[S.seg].pts, S.size, S.seg);
    if (r.ok) {
      S.accs.push(r.accuracy); S.qs.push(r.m); S.lines.push(S.user.slice()); S.strokes.push({ pts: S.user.map((p) => [p.x, p.y, p.t]) }); S.seg++; tone('step'); $('#trMsg', root).textContent = '';
      S.user = []; ui(); draw();
      if (S.seg >= T.segments.length && !T.dots.length) finish();
    } else { S.rejected.push({ seg: S.seg, reason: r.reason, pts: S.user.slice() }); S.user = []; draw(); mistake(r.reason, r.hint); }
  };

  $('#trLetters', root).onclick = (e) => { const k = e.target.closest('[data-l]')?.dataset.l; if (k) { pick(k); ctx.playExample(k); } }; // tapping a letter plays its sound
  $('#trReset', root).onclick = reset;
  $('#trDemo', root).onclick = startDemo;
  $('#trNext', root).onclick = next;
  $('#trSound', root).onclick = () => ctx.playExample(letter());
  $('#trHint', root).onclick = () => { S.hints = !S.hints; ui(); draw(); };
  $('#trAuto', root).onchange = (e) => { S.auto = e.target.checked; };
  offResize?.(); window.addEventListener('resize', resize); offResize = () => window.removeEventListener('resize', resize);
  resize(); ui();
}
