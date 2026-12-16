// Kata (word) screen: trace one whole word, letter by letter, right to left. A separate file on purpose: the single-letter screens are untouched.
// Same rules as Telusuri (judgeTraceStroke, judgeDotTap, traceScore in trace.js), but the template is several letters on one wide canvas.
// A letter's 0..100 box is as big as the canvas height, so tolerances behave like the single-letter screen; the boxes overlap and each glyph is
// centred in its slot.
import { t, tm, msg } from './i18n.js';
import { dotAccuracy, dist, samplePolyline, judgeTraceStroke, judgeDotTap, traceScore, traceComment } from './trace.js';
import { ICON, sampleSegments, tone } from './traceui.js';
import { WORDS, wordAr, wordName } from './words.js';

const $ = (s, r = document) => r.querySelector(s);
const doneKey = (who) => `word-done:${who || '-'}`;
const loadDone = (who) => new Set(JSON.parse(localStorage.getItem(doneKey(who)) || '[]'));

/** Slot centres for the letters of a word, reading order = right to left. W = canvas width, V = canvas height. */
export function layoutWord(word, W, V) {
  const n = word.letters.length, pitch = Math.min(W / n, V * 0.6), x0 = (W - pitch * n) / 2;
  return word.letters.map((letter, i) => ({ letter, cx: W - x0 - pitch * (i + 0.5) }));
}

/** Template in canvas px: per letter its segments and dots, plus a flat list of steps (segments first, then dots, letter by letter). Needs the DOM (path sampling). */
export function buildTemplate(word, W, V) {
  const letters = [], steps = [];
  layoutWord(word, W, V).forEach(({ letter, cx }, li) => {
    const raw = sampleSegments(letter, V);
    const xs = raw.segments.flatMap((s) => s.pts).concat(raw.dots).map((p) => p.x), dx = cx - (Math.min(...xs) + Math.max(...xs)) / 2;
    const segs = raw.segments.map((s) => ({ d: s.d, pts: s.pts.map((p) => ({ x: p.x + dx, y: p.y })) }));
    const dots = raw.dots.map((p) => ({ x: p.x + dx, y: p.y }));
    letters.push({ letter, dx, segs, dots, first: steps.length });
    segs.forEach((s, si) => steps.push({ type: 'seg', li, si, pts: s.pts }));
    dots.forEach((p, di) => steps.push({ type: 'dot', li, di, p }));
  });
  return { letters, steps };
}

/** cfg: /api/config. ctx: {state, api, rerender()}. */
export function mountWord(root, cfg, ctx) {
  const ar = (w) => wordAr(cfg.letters, w);
  const S = { W: 360, V: 200, done: loadDone(ctx.state.who), k: 0, tries: 0, reasons: [], accs: [], qs: [], lines: [], taps: [], dotAccs: [], rejected: [], strokes: [], user: [], drawing: false, hints: true, auto: true, timer: 0, tpl: null, finished: false };
  const word = () => WORDS.find((w) => w.id === ctx.state.word) || WORDS[0];

  root.innerHTML = `
    <main class="tr-shell">
      <header class="tr-head"><div><h1><span>Hijaiyah Guide</span> <span class="badge red">${t('hdr.words')}</span></h1><p>${t('hdr.sub.word')}</p></div><span class="badge" id="wdProgress"></span></header>
      <div style="width:100%;max-width:460px;margin:0 auto 8px;display:flex;justify-content:space-between;align-items:center"><!-- buttons sit above the canvas: floating over it they hid the start of letters on the short word canvas -->
        <button class="chip" id="wdSound" title="${t('btn.sound.title')}">${ICON.sound}<span>${t('btn.sound')}</span></button>
        <button class="chip" id="wdReset" title="${t('btn.reset.title')}">${ICON.reset}<span>${t('btn.reset')}</span></button>
      </div>
      <div class="tr-wrap" id="wdWrap" style="max-width:460px;aspect-ratio:auto">
        <div class="tr-grid"></div>
        <canvas id="wdCv"></canvas>
        <div class="tr-banner hide" id="wdBanner"><div><b>${t('word.done.title')}</b><br><small id="wdNextTxt"></small></div><button class="chip go" id="wdNext">${t('trace.next')}</button></div>
      </div>
      <div class="tr-status"><span id="wdStroke"></span><span class="sep">·</span><span id="wdTries"></span><span class="sep">·</span><button class="lnk" id="wdHint"></button></div>
      <div class="tr-msg" id="wdMsg" aria-live="polite"></div>
      <div class="tr-letter"><div><span class="tr-ar" id="wdAr"></span></div><div><span class="tr-name" id="wdName"></span><small id="wdDesc"></small></div></div>
      <div class="tr-pick"><span>${t('word.picker')}</span><label><input type="checkbox" id="wdAuto" checked> ${t('picker.auto')}</label></div>
      <div class="tr-letters" id="wdList" style="grid-template-columns:repeat(3,minmax(0,1fr))"></div>
      <p class="tr-note" style="margin-top:14px">${t('word.note')}</p>
    </main>`;

  const cv = $('#wdCv', root), c = cv.getContext('2d'), wrap = $('#wdWrap', root);

  function resize() {
    wrap.style.height = Math.round(Math.min(wrap.clientWidth * 0.56, 260)) + 'px';
    S.W = wrap.clientWidth; S.V = wrap.clientHeight;
    const dpr = window.devicePixelRatio || 1;
    cv.width = S.W * dpr; cv.height = S.V * dpr; c.setTransform(dpr, 0, 0, dpr, 0, 0);
    S.tpl = buildTemplate(word(), S.W, S.V);
    draw();
  }

  function strokeD(d, dx, width, color) { // SVG path string in 0..100 space, scaled to the canvas height and shifted into the letter's slot
    const k = S.V / 100;
    c.save(); c.translate(dx, 0); c.scale(k, k); c.lineWidth = width / k; c.strokeStyle = color; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(d)); c.restore();
  }
  function dot(p, r, fill, line) {
    c.save(); c.beginPath(); c.arc(p.x, p.y, r * 0.95, 0, 7); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = 2; c.strokeStyle = line; c.stroke(); } c.restore();
  }
  function badge(p, n, bg) {
    const r = Math.max(12, S.V * 0.062);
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
    const { V, tpl: T } = S;
    c.clearRect(0, 0, S.W, V);
    T.letters.forEach((L) => { L.segs.forEach((s) => strokeD(s.d, L.dx, V * 0.072, '#f3e8d2')); L.dots.forEach((p) => dot(p, V * 0.044 * 1.12, '#f3e8d2')); }); // cream silhouette
    S.lines.forEach((l) => stroke(l, V * 0.058, '#1c1917'));                                                                                            // the child's own lines
    if (S.exporting) S.rejected.forEach((r) => stroke(r.pts, V * 0.014, 'rgba(220,38,38,.6)'));                                                           // teacher image only
    S.taps.forEach((p) => dot(p, V * 0.044, '#1c1917'));
    if (S.drawing && S.user.length) stroke(S.user, V * 0.058, '#dc2626');
    if (!S.hints || S.finished || S.k >= T.steps.length) return; // the last step is drawn just before finish() runs
    const st = T.steps[S.k], L = T.letters[st.li], nSeg = L.segs.length, up = Math.round(V * 0.075);
    if (st.type === 'seg') {
      const seg = L.segs[st.si], sp = samplePolyline(seg.pts, Math.max(9, V * 0.028));
      c.save(); c.fillStyle = '#f97316'; sp.forEach((p) => { c.beginPath(); c.arc(p.x, p.y, Math.max(3.6, V * 0.0115), 0, 7); c.fill(); }); c.restore();
      badge({ x: seg.pts[0].x, y: seg.pts[0].y - up }, st.si * 2 + 1, '#dc2626');
      badge({ x: seg.pts.at(-1).x, y: seg.pts.at(-1).y - up }, st.si * 2 + 2, '#18181b');
      L.dots.forEach((p, i) => badge(p, nSeg * 2 + 1 + i, '#dc2626'));
    } else {
      L.dots.forEach((p, i) => { if (i >= st.di) { if (i === st.di) dot(p, V * 0.044 * 1.15, '#ffedd5', '#f97316'); badge(p, nSeg * 2 + 1 + i, i === st.di ? '#dc2626' : '#a3a3a3'); } });
    }
  }

  function mistake(reason, hint) {
    S.tries++; S.reasons.push(reason); tone('oops');
    wrap.classList.remove('shake', 'flash'); void wrap.offsetWidth; wrap.classList.add('shake', 'flash');
    setTimeout(() => wrap.classList.remove('flash'), 400);
    $('#wdMsg', root).textContent = tm(hint); ui();
  }

  function ui() {
    const w = word(), total = S.tpl.steps.length;
    $('#wdStroke', root).textContent = t('trace.stroke', { n: Math.min(S.k, total), total });
    $('#wdTries', root).textContent = t('trace.tries', { n: S.tries });
    $('#wdHint', root).textContent = t('trace.hints', { state: `@trace.hints.${S.hints ? 'on' : 'off'}` });
    $('#wdAr', root).textContent = ar(w);
    $('#wdName', root).textContent = wordName(w);
    $('#wdDesc', root).textContent = t('word.desc', { n: w.letters.length, meaning: `@word.m.${w.id}` });
    $('#wdProgress', root).textContent = t('trace.progress', { n: S.done.size, total: WORDS.length });
    $('#wdList', root).innerHTML = WORDS.map((x) => `<button class="tr-l ${x.id === w.id ? 'cur' : ''} ${S.done.has(x.id) ? 'ok' : ''}" data-w="${x.id}" aria-label="${wordName(x)}">${ar(x)}</button>`).join('');
  }

  function reset() {
    clearTimeout(S.timer);
    Object.assign(S, { k: 0, tries: 0, reasons: [], accs: [], qs: [], lines: [], taps: [], dotAccs: [], rejected: [], strokes: [], user: [], drawing: false, finished: false });
    $('#wdBanner', root).classList.add('hide'); $('#wdMsg', root).textContent = '';
    S.tpl = buildTemplate(word(), S.W, S.V); ui(); draw();
  }
  function pick(id) { ctx.state.word = id; reset(); }
  const next = () => pick(WORDS[(WORDS.findIndex((w) => w.id === word().id) + 1) % WORDS.length].id);

  function sound() { // a real recording at public/examples/word-<id>.mp3 wins; otherwise machine voice (not a valid makhraj reference)
    const w = word(), url = `/examples/word-${w.id}.mp3`;
    fetch(url, { method: 'HEAD' }).then((r) => { if (r.ok) return new Audio(url).play(); throw 0; }).catch(() => {
      if (!window.speechSynthesis) return;
      const u = new SpeechSynthesisUtterance(ar(w)); u.lang = 'ar-SA'; u.rate = 0.6; speechSynthesis.cancel(); speechSynthesis.speak(u);
    });
  }

  async function finish() {
    const w = word(), score = traceScore(S.accs, S.tries, S.dotAccs), retries = S.tries;
    S.finished = true; S.done.add(w.id); localStorage.setItem(doneKey(ctx.state.who), JSON.stringify([...S.done]));
    tone('done'); ui(); draw();
    $('#wdBanner', root).classList.remove('hide');
    $('#wdNextTxt', root).textContent = t(S.auto ? 'word.done.auto' : 'word.done.manual');
    if (S.auto) S.timer = setTimeout(next, 1600);
    S.exporting = true; draw(); const png = cv.toDataURL('image/png'); S.exporting = false; draw();
    const avg = (key) => Math.round(10 * S.qs.reduce((n, m) => n + m[key], 0) / Math.max(1, S.qs.length)), r1 = (n) => Math.round(n * 10) / 10;
    try { // teachers/parents see the score in the Guru tab; the child never does
      await ctx.api('/api/attempt', { kind: 'word', word: w.id, who: ctx.state.who, device: navigator.userAgent, strokes: S.strokes, png,
        rejected: S.rejected.map((r) => ({ seg: r.seg, reason: r.reason, pts: r.pts.map((p) => [r1(p.x), r1(p.y), p.t]) })),
        coach: { score, source: 'trace', retries, parts: { presisi: avg('precision'), kehalusan: avg('smooth'), panjang: avg('length'), 'awal-akhir': avg('edges'), ...(S.dotAccs.length ? { titik: Math.round(10 * S.dotAccs.reduce((n, d) => n + d, 0) / S.dotAccs.length) } : {}), mengulang: retries }, comment: traceComment(score, retries, S.reasons) } });
    } catch { /* offline or server down: the child's screen does not depend on it */ }
  }

  const pos = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, t: Math.round(performance.now()) }; };
  cv.onpointerdown = (e) => {
    if (S.finished) return;
    e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const p = pos(e), st = S.tpl.steps[S.k];
    if (st.type === 'dot') { // dots are tapped in reference order
      if (judgeDotTap(p, st.p, S.V)) {
        S.dotAccs.push(dotAccuracy(p, st.p, S.V)); S.taps.push({ x: p.x, y: p.y }); S.strokes.push({ pts: [[p.x, p.y, p.t]] }); S.k++; tone('step'); $('#wdMsg', root).textContent = ''; ui(); draw();
        if (S.k >= S.tpl.steps.length) finish();
      } else mistake('dot', msg('trace.tapdot', { n: S.tpl.letters[st.li].segs.length * 2 + st.di + 1 }));
      return;
    }
    S.drawing = true; S.user = [p]; draw();
  };
  cv.onpointermove = (e) => { if (!S.drawing) return; const p = pos(e); if (dist(S.user.at(-1), p) >= 3) { S.user.push(p); draw(); } };
  cv.onpointerup = cv.onpointercancel = () => {
    if (!S.drawing) return; S.drawing = false;
    const st = S.tpl.steps[S.k], r = judgeTraceStroke(S.user, st.pts, S.V, st.si);
    if (r.ok) {
      S.accs.push(r.accuracy); S.qs.push(r.m); S.lines.push(S.user.slice()); S.strokes.push({ pts: S.user.map((p) => [p.x, p.y, p.t]) }); S.k++; tone('step'); $('#wdMsg', root).textContent = '';
      S.user = []; ui(); draw();
      if (S.k >= S.tpl.steps.length) finish();
    } else { S.rejected.push({ seg: st.si, reason: r.reason, pts: S.user.slice() }); S.user = []; draw(); mistake(r.reason, r.hint); }
  };

  $('#wdList', root).onclick = (e) => { const id = e.target.closest('[data-w]')?.dataset.w; if (id) { pick(id); sound(); } };
  $('#wdReset', root).onclick = reset;
  $('#wdNext', root).onclick = next;
  $('#wdSound', root).onclick = sound;
  $('#wdHint', root).onclick = () => { S.hints = !S.hints; ui(); draw(); };
  $('#wdAuto', root).onchange = (e) => { S.auto = e.target.checked; };
  const onResize = () => { if (root.isConnected) resize(); else window.removeEventListener('resize', onResize); };
  window.addEventListener('resize', onResize);
  resize(); ui();
}
