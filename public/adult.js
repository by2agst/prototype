// Mode Dewasa, phase 1 (spec "new feature.md"): adult home (mission, streak, weekly target, progress) and Tahsin Makhraj (hard letter pairs).
// Same judges as the child Ucapkan mode; different screens and material. Results use four states only; no numeric score is shown here.
import { t } from './i18n.js';
import { PAIRS } from './pairs.js';
import { DECISIONS } from './decisions.js';
import { streak, daysThisWeek, pairStatus, todayMission, lastPractice } from './adult-logic.js';
import { ICON } from './traceui.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const NAME_KEY = 'adult-who', GOAL_KEY = 'adult-goal';

export const trackSwitchHtml = (track) => `<div id="trackSwitch">${['child', 'adult'].map((k) => `<button class="pill ${track === k ? 'on' : ''}" data-track="${k}">${t(`track.${k}`)}</button>`).join('')}</div>`;
export function bindTrackSwitch(root, onPick) { $('#trackSwitch', root).onclick = (e) => { const k = e.target.dataset.track; if (k) onPick(k); }; }

/** cfg: /api/config. ctx: {api, playExample, toWav16k, pickMime, qualityHint}. */
export function mountAdult(root, cfg, ctx) {
  const ar = (k) => cfg.letters[k].ar;
  const pairName = (p) => p.letters.map(ar).join(' / ');
  const pairHtml = (p) => `<span dir="rtl" class="ad-ar">${pairName(p)}</span>`;
  const name = () => (localStorage.getItem(NAME_KEY) || '').trim();
  const who = () => name() || 'tamu'; // guest profile: no form to fill in
  let cleanup = () => {};
  const go = (fn, ...args) => { cleanup(); cleanup = () => {}; return fn(...args); };

  async function home() {
    const raw = await ctx.api(`/api/attempts?track=adult&who=${encodeURIComponent(who())}`);
    const rows = Array.isArray(raw) ? raw : [];
    const m = todayMission(rows, PAIRS), st = streak(rows), wk = daysThisWeek(rows), goal = Number(localStorage.getItem(GOAL_KEY)) || 3, last = lastPractice(rows);
    const lastPair = last && PAIRS.find((p) => p.id === last.pair);
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>Hijaiyah Guide</span> <span class="badge red">${t('track.adult')}</span></h1><p>${t('adult.home.sub')}</p></div></header>
      <div class="ad-card"><label class="ad-h" for="adWho">${t('adult.who')}</label><input id="adWho" class="ad-input" value="${esc(name())}" placeholder="${t('adult.who.placeholder')}"></div>
      <div class="ad-card"><div class="ad-h">${t('adult.mission.title')}</div>
        <div class="ad-big">${t('adult.mission.text', { pair: pairHtml(m.pair) })}</div>
        <div class="ad-bar"><i style="width:${Math.min(100, Math.round((100 * m.done) / m.target))}%"></i></div>
        <small>${t('adult.mission.progress', { done: m.done, target: m.target })}${m.complete ? ` · ${t('adult.mission.done')}` : ''}</small>
        <button class="tr-btn" data-pair="${m.pair.id}" style="margin-top:10px">${t(m.complete ? 'adult.mission.more' : 'adult.mission.start')}</button></div>
      <div class="ad-two">
        <div class="ad-card"><div class="ad-h">${t('adult.streak.title')}</div><div class="ad-big">${st ? t('adult.streak.days', { n: st }) : `<small>${t('adult.streak.none')}</small>`}</div></div>
        <div class="ad-card"><div class="ad-h">${t('adult.week.title')}</div><div class="ad-big">${t('adult.week.text', { done: wk, goal })}</div>
          <label><small>${t('adult.week.goal')}</small> <select id="adGoal">${[1, 2, 3, 4, 5, 6, 7].map((n) => `<option ${n === goal ? 'selected' : ''}>${n}</option>`).join('')}</select></label></div>
      </div>
      ${lastPair ? `<button class="tr-btn" data-pair="${lastPair.id}" data-letter="${last.letter}" style="margin:0 0 12px">${t('adult.continue', { pair: pairName(lastPair) })}</button>` : ''}
      <div class="ad-card"><div class="ad-h">${t('adult.tahsin')} · ${t('adult.progress.title')}</div><small>${t('adult.tahsin.sub')}</small>
        <div class="ad-pairs">${PAIRS.map((p) => { const s = pairStatus(rows, p); return `<button class="ad-pair ${s}" data-pair="${p.id}">${pairHtml(p)}<small>${t(`adult.status.${s}`)}</small></button>`; }).join('')}</div>
        <small>${t('adult.progress.note')} <span class="ad-draft">${t('adult.draft')}</span></small></div>
      <div class="ad-card"><div class="ad-h">${t('decision.title')}</div><ul class="ad-list">${DECISIONS.map((d) => `<li>${t(`decision.${d.id}`)} <small>[${t('decision.open')}]</small></li>`).join('')}</ul></div>
    </main>`;
    $('#adWho', root).onchange = (e) => { localStorage.setItem(NAME_KEY, e.target.value.trim()); go(home); };
    $('#adGoal', root).onchange = (e) => { localStorage.setItem(GOAL_KEY, e.target.value); go(home); };
    root.onclick = (e) => { const b = e.target.closest('[data-pair]'); if (b) go(practice, b.dataset.pair, b.dataset.letter); };
  }

  function practice(pairId, letter) {
    const pair = PAIRS.find((p) => p.id === pairId) || PAIRS[0], k = pair.letters.includes(letter) ? letter : pair.letters[0], L = cfg.letters[k];
    const S = { rec: null, stream: null, chunks: [], wav: null, quality: null, stopMeter: null, timer: 0 };
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span dir="rtl">${pairName(pair)}</span> <span class="badge red">${t('adult.tahsin')}</span></h1><p>${t('adult.tahsin.sub')}</p></div><button class="chip" id="adBack">${t('adult.back')}</button></header>
      <div class="ad-card"><div class="ad-h">${t('adult.how.title')} <span class="ad-draft">${t('adult.draft')}</span></div><p class="ad-p">${t(`pair.${pair.id}.how`)}</p></div>
      <div class="tr-letters" id="adLetters" style="grid-template-columns:repeat(${pair.letters.length},minmax(0,1fr));max-width:${pair.letters.length * 88}px;margin:0 auto">${pair.letters.map((x) => `<button class="tr-l ${x === k ? 'cur' : ''}" data-k="${x}" aria-label="${x}">${ar(x)}</button>`).join('')}</div>
      <div class="tr-wrap" style="margin-top:12px;aspect-ratio:auto;height:170px;display:flex;align-items:center;justify-content:center">
        <div class="tr-grid"></div><div class="tr-big">${L.ar}</div>
        <div class="tr-float"><button class="chip" id="adEx" title="${t('btn.sound.title')}">${ICON.sound}<span>${t('btn.sound')}</span></button><span></span></div>
      </div>
      <div class="tr-status">${t('adult.say', { say: `<b>${L.say}</b>` })} <span class="ad-draft hide" id="adTts">${t('adult.tts.badge')}</span></div>
      <small id="adNote" class="tr-note"></small>
      <div id="adLevel" class="tr-note hide"></div>
      <button class="tr-btn" id="adRec">${t('adult.rec')}</button>
      <div id="adPlay" class="hide" style="margin-top:12px;width:100%;max-width:360px"><small>${t('voice.yours')}</small><audio controls id="adMine" style="width:100%;height:44px"></audio>
        <button class="tr-btn" id="adJudge" style="margin-top:10px">${t('adult.judge')}</button>
        <small class="tr-note">${t('adult.judge.note')}</small></div>
      <div id="adOut" style="width:100%;max-width:360px"></div>
      <p class="tr-note">${t('adult.noscore')}</p>
    </main>`;
    const out = (html) => { $('#adOut', root).innerHTML = html; };
    const btn = $('#adRec', root);
    fetch(`/examples/${k}.mp3`, { method: 'HEAD' }).then((r) => r.ok || Promise.reject()).catch(() => $('#adTts', root)?.classList.remove('hide')); // no teacher recording: say so on screen

    function startMeter(stream) { // text-only input meter: enough to see that the microphone hears something
      const ac = new (window.AudioContext || window.webkitAudioContext)(), an = ac.createAnalyser(), lvl = $('#adLevel', root), data = new Uint8Array(an.fftSize = 1024);
      ac.createMediaStreamSource(stream).connect(an); lvl.classList.remove('hide');
      let raf, loud = 0;
      const tick = () => { an.getByteTimeDomainData(data); loud = data.some((v) => Math.abs(v - 128) / 128 > 0.02) ? 15 : Math.max(0, loud - 1); lvl.textContent = t(loud ? 'voice.hearing' : 'voice.nosound'); lvl.style.color = loud ? '#1a7f37' : '#5B5B60'; raf = requestAnimationFrame(tick); };
      tick();
      return () => { cancelAnimationFrame(raf); ac.close(); lvl.classList.add('hide'); };
    }
    const release = () => { clearTimeout(S.timer); S.stopMeter?.(); S.stopMeter = null; S.stream?.getTracks().forEach((x) => x.stop()); };
    cleanup = () => { if (S.rec?.state === 'recording') { S.rec.onstop = null; S.rec.stop(); } release(); };

    btn.onclick = async () => {
      if (S.rec && S.rec.state === 'recording') return S.rec.stop();
      if (!navigator.mediaDevices?.getUserMedia) return out(`<div class="res try_again">${t('voice.needhttps')}</div>`);
      try { S.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { return out(`<div class="res not_sure">${t('adult.denied')}</div>`); }
      const mime = ctx.pickMime();
      S.rec = new MediaRecorder(S.stream, mime ? { mimeType: mime } : undefined); S.chunks = [];
      S.rec.ondataavailable = (e) => S.chunks.push(e.data);
      S.rec.onstop = async () => {
        release(); btn.textContent = t('adult.rec'); btn.disabled = true;
        try {
          const { wav, quality } = await ctx.toWav16k(new Blob(S.chunks, { type: S.rec.mimeType }));
          S.wav = wav; S.quality = quality;
          const mine = $('#adMine', root); if (mine.src) URL.revokeObjectURL(mine.src);
          mine.src = URL.createObjectURL(new Blob([wav], { type: 'audio/wav' })); // exactly what the judge would receive
          $('#adPlay', root).classList.remove('hide');
          const bad = ctx.qualityHint(quality);
          $('#adJudge', root).classList.toggle('hide', Boolean(bad));
          out(bad ? `<div class="res try_again">${t('adult.verdict.try_again')}<br><span style="font-weight:400">${bad}</span></div>` : '');
        } catch (e) { out(`<div class="res try_again">${t('voice.failed', { err: esc(e.message) })}</div>`); }
        finally { btn.disabled = false; }
      };
      out(''); $('#adPlay', root).classList.add('hide');
      S.rec.start(); S.stopMeter = startMeter(S.stream); btn.textContent = t('adult.stop');
      S.timer = setTimeout(() => S.rec.state === 'recording' && S.rec.stop(), 5000); // max 5 s, same as the child mode
    };

    $('#adJudge', root).onclick = async () => { // the only place audio leaves the page: explicit press
      let bin = ''; S.wav.forEach((b) => (bin += String.fromCharCode(b)));
      try {
        const r = await ctx.api('/api/attempt', { kind: 'voice', letter: k, track: 'adult', pair: pair.id, who: who(), device: navigator.userAgent, wav: btoa(bin), quality: S.quality });
        if (r.error) throw new Error(r.error);
        const v = ['pass', 'almost', 'not_sure'].includes(r.verdict) ? r.verdict : 'not_sure';
        const one = v === 'pass' ? t('adult.fix.pass') : v === 'almost' ? t(`fix.${k}`) : t('adult.fix.notsure'); // exactly one instruction; none that guesses when the judge is unsure
        const nextK = pair.letters[(pair.letters.indexOf(k) + 1) % pair.letters.length];
        out(`<div class="res ${v}" id="adRes" data-verdict="${v}">${t(`adult.verdict.${v}`)}<br><span style="font-weight:400">${one}</span></div>
          <button class="tr-btn" id="adNext" style="margin-top:10px">${t('adult.next', { letter: ar(nextK) })}</button>`);
        $('#adJudge', root).classList.add('hide');
        $('#adNext', root).onclick = () => go(practice, pair.id, nextK);
      } catch (e) { out(`<div class="res try_again">${t('voice.failed', { err: esc(e.message) })}</div>`); }
    };

    $('#adEx', root).onclick = () => ctx.playExample(k, $('#adNote', root));
    $('#adBack', root).onclick = () => go(home);
    $('#adLetters', root).onclick = (e) => { const x = e.target.closest('[data-k]')?.dataset.k; if (x) go(practice, pair.id, x); };
  }

  go(home);
}
