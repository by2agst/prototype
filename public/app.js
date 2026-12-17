// Nura Quran Lab frontend: child screens (voice + writing), teacher labelling, metrics.
import { EXAMPLES, exampleSvg } from './examples.js';
import { mountTrace, ICON, headerHtml, letterCardHtml, pickerHtml } from './traceui.js';
import { mountWord } from './wordui.js';
import { mountAdult, trackSwitchHtml, bindTrackSwitch } from './adult.js';
import { t, tm, getLang, setLang, isLang } from './i18n.js';
import { traceCommentText } from './trace.js';
import { voiceStats, usageSignals } from './adult-logic.js';
import { PAIRS } from './pairs.js';
import { HARAKAT } from './harakat.js';
import { familyUrl } from './audiostore.js';
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
let cfg;
const state = { tab: 'child', mode: 'trace', letter: 'ba', who: localStorage.getItem('who') || '', track: localStorage.getItem('track') === 'adult' ? 'adult' : 'child' };

// Loading feedback for every click that waits on the network: the clicked button gets a spinner and is locked, plus a thin bar at the top of the page.
let lastBtn = null, lastBtnAt = 0, pending = 0;
document.addEventListener('click', (e) => { lastBtn = e.target.closest('button'); lastBtnAt = Date.now(); }, true);
async function track(run) {
  const btn = lastBtn && Date.now() - lastBtnAt < 400 ? lastBtn : null; // the button that started this request
  btn?.classList.add('loading');
  document.body.classList.add('busy'); pending++;
  try { return await run(); }
  finally { btn?.classList.remove('loading'); if (!--pending) document.body.classList.remove('busy'); }
}
const api = (url, body) => track(() => fetch(url, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ lang: getLang(), ...body }) } : {}).then((r) => r.json()));

// ---- language: saved choice, else the browser language (English only if the browser says so) ----
setLang(localStorage.getItem('lang') || (navigator.language?.toLowerCase().startsWith('en') ? 'en' : 'id'));
function applyStaticText() {
  document.documentElement.lang = getLang();
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll('#langSwitch button').forEach((b) => b.classList.toggle('on', b.dataset.lang === getLang()));
}
document.querySelectorAll('#langSwitch button').forEach((b) => (b.onclick = () => {
  if (!isLang(b.dataset.lang) || b.dataset.lang === getLang()) return;
  setLang(b.dataset.lang); localStorage.setItem('lang', getLang()); applyStaticText(); render();
}));
const partName = (k) => (t(`part.${k}`) === `part.${k}` ? k : t(`part.${k}`)); // unknown part keys are shown as they are
const dateText = (iso) => new Date(iso).toLocaleString(getLang() === 'id' ? 'id-ID' : 'en-GB');

document.querySelectorAll('nav button').forEach((b) => (b.onclick = () => {
  state.tab = b.dataset.tab;
  document.querySelectorAll('nav button').forEach((x) => x.classList.toggle('on', x === b));
  render();
}));

async function render() {
  cfg ||= await api('/api/config');
  applyStaticText();
  document.body.classList.remove('tr-page');
  if (state.tab !== 'child') $('#trackSlot').innerHTML = ''; // the track switch belongs to the practice tab only
  if (state.tab === 'child') return renderChild();
  if (state.tab === 'teacher') return renderTeacher();
  return renderMetrics();
}

// ---------- Child ----------
function showTrackSwitch(track) { const slot = $('#trackSlot'); slot.innerHTML = trackSwitchHtml(track); bindTrackSwitch(slot, pickTrack); } // sits in the same row as the language switch
function pickTrack(k) { state.track = k; localStorage.setItem('track', k); renderChild(); }
function renderChild() {
  if (state.track === 'adult') { // Mode Dewasa lives in adult.js; the child path below is unchanged
    document.body.classList.add('tr-page');
    showTrackSwitch('adult');
    app.innerHTML = '<div id="adult"></div>';
    return mountAdult($('#adult'), cfg, { state, api, playExample, toWav16k, pickMime, qualityHint });
  }
  const L = cfg.letters[state.letter];
  const trace = state.mode === 'trace' || state.mode === 'word'; // both render into #trace
  document.body.classList.add('tr-page');
  const testerCard = `<div class="card">
      <small>${t('child.who')}</small>
      <input id="who" value="${state.who}" placeholder="${t('child.who.placeholder')}" style="width:100%;padding:10px;border:1.5px solid var(--line);border-radius:12px;margin:4px 0 12px">
      <div class="row" id="modes">
        <button class="pill ${state.mode === 'voice' ? 'on' : ''}" data-m="voice">${t('mode.voice')}</button>
        <button class="pill ${state.mode === 'writing' ? 'on' : ''}" data-m="writing">${t('mode.writing')}</button>
        <button class="pill ${state.mode === 'trace' ? 'on' : ''}" data-m="trace">${t('mode.trace')}</button>
        <button class="pill ${state.mode === 'word' ? 'on' : ''}" data-m="word">${t('mode.word')}</button>
      </div>
    </div>`;
  const note = `<div class="warn" style="margin-top:12px">${t('note.prototype')} <br>${t('note.judges', { writing: `<b>${cfg.writingJudges.join(' + ')}</b>`, voice: `<b>${cfg.voiceJudges.join(' + ') || 'none'}</b>` })}${cfg.voiceJudges.length ? '' : t('note.novoice')}.
      ${cfg.writingJudges.includes('gemini-image') ? '' : `<br><b style="color:var(--red)">${t('note.aioff')}</b>`}</div>`;
  showTrackSwitch('child');
  app.innerHTML = testerCard + (trace ? '<div id="trace"></div>' : `<main class="tr-shell">
      ${headerHtml(t(`hdr.sub.${state.mode}`), t(`mode.${state.mode}`))}
      <div id="body" style="width:100%;display:flex;flex-direction:column;align-items:center"></div>
      ${letterCardHtml(cfg, state.letter)}
      ${pickerHtml(cfg, state.letter, new Set(), false)}
    </main>`) + note;
  $('#who').onchange = (e) => { state.who = e.target.value.trim(); localStorage.setItem('who', state.who); };
  $('#modes').onclick = (e) => { if (e.target.dataset.m) { state.mode = e.target.dataset.m; renderChild(); } };
  if (trace) return (state.mode === 'word' ? mountWord : mountTrace)($('#trace'), cfg, { state, api, playExample, rerender: renderChild });
  $('#trLetters').onclick = (e) => { const k = e.target.closest('[data-l]')?.dataset.l; if (k) { state.letter = k; renderChild(); playExample(k); } }; // tapping a letter plays its sound
  (state.mode === 'voice' ? voiceUI : writingUI)($('#body'), L);
}

function showResult(box, r) {
  box.innerHTML = `<div class="res ${r.verdict}">${t(`verdict.${r.verdict}`)}<br><span style="font-weight:400">${tm(r.hint)}</span></div>
    <small>${t('result.noscore')}</small>`;
}

// ----- voice -----
function pickMime() {
  return ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

// Decode whatever the browser recorded, resample to 16 kHz mono (report 7.3), and measure quality (report 7.1 step 3).
async function toWav16k(blob) {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const buf = await ac.decodeAudioData(await blob.arrayBuffer());
  ac.close();
  const off = new OfflineAudioContext(1, Math.max(1, Math.ceil(buf.duration * 16000)), 16000);
  const src = off.createBufferSource();
  src.buffer = buf;
  src.connect(off.destination);
  src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  let sum = 0, peak = 0, clipped = 0;
  for (const s of pcm) { sum += s * s; const a = Math.abs(s); if (a > peak) peak = a; if (a > 0.98) clipped++; }
  const quality = { rms: Math.sqrt(sum / pcm.length), peak, clipRatio: clipped / pcm.length, seconds: pcm.length / 16000 };
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVEfmt '); out.setUint32(16, 16, true);
  out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, 16000, true); out.setUint32(28, 32000, true);
  out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, pcm.length * 2, true);
  pcm.forEach((s, i) => out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, s)) * 0x7fff, true));
  return { wav: new Uint8Array(out.buffer), quality };
}

function qualityHint(q) {
  if (q.seconds < 0.3 || q.rms < 0.003) return t('voice.q.silent');
  if (q.rms < 0.01) return t('voice.q.quiet');
  if (q.clipRatio > 0.01) return t('voice.q.clipped');
  return '';
}

// Example sound: a real teacher/qari clip at public/examples/<letter>.mp3 wins (report ch. 10 rule 5).
// Fallback is browser TTS, only so the flow can be tried. TTS Arabic is NOT a valid reference for makhraj.
async function playExample(letter, note, opts = {}) {
  const say = (text) => { if (note) note.textContent = text; };
  const url = `/examples/${letter}.mp3`;
  if ((await track(() => fetch(url, { method: 'HEAD' }))).ok) { say(t('example.teacher')); new Audio(url).play(); return; }
  const fam = opts.noFamily ? '' : await familyUrl(state.who, letter); // a family voice replaces the machine voice, never a teacher clip
  if (fam) { say(t('example.family')); new Audio(fam).play(); return; }
  say(t('example.tts', { letter }));
  if (!window.speechSynthesis) { say(t('example.nottts')); return; }
  const u = new SpeechSynthesisUtterance(letter === 'alif' ? 'أَ' : cfg.letters[letter].ar + 'َ');
  u.lang = 'ar-SA'; u.rate = 0.6;
  speechSynthesis.cancel(); speechSynthesis.speak(u);
}

function voiceUI(box, L) {
  box.innerHTML = `<div class="tr-wrap" style="display:flex;align-items:center;justify-content:center">
      <div class="tr-grid"></div><div class="tr-big">${L.ar}</div>
      <div class="tr-float"><button class="chip" id="example" title="${t('btn.sound.title')}">${ICON.sound}<span>${t('btn.sound')}</span></button><span></span></div>
      <canvas id="wave" class="hide" style="inset:auto 12px 12px 12px;width:auto;height:48px;border-radius:12px"></canvas>
    </div>
    <div class="tr-status">${t('voice.say', { say: `<b>${L.say}</b>` })}</div>
    <small id="exnote" class="tr-note"></small>
    <div id="level" class="tr-note hide"></div>
    <button class="tr-btn" id="rec">${t('voice.rec')}</button>
    <div id="play" class="hide" style="margin-top:12px"><small>${t('voice.yours')}</small><audio controls id="mine"></audio></div>
    <div id="out" style="width:100%;max-width:360px"></div>`;
  const btn = $('#rec'), out = $('#out');

  $('#example').onclick = () => playExample(state.letter, $('#exnote'));
  let rec, chunks, timer, stream, stopMeter;

  // Live input meter so the user can see the voice is coming in (waveform + status text).
  function startMeter(mediaStream) {
    const ac = new (window.AudioContext || window.webkitAudioContext)();
    const an = ac.createAnalyser();
    an.fftSize = 1024;
    ac.createMediaStreamSource(mediaStream).connect(an);
    const wave = $('#wave'), lvl = $('#level'), g = wave.getContext('2d');
    wave.classList.remove('hide'); lvl.classList.remove('hide');
    wave.width = wave.clientWidth * devicePixelRatio; wave.height = wave.clientHeight * devicePixelRatio;
    const data = new Uint8Array(an.fftSize);
    let raf, loud = 0;
    const tick = () => {
      an.getByteTimeDomainData(data);
      g.fillStyle = '#F3F3F4'; g.fillRect(0, 0, wave.width, wave.height);
      g.strokeStyle = '#E30613'; g.lineWidth = 2 * devicePixelRatio; g.beginPath();
      let peak = 0;
      data.forEach((v, i) => {
        const y = (v / 255) * wave.height;
        peak = Math.max(peak, Math.abs(v - 128) / 128);
        i ? g.lineTo((i / data.length) * wave.width, y) : g.moveTo(0, y);
      });
      g.stroke();
      loud = peak > 0.02 ? 15 : Math.max(0, loud - 1); // hold "voice" status ~0.25 s after the last sound
      lvl.textContent = t(loud ? 'voice.hearing' : 'voice.nosound');
      lvl.style.color = loud ? '#1a7f37' : '#5B5B60';
      raf = requestAnimationFrame(tick);
    };
    tick();
    return () => { cancelAnimationFrame(raf); ac.close(); wave.classList.add('hide'); lvl.classList.add('hide'); };
  }
  btn.onclick = async () => {
    if (rec && rec.state === 'recording') return rec.stop();
    if (!navigator.mediaDevices?.getUserMedia) { out.innerHTML = `<div class="res try_again">${t('voice.needhttps')}</div>`; return; }
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch { out.innerHTML = `<div class="res not_sure">${t('voice.denied')}</div>`; return; }
    const mime = pickMime();
    rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    chunks = [];
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearTimeout(timer);
      stopMeter?.();
      stream.getTracks().forEach((t) => t.stop());
      btn.textContent = t('voice.rec'); btn.disabled = true;
      out.innerHTML = `<small>${t('voice.listening')}</small>`;
      try {
        const { wav, quality } = await toWav16k(new Blob(chunks, { type: rec.mimeType }));
        // Playback of exactly what the judge receives (16 kHz WAV), also when quality fails.
        const mine = $('#mine');
        if (mine.src) URL.revokeObjectURL(mine.src);
        mine.src = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
        $('#play').classList.remove('hide');
        const bad = qualityHint(quality);
        if (bad) { out.innerHTML = `<div class="res try_again">Coba lagi<br><span style="font-weight:400">${bad}</span></div>`; return; }
        let bin = ''; wav.forEach((b) => (bin += String.fromCharCode(b)));
        const r = await api('/api/attempt', { kind: 'voice', letter: state.letter, who: state.who, device: navigator.userAgent, wav: btoa(bin), quality });
        if (r.error) throw new Error(r.error);
        showResult(out, r);
      } catch (e) { out.innerHTML = `<div class="res try_again">${t('voice.failed', { err: e.message })}</div>`; }
      finally { btn.disabled = false; }
    };
    rec.start();
    stopMeter = startMeter(stream);
    btn.textContent = t('voice.stop');
    out.innerHTML = `<small>${t('voice.recording', { mime: mime || 'default' })}</small>`;
    timer = setTimeout(() => rec.state === 'recording' && rec.stop(), 5000); // max 5 s (report 7.3)
  };
}

// ----- writing -----
function writingUI(box, L) {
  box.innerHTML = `<div class="tr-wrap over"><div class="tr-grid"></div><canvas id="cv"></canvas>
      <div class="tr-float"><span></span><span><button class="chip" id="exbtn" title="${t('btn.demo.title')}">${ICON.play}<span>${t('btn.demo')}</span></button><button class="chip" id="clear" title="${t('btn.reset.title')}">${ICON.reset}<span>${t('btn.reset')}</span></button></span></div></div>
    <div id="exbox" class="hide tr-ex"></div>
    <div class="tr-status">${t('writing.write', { letter: `<b>${state.letter}</b>` })}</div>
    <button class="tr-btn" id="send">${t('writing.done')}</button>
    <div id="out" style="width:100%;max-width:360px"></div>`;
  // Example: replays the stroke-order animation every time the button is pressed.
  $('#exbtn').onclick = () => {
    const ex = $('#exbox');
    ex.innerHTML = `${exampleSvg(state.letter)}<div class="muted" style="text-align:center;margin-top:6px">${t(`tip.${state.letter}`)}<br><small>${t('writing.example.note')}</small></div>`;
    ex.classList.remove('hide');
  };
  const cv = $('#cv'), ctx = cv.getContext('2d');
  const size = cv.clientWidth * devicePixelRatio;
  cv.width = cv.height = size;
  const s = devicePixelRatio;
  let strokes = [], cur = null;
  const redraw = () => {
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size); // white background: the PNG goes to the AI
    ctx.lineWidth = size * 0.058; ctx.lineCap = ctx.lineJoin = 'round'; ctx.strokeStyle = '#141414';
    for (const st of strokes) {
      ctx.beginPath();
      st.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x * s, y * s) : ctx.moveTo(x * s, y * s)));
      if (st.pts.length === 1) ctx.lineTo(st.pts[0][0] * s + 0.1, st.pts[0][1] * s);
      ctx.stroke();
    }
  };
  redraw();
  const pos = (e) => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, Math.round(performance.now())]; };
  cv.onpointerdown = (e) => { cv.setPointerCapture(e.pointerId); cur = { pts: [pos(e)] }; strokes.push(cur); redraw(); };
  cv.onpointermove = (e) => { if (cur) { cur.pts.push(pos(e)); redraw(); } };
  cv.onpointerup = cv.onpointercancel = () => { cur = null; };
  $('#clear').onclick = () => { strokes = []; redraw(); $('#out').innerHTML = ''; };
  $('#send').onclick = async () => {
    const out = $('#out');
    out.innerHTML = `<small class="tr-note" style="margin:10px auto">${t('writing.checking')}</small>`;
    // Coordinates are CSS pixels on a square canvas; rules.js only needs relative geometry.
    const r = await api('/api/attempt', { kind: 'writing', letter: state.letter, who: state.who, device: navigator.userAgent, strokes, png: cv.toDataURL('image/png') });
    if (r.error) { out.innerHTML = `<div class="res try_again">${r.error}</div>`; return; }
    showResult(out, r);
  };
}

// ---------- Teacher ----------
// Score is for teachers and parents only; the child screen never shows it. Uncalibrated AI opinion until Metrik shows it tracks teacher labels.
function coachBlock(a) {
  const c = a.coach;
  if (!c) return `<div class="warn" style="margin:6px 0">${t(a.judge === 'none' || a.judge === 'rules' ? 'coach.none' : 'coach.pending')}</div>`;
  if (c.error) return `<div class="warn" style="margin:6px 0">${t('coach.failed', { e: c.error })}</div>`;
  const parts = Object.entries(c.parts).map(([k, v]) => `${partName(k)} ${v}`).join(' · ');
  const source = t(`coach.source.${c.source}`) === `coach.source.${c.source}` ? c.source : t(`coach.source.${c.source}`);
  const comment = typeof c.comment === 'object' ? traceCommentText(c.comment, getLang()) : c.comment;
  return `<div class="warn" style="margin:6px 0"><b style="font-size:20px">${c.score}/10</b> <small>(${source}; ${t('coach.uncalibrated')})</small><br>${parts}<br>${c.flaws?.length ? `${t('coach.flaws', { f: c.flaws.join('; ') })}<br>` : ''}${t(c.source === 'trace' ? 'coach.note' : 'coach.note.ai')}: "${comment}"${c.tokens ? `<br><small>${t('teacher.tokens', { n: c.tokens })}</small>` : ''}</div>`;
}
async function renderTeacher() {
  const all = (await api('/api/attempts')).reverse();
  app.innerHTML = `<div class="card"><b>${t('teacher.title')}</b><br><small>${t('teacher.pending', { n: all.filter((a) => !a.label).length, total: all.length })}</small></div>
    <div class="card" style="position:sticky;top:0;z-index:5;display:flex;gap:12px;align-items:center;justify-content:space-between">
      <label><input type="checkbox" id="selAll"> ${t('teacher.selectall')}</label>
      <button class="pill" id="delSel" disabled style="color:var(--red);border-color:var(--red)">${t('teacher.deletesel', { n: 0 })}</button>
    </div>` +
    all.map((a) => `<div class="card" data-id="${a.id}">
      <input type="checkbox" data-sel style="width:20px;height:20px;vertical-align:middle">
      <b>${a.word ? `${a.word.ar} ${a.word.id}` : `${cfg.letters[a.letter].ar} ${a.letter}`}</b> <small>${t(`teacher.kind.${a.kind}`)}${a.track === 'adult' ? ` · ${t('teacher.track.adult')} ${a.pair || a.harakat || ''}${a.context ? ` · ${a.context}` : ''}` : ''} · ${a.who || '-'} · ${dateText(a.at)}</small>
      ${a.kind === 'voice' ? `<audio controls src="/data/audio/${a.id}.wav"></audio>` : `<img class="att" src="/data/img/${a.id}.png">`}
      <div class="row" style="margin-top:8px">
        ${['correct', 'almost', 'wrong'].map((k) => `<button class="pill ${a.label === k ? 'on' : ''}" data-label="${k}">${t(`label.${k}`)}</button>`).join('')}
        <button class="pill" data-del style="color:var(--red);border-color:var(--red)">${t('teacher.delete')}</button>
        ${a.track === 'adult' && a.kind === 'voice' ? `<button class="pill" data-rejudge>${t('teacher.rejudge')}</button>` : ''}
      </div>
      <div class="muted" data-aibox>${coachBlock(a)}${t('teacher.ai')}: <b>${a.verdict}</b> · ${a.judge}<br>${t('teacher.childmsg', { m: tm(a.hint) })}<br>${t('teacher.reasons', { r: a.reasons?.join(', ') || '-' })}${a.rejudge ? `<br>${t('teacher.rejudge.result', { v: a.rejudge.verdict, same: `@teacher.rejudge.${a.rejudge.verdict === a.verdict ? 'same' : 'diff'}` })}` : ''}
        ${(a.judges || []).map((j) => `<br>${j.id}: <b>${j.verdict}</b> (${j.ms} ms${j.tokens ? `, ${t('teacher.tokens', { n: j.tokens })}` : ''})${j.raw?.heard ? ` · ${t('teacher.heard', { h: j.raw.heard })}` : ''}`).join('')}</div>
    </div>`).join('');
  const boxes = () => [...app.querySelectorAll('[data-sel]')];
  const refreshBulk = () => {
    const n = boxes().filter((c) => c.checked).length;
    $('#delSel').textContent = t('teacher.deletesel', { n });
    $('#delSel').disabled = !n;
    $('#selAll').checked = n > 0 && n === boxes().length;
  };
  app.onchange = (e) => {
    if (e.target.id === 'selAll') boxes().forEach((c) => (c.checked = e.target.checked));
    if (e.target.id === 'selAll' || e.target.dataset.sel !== undefined) refreshBulk();
  };
  $('#delSel').onclick = async () => {
    const ids = boxes().filter((c) => c.checked).map((c) => c.closest('[data-id]').dataset.id);
    if (!ids.length || !confirm(t('teacher.confirm.many', { n: ids.length }))) return;
    const r = await api('/api/delete', { ids });
    if (r.error) return alert(r.error);
    renderTeacher();
  };
  app.onclick = async (e) => {
    const card = e.target.closest('[data-id]');
    if (!card) return;
    if (e.target.dataset.del !== undefined) {
      if (!confirm(t('teacher.confirm.one'))) return;
      const r = await api('/api/delete', { id: card.dataset.id });
      if (r.error) return alert(r.error);
      card.remove();
      return;
    }
    if (e.target.dataset.rejudge !== undefined) {
      const r = await api('/api/rejudge', { id: card.dataset.id });
      if (r.error) return alert(r.error);
      return renderTeacher();
    }
    if (e.target.dataset.label) {
      await api('/api/label', { id: card.dataset.id, label: e.target.dataset.label });
      card.querySelectorAll('[data-label]').forEach((b) => b.classList.toggle('on', b === e.target));
    }
  };
}

// ---------- Metrics ----------
async function renderMetrics() {
  const every = await api('/api/attempts'), events = await api('/api/events').catch(() => []);
  const all = every.filter((a) => a.track !== 'adult'); // the child track keeps its own numbers
  const rows = (list) => {
    const lab = list.filter((a) => a.label);
    const passes = lab.filter((a) => a.verdict === 'pass');
    const falseAccept = passes.filter((a) => a.label === 'wrong');
    const agree = lab.filter((a) => (a.verdict === 'pass' && a.label === 'correct') || (a.verdict === 'almost' && a.label === 'almost')
      || (a.verdict === 'not_sure') || (a.verdict === 'try_again')).length;
    const ms = list.map((a) => a.ms).sort((x, y) => x - y);
    const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '-');
    return { n: list.length, lab: lab.length, fa: `${falseAccept.length}/${passes.length} (${pct(falseAccept.length, passes.length)})`,
      ns: pct(list.filter((a) => a.verdict === 'not_sure').length, list.length), agree: pct(agree, lab.length), ms: ms.length ? ms[Math.floor(ms.length / 2)] : '-' };
  };
  const line = (name, list) => { const r = rows(list); return `<tr><td>${name}</td><td>${r.n}</td><td>${r.lab}</td><td>${r.fa}</td><td>${r.ns}</td><td>${r.agree}</td><td>${r.ms}</td></tr>`; };
  const confusion = ['pass', 'almost', 'not_sure', 'try_again'].map((v) => `<tr><td>${v}</td>${['correct', 'almost', 'wrong'].map((l) => `<td>${all.filter((a) => a.verdict === v && a.label === l).length}</td>`).join('')}</tr>`).join('');
  app.innerHTML = `<div class="card"><b>${t('metrics.title')}</b><br><small>${t('metrics.help')}</small>
    <table><tr><th></th><th>${t('metrics.col.total')}</th><th>${t('metrics.col.reviewed')}</th><th>False accept</th><th>Not sure</th><th>Agree</th><th>ms</th></tr>
    ${line(t('metrics.row.voice'), all.filter((a) => a.kind === 'voice'))}
    ${[...new Set(all.flatMap((a) => (a.judges || []).map((j) => j.id)))].map((id) => line(t('metrics.row.voicejudge', { id }),
      all.filter((a) => a.judges?.some((j) => j.id === id)).map((a) => ({ ...a, ...a.judges.find((j) => j.id === id) })))).join('')}
    ${line(t('metrics.row.writing'), all.filter((a) => a.kind === 'writing'))}
    ${line(t('metrics.row.trace'), all.filter((a) => a.kind === 'trace'))}
    ${line(t('metrics.row.word'), all.filter((a) => a.kind === 'word'))}
    ${Object.keys(cfg.letters).map((k) => line(k, all.filter((a) => a.kind !== 'trace' && a.letter === k))).join('')}</table></div>
    <div class="card"><b>${t('metrics.confusion')}</b><table><tr><th>${t('metrics.confusion.corner')}</th><th>${t('label.correct')}</th><th>${t('label.almost')}</th><th>${t('label.wrong')}</th></tr>${confusion}</table></div>
    <div class="card"><b>${t('metrics.score.title')}</b><br><small>${t('metrics.score.help')}</small>
      <table><tr><th>${t('metrics.score.label')}</th><th>${t('metrics.score.count')}</th><th>${t('metrics.score.avg')}</th></tr>${['correct', 'almost', 'wrong'].map((k) => {
        const sc = all.filter((a) => a.label === k && a.coach?.score != null).map((a) => a.coach.score);
        return `<tr><td>${t(`label.${k}`)}</td><td>${sc.length}</td><td>${sc.length ? (sc.reduce((x, y) => x + y, 0) / sc.length).toFixed(1) : '-'}</td></tr>`;
      }).join('')}</table></div>
    ${adultMetrics(every.filter((a) => a.track === 'adult' && a.kind === 'voice'))}
    ${usageCard(events, every.filter((a) => a.track === 'adult'))}
    <div class="card"><a href="/api/attempts" target="_blank">${t('metrics.download')}</a></div>`;
}

// Adult usage signals (spec section 7): the data that answers "do adults need and want to learn this?". Screen events + attempts; murajaah self-ratings stay on the device.
function usageCard(events, rows) {
  const u = usageSignals(events, rows);
  return `<div class="card"><b>${t('usage.title')}</b>${events.length || rows.length ? `<table>
    <tr><td>${t('usage.sessions')}</td><td>${u.sessions}</td></tr><tr><td>${t('usage.days')}</td><td>${u.activeDays}</td></tr><tr><td>${t('usage.perday')}</td><td>${u.perDay.toFixed(1)}</td></tr>
    <tr><td>${t('usage.mission')}</td><td>${u.missionDays}</td></tr><tr><td>${t('usage.longest')}</td><td>${u.longestStreak}</td></tr>
    <tr><th colspan="2">${t('usage.stops')}</th></tr>${Object.entries(u.stops).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<tr><td>${k}</td><td>${n}</td></tr>`).join('')}</table>` : `<br><small>${t('usage.none')}</small>`}</div>`;
}

// Adult track: one row per letter pair, then per letter. Numbers mean nothing until a teacher has labelled attempts (Teacher tab).
function adultMetrics(list) {
  const pct = (n, d) => (d ? `${Math.round((100 * n) / d)}%` : '-');
  const row = (name, l, sub) => {
    const s = voiceStats(l);
    return `<tr${sub ? ' style="color:#78716c"' : ''}><td>${sub ? '&nbsp;&nbsp;' : ''}${name}</td><td>${s.n}</td><td>${s.labelled}</td><td>${s.falseAccept}/${s.passes} (${pct(s.falseAccept, s.passes)})</td><td>${s.falseReject}/${s.correct} (${pct(s.falseReject, s.correct)})</td><td>${pct(s.notSure, s.n)}</td><td>${pct(s.agree, s.labelled)}</td><td>${s.rejudged ? `${s.inconsistent}/${s.rejudged}` : '-'}</td><td>${s.ms ?? '-'}</td><td>${s.tokens ?? '-'}</td></tr>`;
  };
  const hk = list.filter((a) => a.harakat);
  const body = list.length ? PAIRS.map((p) => row(p.letters.map((k) => cfg.letters[k].ar).join(' / '), list.filter((a) => a.pair === p.id), false)
    + p.letters.map((k) => row(k, list.filter((a) => a.pair === p.id && a.letter === k), true)).join('')).join('')
    + HARAKAT.map((h) => row(t(`harakat.name.${h}`), hk.filter((a) => a.harakat === h), false)
      + [...new Set(hk.filter((a) => a.harakat === h).map((a) => a.letter))].map((k) => row(k, hk.filter((a) => a.harakat === h && a.letter === k), true)).join('')).join('')
    + row(t('placement.title'), list.filter((a) => a.context === 'placement'), false) : '';
  return `<div class="card"><b>${t('metrics.adult.title')}</b><br><small>${t('metrics.adult.help')}</small>
    ${list.length ? `<table><tr><th></th><th>${t('metrics.col.total')}</th><th>${t('metrics.col.reviewed')}</th><th>False accept</th><th>${t('metrics.col.fr')}</th><th>Not sure</th><th>Agree</th><th>${t('metrics.col.recheck')}</th><th>ms</th><th>${t('metrics.col.tokens')}</th></tr>${body}</table><small>${t('metrics.adult.cost')}</small>` : `<br><small>${t('metrics.adult.empty')}</small>`}</div>`;
}

render();
