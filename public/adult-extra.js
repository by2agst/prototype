// Mode Dewasa phase 3-4 screens: Murajaah Juz Amma, Rekam & Bandingkan, weekly report + share + certificate.
// env: {root, cfg, ctx, who(), go(fn,...args), back(), setCleanup(fn), ping(screen)}. Recordings stay on this device; nothing here calls a judge.
import { t, getLang } from './i18n.js';
import { PAIRS } from './pairs.js';
import { SURAHS, ayatKey, surahOf, surahStatus, hiddenText, latestFor, readLog, appendLog } from './surah.js';
import { HIDE_LEVELS } from './tolerances.js';
import { createRecorder } from './recorder.js';
import { putClip, getClip, delClip, recKey } from './audiostore.js';
import { weeklyReport, stagesPassed, STAGES, reportText, whatsappUrl, reminderText, drawCertificate } from './report.js';
import { currentName } from './profiles.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const tr = (o) => (getLang() === 'en' ? o.en : o.id);
const SELF = ['fluent', 'halting', 'no'];

export function mountExtras(env) {
  const { root, cfg, ctx } = env, who = () => env.who();
  const letterKeys = Object.keys(cfg.letters);

  // sound for an item: teacher file if present, else machine voice (TTS) with the same badge rule as the rest of the adult mode
  const exampleUrl = (item) => (item.startsWith('ayat:') ? `/examples/ayat/${item.slice(5).replace(':', '-')}.mp3` : `/examples/${item.slice(7)}.mp3`);
  const itemText = (item) => {
    if (item.startsWith('letter:')) { const k = item.slice(7); return k === 'alif' ? 'أَ' : `${cfg.letters[k].ar}َ`; }
    const [id, n] = item.slice(5).split(':'); return surahOf(id).ayat[n - 1].ar;
  };
  async function playExample(item, note, onEnd) {
    const url = exampleUrl(item);
    try { if ((await fetch(url, { method: 'HEAD' })).ok) { note.textContent = t('example.teacher'); const a = new Audio(url); a.onended = onEnd || null; a.play(); return; } } catch { /* fall through */ }
    note.textContent = t('mur.tts.note', { file: url.replace('/examples/', '') });
    if (!window.speechSynthesis) { note.textContent = t('example.nottts'); onEnd?.(); return; }
    const u = new SpeechSynthesisUtterance(itemText(item)); u.lang = 'ar-SA'; u.rate = 0.6; u.onend = onEnd || null;
    speechSynthesis.cancel(); speechSynthesis.speak(u);
  }
  const stopSpeech = () => window.speechSynthesis?.cancel();

  // ---------- Murajaah: list of 6 surahs ----------
  function murajaahHome() {
    env.ping('murajaah');
    const log = readLog(who());
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>${t('mur.title')}</span> <span class="badge red">${SURAHS.length}</span></h1><p>${t('mur.sub')}</p></div><button class="chip" id="exBack">${t('adult.back')}</button></header>
      <div class="ad-card"><small>${t('mur.draft.note')}</small> <span class="ad-draft">${t('adult.draft')}</span></div>
      <div class="ad-pairs" id="exList">${SURAHS.map((s) => { const st = surahStatus(log, s), done = s.ayat.filter((_, i) => latestFor(log, ayatKey(s.id, i + 1))).length;
        return `<button class="ad-pair ${st === 'hafal' ? 'steady' : st === 'learning' ? 'trying' : ''}" data-s="${s.id}"><b>${s.name}</b><small>${t(`mur.status.${st}`)} · ${t('mur.progress', { done, total: s.ayat.length })}</small></button>`; }).join('')}</div>
      <small class="tr-note">${t('mur.self.note')}</small></main>`;
    $('#exBack', root).onclick = () => env.back();
    $('#exList', root).onclick = (e) => { const s = e.target.closest('[data-s]')?.dataset.s; if (s) env.go(surahPage, Number(s)); };
  }
  function surahPage(id) {
    env.ping('surah');
    const s = surahOf(id), log = readLog(who());
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>${s.name}</span></h1><p>${t(`mur.status.${surahStatus(log, s)}`)}</p></div><button class="chip" id="exBack">${t('adult.back')}</button></header>
      <ul class="ad-list" id="exAyat" style="list-style:none;padding:0">${s.ayat.map((a, i) => { const last = latestFor(log, ayatKey(s.id, i + 1));
        return `<li><button class="ad-pair ${last?.self === 'fluent' ? 'steady' : last ? 'trying' : ''}" data-n="${i + 1}" style="width:100%;text-align:right"><span dir="rtl" class="ad-ar">${esc(a.ar)}</span><small>${i + 1}. ${last ? t(`mur.self.${last.self}`) : t('adult.status.new')}</small></button></li>`; }).join('')}</ul></main>`;
    $('#exBack', root).onclick = () => env.go(murajaahHome);
    $('#exAyat', root).onclick = (e) => { const n = e.target.closest('[data-n]')?.dataset.n; if (n) env.go(ayatDrill, id, Number(n)); };
  }
  function ayatDrill(id, n, levelArg) {
    env.ping('ayat');
    const s = surahOf(id), a = s.ayat[n - 1], key = ayatKey(id, n), item = `ayat:${key}`, last = latestFor(readLog(who()), key);
    const level = levelArg ?? Math.min(HIDE_LEVELS - 1, last?.self === 'fluent' ? (last.level + 1) % HIDE_LEVELS : 0);
    let peeked = false, mine = null;
    const nextN = n < s.ayat.length ? n + 1 : null;
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>${s.name}</span> <span class="badge red">${n}/${s.ayat.length}</span></h1><p>${t('mur.step')}</p></div><button class="chip" id="exBack">${t('adult.back')}</button></header>
      <div class="row" id="exLevels" style="margin-bottom:8px">${[0, 1, 2].map((l) => `<button class="pill ${l === level ? 'on' : ''}" data-l="${l}">${t(`mur.level.${l}`)}</button>`).join('')}</div>
      <div class="ad-card"><div id="exText" dir="rtl" class="ad-big" style="font-size:30px;text-align:center;min-height:48px;font-family:'Noto Naskh Arabic','Amiri',serif">${esc(hiddenText(a.ar, level))}</div>
        <p class="ad-p" id="exTrl" style="text-align:center">${level === 0 ? `${esc(a.tr)}<br>` : ''}${esc(tr(a))} <span class="ad-draft">${t('adult.draft')}</span></p>
        ${level > 0 ? `<button class="lnk" id="exPeek">${t('mur.peek')}</button>` : ''}</div>
      <div class="row" style="align-items:center"><button class="chip" id="exEx">${t('btn.sound')}</button><span class="ad-draft hide" id="exTts">${t('adult.tts.badge')}</span></div>
      <small id="exNote" class="tr-note"></small>
      <button class="tr-btn" id="exRec">${t('adult.rec')}</button>
      <div id="exMineBox" class="hide" style="margin-top:10px;width:100%;max-width:360px"><small>${t('voice.yours')}</small><audio controls id="exMine" style="width:100%;height:44px"></audio>
        <b style="display:block;margin:8px 0 4px">${t('mur.self.q')}</b><div class="row" id="exSelf">${SELF.map((x) => `<button class="pill" data-v="${x}">${t(`mur.self.${x}`)}</button>`).join('')}</div>
        <small class="tr-note">${t('mur.self.note')}</small></div>
      <div id="exOut" style="width:100%;max-width:360px"></div></main>`;
    fetch(exampleUrl(item), { method: 'HEAD' }).then((r) => r.ok || Promise.reject()).catch(() => $('#exTts', root)?.classList.remove('hide'));
    const out = (h) => { $('#exOut', root).innerHTML = h; };
    const R = createRecorder(ctx, {
      maxMs: 20000, onState: (on) => { $('#exRec', root).textContent = t(on ? 'adult.stop' : 'adult.rec'); },
      onDone: ({ blob }) => { const m = $('#exMine', root); if (m.src) URL.revokeObjectURL(m.src); m.src = URL.createObjectURL(blob); $('#exMineBox', root).classList.remove('hide'); },
      onError: (kind) => out(`<div class="res not_sure">${t(kind === 'denied' ? 'adult.denied' : kind === 'needhttps' ? 'voice.needhttps' : 'voice.failed', { err: '' })}</div>`),
    });
    env.setCleanup(() => { R.cleanup(); stopSpeech(); });
    $('#exRec', root).onclick = () => R.toggle();
    $('#exEx', root).onclick = () => playExample(item, $('#exNote', root));
    $('#exBack', root).onclick = () => env.go(surahPage, id);
    $('#exLevels', root).onclick = (e) => { const l = e.target.dataset.l; if (l !== undefined) env.go(ayatDrill, id, n, Number(l)); };
    const peek = $('#exPeek', root);
    if (peek) peek.onclick = () => { peeked = true; $('#exText', root).textContent = a.ar; peek.classList.add('hide'); };
    $('#exSelf', root).onclick = (e) => {
      const v = e.target.dataset.v; if (!v) return;
      appendLog(who(), { key, self: v, level: peeked ? 0 : level, peek: peeked }); // a peeked recitation counts as level 0: no cheating towards "hafal"
      out(`<div class="res ${v === 'fluent' ? 'pass' : v === 'halting' ? 'almost' : 'not_sure'}">${t('mur.saved')}</div>
        <button class="tr-btn" id="exNext" style="margin-top:8px">${nextN ? t('adult.next', { letter: nextN }) : t('mur.finish')}</button>`);
      $('#exNext', root).onclick = () => (nextN ? env.go(ayatDrill, id, nextN) : env.go(surahPage, id));
    };
  }

  // ---------- Rekam & Bandingkan ----------
  async function compare(itemArg) {
    env.ping('compare');
    const item = itemArg || `letter:${letterKeys[0]}`, clip = await getClip(recKey(who(), item)).catch(() => null);
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>${t('cmp.title')}</span></h1><p>${t('cmp.sub')}</p></div><button class="chip" id="exBack">${t('adult.back')}</button></header>
      <select id="exItem" class="ad-input" style="margin-bottom:10px"><optgroup label="${t('cmp.letters')}">${letterKeys.map((k) => `<option value="letter:${k}" ${item === `letter:${k}` ? 'selected' : ''}>${cfg.letters[k].ar} · ${k}</option>`).join('')}</optgroup>
        ${SURAHS.map((s) => `<optgroup label="${s.name}">${s.ayat.map((a, i) => `<option value="ayat:${s.id}:${i + 1}" ${item === `ayat:${s.id}:${i + 1}` ? 'selected' : ''}>${i + 1}. ${esc(a.tr.slice(0, 40))}</option>`).join('')}</optgroup>`).join('')}</select>
      <div class="ad-card"><div dir="rtl" class="ad-big" style="font-size:28px;text-align:center;font-family:'Noto Naskh Arabic','Amiri',serif">${esc(itemText(item))}</div></div>
      <div class="row" style="align-items:center"><button class="chip" id="exEx">${t('cmp.play.example')}</button><span class="ad-draft hide" id="exTts">${t('adult.tts.badge')}</span></div>
      <small id="exNote" class="tr-note"></small>
      <button class="tr-btn" id="exRec">${t('adult.rec')}</button>
      <div id="exBox" class="${clip ? '' : 'hide'}" style="margin-top:10px;width:100%;max-width:360px">
        <small>${t('cmp.wave.mine')}</small><canvas id="exWaveMine" width="320" height="60" style="width:100%;background:#f5f5f4;border-radius:8px"></canvas>
        <small id="exWaveExNote"></small><canvas id="exWaveEx" width="320" height="60" class="hide" style="width:100%;background:#f5f5f4;border-radius:8px"></canvas>
        <div class="row" style="margin-top:8px"><button class="chip" id="exPlayMine">${t('cmp.play.mine')}</button><button class="chip go" id="exBoth">${t('cmp.play.both')}</button><button class="lnk" id="exDel">${t('cmp.delete')}</button></div></div>
      <small class="tr-note">${t('cmp.local.note')}</small></main>`;
    fetch(exampleUrl(item), { method: 'HEAD' }).then((r) => r.ok || Promise.reject()).catch(() => $('#exTts', root)?.classList.remove('hide'));
    let audio = null;
    const wave = async (canvas, arrayBuf) => { // simple peak bars; decodeAudioData handles both our wav and a teacher mp3
      const ac = new (window.AudioContext || window.webkitAudioContext)(), buf = await ac.decodeAudioData(arrayBuf); ac.close();
      const d = buf.getChannelData(0), g = canvas.getContext('2d'), W = canvas.width, H = canvas.height, step = Math.max(1, Math.floor(d.length / W));
      g.clearRect(0, 0, W, H); g.fillStyle = '#d97706';
      for (let x = 0; x < W; x++) { let m = 0; for (let i = x * step; i < Math.min(d.length, (x + 1) * step); i++) m = Math.max(m, Math.abs(d[i])); g.fillRect(x, H / 2 - m * H / 2, 1, Math.max(1, m * H)); }
    };
    const playMine = (onEnd) => { audio?.pause(); audio = new Audio(URL.createObjectURL(clip.blob)); audio.onended = onEnd || null; audio.play(); };
    const drawAll = async () => {
      await wave($('#exWaveMine', root), await clip.blob.arrayBuffer());
      try { const r = await fetch(exampleUrl(item)); if (r.ok && /audio/.test(r.headers.get('content-type') || '')) { await wave($('#exWaveEx', root), await r.arrayBuffer()); $('#exWaveEx', root).classList.remove('hide'); $('#exWaveExNote', root).textContent = t('cmp.wave.example'); } else $('#exWaveExNote', root).textContent = t('cmp.wave.none'); } catch { $('#exWaveExNote', root).textContent = t('cmp.wave.none'); }
    };
    if (clip) drawAll().catch(() => {});
    const R = createRecorder(ctx, {
      maxMs: 20000, onState: (on) => { $('#exRec', root).textContent = t(on ? 'adult.stop' : 'adult.rec'); },
      onDone: async ({ blob }) => { await putClip(recKey(who(), item), blob); env.go(compare, item); },
      onError: () => { $('#exNote', root).textContent = t('adult.denied'); },
    });
    env.setCleanup(() => { R.cleanup(); stopSpeech(); audio?.pause(); });
    $('#exRec', root).onclick = () => R.toggle();
    $('#exEx', root).onclick = () => playExample(item, $('#exNote', root));
    $('#exBack', root).onclick = () => env.back();
    $('#exItem', root).onchange = (e) => env.go(compare, e.target.value);
    const mine = $('#exPlayMine', root);
    if (mine) {
      mine.onclick = () => playMine();
      $('#exBoth', root).onclick = () => playExample(item, $('#exNote', root), () => playMine()); // example first, then my recording, back to back
      $('#exDel', root).onclick = async () => { await delClip(recKey(who(), item)); env.go(compare, item); };
    }
  }

  // ---------- Report, share, certificate, reminder ----------
  async function report() {
    env.ping('report');
    const raw = await ctx.api(`/api/attempts?track=adult&who=${encodeURIComponent(who())}`), rows = Array.isArray(raw) ? raw : [], log = readLog(who());
    const r = weeklyReport({ rows, log, pairs: PAIRS, letterKeys }), name = currentName('adult'), passed = stagesPassed({ rows, log, pairs: PAIRS, letterKeys });
    const text = reportText(r, name, t), remKey = `adult-reminder:${who()}`, rem = JSON.parse(localStorage.getItem(remKey) || '{"time":"19:00"}');
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>${t('report.title')}</span></h1><p>${t('report.sub')}</p></div><button class="chip" id="exBack">${t('adult.back')}</button></header>
      <div class="ad-card"><div class="ad-h">${t('report.week')}</div><ul class="ad-list" id="exStats">
        <li>${t('report.sessions', { n: r.sessions })}</li><li>${t('report.minutes', { n: r.minutes })} <small>(${t('report.estimate')})</small></li>
        <li>${t('report.steady', { n: r.steady })}</li><li>${t('report.almost', { n: r.almost })}</li><li>${t('report.streak', { n: r.streak })}</li><li>${t('report.hafal', { n: r.hafal })}</li></ul>
        <small>${t('report.note')}</small></div>
      <div class="ad-card"><div class="ad-h">${t('report.share')}</div><pre id="exText" style="white-space:pre-wrap;font:inherit;margin:4px 0 8px">${esc(text)}</pre>
        <div class="row"><button class="chip go" id="exWa">${t('report.wa')}</button><button class="chip" id="exCopy">${t('report.copy')}</button></div></div>
      <div class="ad-card"><div class="ad-h">${t('cert.title')} <span class="ad-draft">${t('adult.draft')}</span></div><small>${t('cert.note')}</small>
        <ul class="ad-list" style="list-style:none;padding:0">${STAGES.map((s) => `<li style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px"><span>${t(`cert.stage.${s}`)} · <b>${t(passed[s] ? 'cert.passed' : 'cert.notyet')}</b></span><button class="chip go" data-cert="${s}" ${passed[s] ? '' : 'disabled'}>${t('cert.download')}</button></li>`).join('')}</ul></div>
      <div class="ad-card"><div class="ad-h">${t('remind.title')}</div><small>${t('remind.note')}</small>
        <div class="row" style="margin-top:6px;align-items:center"><input id="exTime" type="time" class="ad-input" style="width:auto" value="${rem.time}"><button class="chip" id="exRemCopy">${t('remind.copy')}</button></div></div>
      <small id="exMsg" class="tr-note"></small></main>`;
    const msg = (k) => { $('#exMsg', root).textContent = t(k); };
    $('#exBack', root).onclick = () => env.back();
    $('#exWa', root).onclick = () => window.open(whatsappUrl(`${text}\n${location.origin}`), '_blank', 'noopener');
    $('#exCopy', root).onclick = async () => { try { await navigator.clipboard.writeText(`${text}\n${location.origin}`); msg('report.copied'); } catch { msg('report.copyfail'); } };
    $('#exTime', root).onchange = (e) => localStorage.setItem(remKey, JSON.stringify({ time: e.target.value })); // saved schedule only; sending is out of scope for the prototype
    $('#exRemCopy', root).onclick = async () => { try { await navigator.clipboard.writeText(reminderText({ time: $('#exTime', root).value }, t)); msg('report.copied'); } catch { msg('report.copyfail'); } };
    root.querySelectorAll('[data-cert]').forEach((b) => { b.onclick = async () => {
      const stage = b.dataset.cert, blob = await drawCertificate(document, { name: name || t('profile.guest'), stageLabel: t(`cert.stage.${stage}`), date: new Date().toLocaleDateString(getLang() === 'en' ? 'en-GB' : 'id-ID', { day: 'numeric', month: 'long', year: 'numeric' }),
        labels: { title: t('cert.canvas.title'), given: t('cert.canvas.given'), passed: t('cert.canvas.passed'), draft: t('cert.canvas.draft') } });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `certificate-${stage}.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }; });
  }

  return { murajaahHome, compare, report };
}
