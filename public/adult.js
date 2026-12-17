// Mode Dewasa (phases 1-2 of "new feature.md"): adult home, Tahsin Makhraj, Harakat (84 items), placement test, local profiles.
// Same judges as the child Ucapkan mode; different screens and material. Results use four states only; no numeric score is shown here.
import { t } from './i18n.js';
import { PAIRS } from './pairs.js';
import { DECISIONS } from './decisions.js';
import { streak, daysThisWeek, pairStatus, todayMission, lastPractice, itemState, harakatProgress } from './adult-logic.js';
import { HARAKAT, sayWith, arabicWithMark } from './harakat.js';
import { PLACEMENT_ITEMS, AYAT_ITEM, AYAT_SAMPLE, AREAS, buildMap, recommend } from './placement.js';
import { GUEST_WHO, profilesOf, currentName, adultWho, addProfile, selectProfile, removeProfile, localKeys } from './profiles.js';
import { ICON } from './traceui.js';
import { mountExtras } from './adult-extra.js';
import { mountFamily } from './family.js';
import { readLog, hafalCount } from './surah.js';
import { AYAT_TARGET } from './tolerances.js';
import { clearClips, familyKey } from './audiostore.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const GOAL_KEY = 'adult-goal', INVITE_KEY = 'adult-invite-dismissed', PLACE_LATER = 'adult-placement-later';
const has = (key) => t(key) !== key; // a missing translation key comes back as itself

export const trackSwitchHtml = (track) => `<div id="trackSwitch">${['child', 'adult'].map((k) => `<button class="pill ${track === k ? 'on' : ''}" data-track="${k}">${t(`track.${k}`)}</button>`).join('')}</div>`;
export function bindTrackSwitch(root, onPick) { $('#trackSwitch', root).onclick = (e) => { const k = e.target.dataset.track; if (k) onPick(k); }; }

/** cfg: /api/config. ctx: {state, api, playExample, toWav16k, pickMime, qualityHint}. */
export function mountAdult(root, cfg, ctx) {
  const letterKeys = Object.keys(cfg.letters);
  const ar = (k) => cfg.letters[k].ar;
  const pairName = (p) => p.letters.map(ar).join(' / ');
  const pairHtml = (p) => `<span dir="rtl" class="ad-ar">${pairName(p)}</span>`;
  const who = adultWho;
  const placementKey = () => `adult-placement:${who()}`;
  const getPlacement = () => { try { return JSON.parse(localStorage.getItem(placementKey()) || 'null'); } catch { return null; } };
  const hName = (h) => t(`harakat.name.${h}`);
  let cleanup = () => {};
  const go = (fn, ...args) => { cleanup(); cleanup = () => {}; return fn(...args); };
  const sid = sessionStorage.getItem('adult-sid') || (() => { const x = Math.random().toString(36).slice(2, 12); sessionStorage.setItem('adult-sid', x); return x; })();
  const ping = (screen) => { ctx.api('/api/event', { who: who(), sid, screen }).catch(() => {}); }; // usage signal: screen name only, no content
  const extras = mountExtras({ root, cfg, ctx, who, go: (fn, ...a) => go(fn, ...a), back: () => go(home), setCleanup: (fn) => { cleanup = fn; }, ping });
  const fetchRows = async (track = 'adult', name = who()) => { const raw = await ctx.api(`/api/attempts?track=${track}&who=${encodeURIComponent(name)}`); return Array.isArray(raw) ? raw : []; };

  const legacy = localStorage.getItem('adult-who'); // phase 1 kept a single name; it becomes a profile
  if (legacy) { addProfile({ name: legacy, track: 'adult' }); localStorage.removeItem('adult-who'); }

  const recText = (rec) => (rec.kind === 'tahsin' ? t('placement.rec.tahsin', { pair: pairHtml(PAIRS.find((p) => p.id === rec.pair)) })
    : rec.kind === 'harakat' ? t('placement.rec.harakat', { item: `<span dir="rtl" class="ad-ar">${arabicWithMark(rec.letter, ar(rec.letter), rec.harakat)}</span>`, harakat: hName(rec.harakat) })
      : t('placement.rec.murajaah'));
  const openRec = (rec) => (rec.kind === 'tahsin' ? go(practice, rec.pair) : rec.kind === 'harakat' ? go(harakatDrill, rec.letter, rec.harakat) : go(extras.murajaahHome));

  // ---------- home ----------
  async function home() {
    ping('home');
    const rows = await fetchRows(), name = currentName('adult'), pl = getPlacement();
    const m = todayMission(rows, PAIRS, new Date(), pl?.rec?.kind === 'tahsin' ? pl.rec.pair : undefined);
    const log = readLog(who()), today = new Date().toDateString(), ayatToday = new Set(log.filter((e) => new Date(e.at).toDateString() === today).map((e) => e.key)).size;
    const st = streak([...rows, ...log]), wk = daysThisWeek([...rows, ...log]), goal = Number(localStorage.getItem(GOAL_KEY)) || 3, last = lastPractice(rows.filter((r) => r.pair || r.harakat));
    const prog = harakatProgress(rows, letterKeys);
    const lastPair = last?.pair && PAIRS.find((p) => p.id === last.pair);
    const inviteDue = !name && rows.length >= 1 && !localStorage.getItem(INVITE_KEY);
    const placeDue = !pl && !localStorage.getItem(PLACE_LATER);
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>Hijaiyah Guide</span> <span class="badge red">${t('track.adult')}</span></h1><p>${t('adult.home.sub')}</p></div></header>
      <div class="ad-card" style="display:flex;justify-content:space-between;align-items:center;gap:8px"><div><span class="ad-h">${t('profile.title')}</span><b>${name ? esc(name) : t('profile.guest')}</b></div><button class="chip" id="adProfiles">${t('profile.manage')}</button></div>
      ${inviteDue ? `<div class="ad-card"><div class="ad-h">${t('profile.invite.title')}</div><small>${t('profile.invite.text')}</small>
        <input id="adInvName" class="ad-input" style="margin-top:8px" placeholder="${t('profile.name.placeholder')}">
        <div class="row" style="margin-top:8px;align-items:center"><button class="chip go" id="adInvSave">${t('profile.invite.save')}</button><button class="lnk" id="adInvLater">${t('profile.invite.later')}</button></div></div>` : ''}
      ${placeDue ? `<div class="ad-card"><div class="ad-h">${t('placement.title')}</div><div class="ad-big">${t('placement.offer.title')}</div><small>${t('placement.offer.text')}</small>
        <div class="row" style="margin-top:8px;align-items:center"><button class="chip go" id="adPlaceStart">${t('placement.start')}</button><button class="lnk" id="adPlaceLater">${t('placement.later')}</button></div></div>` : ''}
      ${pl ? `<div class="ad-card"><div class="ad-h">${t('placement.startpoint')}</div><div class="ad-big">${recText(pl.rec)}</div><small>${t(`placement.reason.${pl.rec.reason}`)} ${t('placement.disclaimer')}</small>
        <div class="row" style="margin-top:8px;align-items:center">${pl.rec.kind === 'murajaah' ? '' : `<button class="chip go" id="adRecGo">${t('adult.mission.start')}</button>`}<button class="lnk" id="adPlaceStart">${t('placement.redo')}</button></div></div>` : ''}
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
      ${last ? `<button class="tr-btn" ${lastPair ? `data-pair="${lastPair.id}" data-letter="${last.letter}"` : `data-hk="${last.harakat}" data-letter="${last.letter}"`} style="margin:0 0 12px">${t('adult.continue', { pair: lastPair ? pairName(lastPair) : `<span dir="rtl">${arabicWithMark(last.letter, ar(last.letter), last.harakat)}</span>` })}</button>` : ''}
      <div class="ad-card"><div class="ad-h">${t('adult.tahsin')} · ${t('adult.progress.title')}</div><small>${t('adult.tahsin.sub')}</small>
        <div class="ad-pairs">${PAIRS.map((p) => { const s = pairStatus(rows, p); return `<button class="ad-pair ${s}" data-pair="${p.id}">${pairHtml(p)}<small>${t(`adult.status.${s}`)}</small></button>`; }).join('')}</div>
        <small>${t('adult.progress.note')} <span class="ad-draft">${t('adult.draft')}</span></small></div>
      <div class="ad-card"><div class="ad-h">${t('mur.title')}</div><small>${t('mur.sub')}</small>
        <div class="ad-big">${t('mur.mission', { done: ayatToday, target: AYAT_TARGET })} <small>(${t('mur.hafal', { n: hafalCount(log) })})</small></div>
        <div class="row" style="margin-top:6px"><button class="chip go" id="adMur">${t('mur.open')}</button><button class="chip" id="adCmp">${t('cmp.title')}</button><button class="chip" id="adRep">${t('report.title')}</button></div></div>
      <div class="ad-card"><div class="ad-h">${t('harakat.title')}</div><small>${t('harakat.sub')}</small>
        <ul class="ad-list">${HARAKAT.map((h) => `<li>${hName(h)}: ${t('harakat.progress', { pass: prog[h].pass, total: prog[h].total })}</li>`).join('')}</ul>
        <button class="chip go" id="adHarakat">${t('harakat.open')}</button></div>
      <div class="ad-card"><div class="ad-h">${t('decision.title')}</div><ul class="ad-list">${DECISIONS.map((d) => `<li>${t(`decision.${d.id}`)} <small>[${t('decision.open')}]</small></li>`).join('')}</ul></div>
    </main>`;
    root.onclick = (e) => {
      const b = e.target.closest('[data-pair],[data-hk]');
      if (b?.dataset.pair) go(practice, b.dataset.pair, b.dataset.letter);
      else if (b?.dataset.hk) go(harakatDrill, b.dataset.letter, b.dataset.hk);
    };
    const on = (id, fn) => { const el = $(id, root); if (el) el.onclick = fn; };
    on('#adProfiles', () => go(profiles));
    on('#adHarakat', () => go(harakatHome));
    on('#adMur', () => go(extras.murajaahHome));
    on('#adCmp', () => go(extras.compare));
    on('#adRep', () => go(extras.report));
    on('#adPlaceStart', () => go(placement));
    on('#adPlaceLater', () => { localStorage.setItem(PLACE_LATER, '1'); go(home); });
    on('#adRecGo', () => openRec(pl.rec));
    on('#adInvLater', () => { localStorage.setItem(INVITE_KEY, '1'); go(home); });
    on('#adInvSave', async () => {
      const nm = $('#adInvName', root).value.trim();
      if (!nm || nm.toLowerCase() === GUEST_WHO) return;
      await ctx.api('/api/rename-who', { from: GUEST_WHO, to: nm }); // the guest's rows follow the name, so progress and streak continue
      const gp = localStorage.getItem(`adult-placement:${GUEST_WHO}`);
      if (gp) { localStorage.setItem(`adult-placement:${nm}`, gp); localStorage.removeItem(`adult-placement:${GUEST_WHO}`); }
      addProfile({ name: nm, track: 'adult' }); go(home);
    });
    $('#adGoal', root).onchange = (e) => { localStorage.setItem(GOAL_KEY, e.target.value); go(home); };
  }

  // ---------- one recording + judging screen, shared by Tahsin, Harakat and the placement test ----------
  // o: {title, sub, intro, chips:[{key,label,cur}], onChip, letter, harakat, pair, context, onBack, instruction(v, r), onResult(v), nextLabel, onNext, onSkip}
  function drill(o) {
    const k = o.letter, L = cfg.letters[k], h = o.harakat;
    const target = h ? arabicWithMark(k, L.ar, h) : L.ar, say = h ? sayWith(L.say, h) : L.say;
    const exUrl = h ? `/examples/${k}-${h}.mp3` : `/examples/${k}.mp3`;
    const S = { rec: null, stream: null, chunks: [], wav: null, quality: null, stopMeter: null, timer: 0 };
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1>${o.title}</h1><p>${o.sub}</p></div>${o.onBack ? `<button class="chip" id="adBack">${t('adult.back')}</button>` : ''}</header>
      ${o.intro || ''}
      ${o.chips ? `<div class="tr-letters" id="adChips" style="grid-template-columns:repeat(${o.chips.length},minmax(0,1fr));max-width:${o.chips.length * 88}px;margin:0 auto">${o.chips.map((c) => `<button class="tr-l ${c.cur ? 'cur' : ''}" data-k="${c.key}">${c.label}</button>`).join('')}</div>` : ''}
      <div class="tr-wrap" style="margin-top:12px;aspect-ratio:auto;height:170px;display:flex;align-items:center;justify-content:center">
        <div class="tr-grid"></div><div class="tr-big">${target}</div>
        <div class="tr-float"><button class="chip" id="adEx" title="${t('btn.sound.title')}">${ICON.sound}<span>${t('btn.sound')}</span></button><span></span></div>
      </div>
      <div class="tr-status">${t('adult.say', { say: `<b>${say}</b>` })} <span class="ad-draft hide" id="adTts">${t('adult.tts.badge')}</span></div>
      <small id="adNote" class="tr-note"></small>
      <div id="adLevel" class="tr-note hide"></div>
      <button class="tr-btn" id="adRec">${t('adult.rec')}</button>
      ${o.onSkip ? `<button class="lnk" id="adSkip" style="margin-top:8px">${t('placement.skip')}</button>` : ''}
      <div id="adPlay" class="hide" style="margin-top:12px;width:100%;max-width:360px"><small>${t('voice.yours')}</small><audio controls id="adMine" style="width:100%;height:44px"></audio>
        <button class="tr-btn" id="adJudge" style="margin-top:10px">${t('adult.judge')}</button>
        <small class="tr-note">${t('adult.judge.note')}</small></div>
      <div id="adOut" style="width:100%;max-width:360px"></div>
      <p class="tr-note">${t('adult.noscore')}</p>
    </main>`;
    const out = (html) => { $('#adOut', root).innerHTML = html; };
    const btn = $('#adRec', root);
    fetch(exUrl, { method: 'HEAD' }).then((r) => r.ok || Promise.reject()).catch(() => $('#adTts', root)?.classList.remove('hide')); // no teacher recording: say so on screen

    async function playExample() { // teacher recording if present, else the machine voice (never a valid makhraj reference)
      const note = $('#adNote', root);
      if (!h) return ctx.playExample(k, note, { noFamily: true });
      try { if ((await fetch(exUrl, { method: 'HEAD' })).ok) { note.textContent = t('example.teacher'); new Audio(exUrl).play(); return; } } catch { /* fall through to the machine voice */ }
      note.textContent = t('adult.tts.note', { file: `${k}-${h}.mp3` });
      if (!window.speechSynthesis) { note.textContent = t('example.nottts'); return; }
      const u = new SpeechSynthesisUtterance(target); u.lang = 'ar-SA'; u.rate = 0.6; speechSynthesis.cancel(); speechSynthesis.speak(u);
    }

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
          const bad = ctx.qualityHint(quality); // a recording problem is the only source of "Coba lagi"
          $('#adJudge', root).classList.toggle('hide', Boolean(bad));
          out(bad ? `<div class="res try_again">${t('adult.verdict.try_again')}<br><span style="font-weight:400">${bad}</span></div>` : '');
        } catch (e) { out(`<div class="res try_again">${t('voice.failed', { err: esc(e.message) })}</div>`); }
        finally { btn.disabled = false; }
      };
      out(''); $('#adPlay', root).classList.add('hide');
      S.rec.start(); S.stopMeter = startMeter(S.stream); btn.textContent = t('adult.stop');
      S.timer = setTimeout(() => S.rec.state === 'recording' && S.rec.stop(), 5000); // max 5 s, same as the child mode
    };

    $('#adJudge', root).onclick = async () => { // the only place audio leaves the page: an explicit press
      let bin = ''; S.wav.forEach((b) => (bin += String.fromCharCode(b)));
      try {
        const r = await ctx.api('/api/attempt', { kind: 'voice', letter: k, track: 'adult', who: who(), ...(o.pair && { pair: o.pair }), ...(h && { harakat: h }), ...(o.context && { context: o.context }), device: navigator.userAgent, wav: btoa(bin), quality: S.quality });
        if (r.error) throw new Error(r.error);
        const v = ['pass', 'almost', 'not_sure'].includes(r.verdict) ? r.verdict : 'not_sure';
        o.onResult?.(v);
        out(`<div class="res ${v}" id="adRes" data-verdict="${v}">${t(`adult.verdict.${v}`)}<br><span style="font-weight:400">${o.instruction(v, r)}</span></div>
          ${o.onNext ? `<button class="tr-btn" id="adNext" style="margin-top:10px">${o.nextLabel}</button>` : ''}`);
        $('#adJudge', root).classList.add('hide');
        if (o.onNext) $('#adNext', root).onclick = () => go(o.onNext);
      } catch (e) { out(`<div class="res try_again">${t('voice.failed', { err: esc(e.message) })}</div>`); }
    };

    $('#adEx', root).onclick = playExample;
    if (o.onBack) $('#adBack', root).onclick = () => go(o.onBack);
    if (o.onSkip) $('#adSkip', root).onclick = () => go(o.onSkip);
    if (o.chips) $('#adChips', root).onclick = (e) => { const x = e.target.closest('[data-k]')?.dataset.k; if (x) go(o.onChip, x); };
  }

  // ---------- Tahsin Makhraj ----------
  function practice(pairId, letter) {
    ping('tahsin');
    const pair = PAIRS.find((p) => p.id === pairId) || PAIRS[0], k = pair.letters.includes(letter) ? letter : pair.letters[0];
    const nextK = pair.letters[(pair.letters.indexOf(k) + 1) % pair.letters.length];
    drill({
      title: `<span dir="rtl">${pairName(pair)}</span> <span class="badge red">${t('adult.tahsin')}</span>`, sub: t('adult.tahsin.sub'), onBack: home,
      intro: `<div class="ad-card"><div class="ad-h">${t('adult.how.title')} <span class="ad-draft">${t('adult.draft')}</span></div><p class="ad-p">${t(`pair.${pair.id}.how`)}</p></div>`,
      chips: pair.letters.map((x) => ({ key: x, label: ar(x), cur: x === k })), onChip: (x) => practice(pair.id, x),
      letter: k, pair: pair.id,
      instruction: (v) => (v === 'pass' ? t('adult.fix.pass') : v === 'almost' ? t(`fix.${k}`) : t('adult.fix.notsure')), // exactly one instruction; none that guesses when the judge is unsure
      nextLabel: t('adult.next', { letter: ar(nextK) }), onNext: () => practice(pair.id, nextK),
    });
  }

  // ---------- Harakat ----------
  async function harakatHome(h = 'fathah') {
    ping('harakat');
    const rows = await fetchRows(), prog = harakatProgress(rows, letterKeys);
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>${t('harakat.title')}</span> <span class="badge red">${letterKeys.length * HARAKAT.length}</span></h1><p>${t('harakat.sub')}</p></div><button class="chip" id="adBack">${t('adult.back')}</button></header>
      <div class="row" id="adTabs" style="margin-bottom:10px">${HARAKAT.map((x) => `<button class="pill ${x === h ? 'on' : ''}" data-h="${x}">${hName(x)} ${prog[x].pass}/${prog[x].total}</button>`).join('')}</div>
      <div class="tr-letters" id="adGrid">${letterKeys.map((k) => `<button class="tr-l hk-${itemState(rows, k, h)}" data-k="${k}" aria-label="${k}">${arabicWithMark(k, ar(k), h)}</button>`).join('')}</div>
      <small class="tr-note" style="margin-top:10px">${t('harakat.legend')}</small>
      <small class="tr-note"><span class="ad-draft">${t('adult.draft')}</span></small>
    </main>`;
    $('#adBack', root).onclick = () => go(home);
    $('#adTabs', root).onclick = (e) => { const x = e.target.dataset.h; if (x) go(harakatHome, x); };
    $('#adGrid', root).onclick = (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) go(harakatDrill, k, h); };
  }

  function harakatDrill(letter, h = 'fathah') {
    const k = cfg.letters[letter] ? letter : letterKeys[0], nextK = letterKeys[(letterKeys.indexOf(k) + 1) % letterKeys.length];
    const letterFix = has(`fix.${k}`) ? t(`fix.${k}`) : t('harakat.fix.letter');
    drill({
      title: `<span dir="rtl">${arabicWithMark(k, ar(k), h)}</span> <span class="badge red">${hName(h)}</span>`, sub: t('harakat.sub'), onBack: () => harakatHome(h),
      intro: `<div class="ad-card"><div class="ad-h">${hName(h)} <span class="ad-draft">${t('adult.draft')}</span></div><p class="ad-p">${t(`harakat.how.${h}`)}</p></div>`,
      chips: HARAKAT.map((x) => ({ key: x, label: arabicWithMark(k, ar(k), x), cur: x === h })), onChip: (x) => harakatDrill(k, x),
      letter: k, harakat: h,
      instruction: (v, r) => (v === 'pass' ? t('harakat.fix.pass') : v === 'almost' ? ((r.reasons || []).some((x) => /vowel /.test(x)) ? t(`harakat.fix.${h}`) : letterFix) : t('adult.fix.notsure')),
      nextLabel: t('adult.next', { letter: arabicWithMark(nextK, ar(nextK), h) }), onNext: () => harakatDrill(nextK, h),
    });
  }

  // ---------- placement test ----------
  function placement() {
    ping('placement');
    const P = { i: 0, results: {}, ayat: null };
    const step = () => {
      if (P.i >= PLACEMENT_ITEMS.length) return finishPlacement();
      const it = PLACEMENT_ITEMS[P.i], sub = t('placement.progress', { n: P.i + 1, total: PLACEMENT_ITEMS.length });
      if (it.id === AYAT_ITEM) return ayatItem(sub);
      drill({
        title: `<span>${t('placement.title')}</span> <span class="badge red">${t(`placement.area.${it.area}`)}</span>`, sub, onBack: home,
        letter: it.letter, harakat: it.harakat, pair: it.pair, context: 'placement',
        onResult: (v) => { P.results[it.id] = v; },
        instruction: (v) => (v === 'not_sure' ? t('adult.fix.notsure') : t('placement.noted')), // a test: no coaching here
        nextLabel: t('placement.next'), onNext: () => { P.i++; step(); },
        onSkip: () => { P.results[it.id] = 'skipped'; P.i++; step(); },
      });
    };
    function ayatItem(sub) {
      root.innerHTML = `<main class="tr-shell">
        <header class="tr-head"><div><h1><span>${t('placement.title')}</span> <span class="badge red">${t('placement.area.ayat')}</span></h1><p>${sub}</p></div><button class="chip" id="adBack">${t('adult.back')}</button></header>
        <div class="ad-card"><div class="ad-big" dir="rtl" style="font-family:'Noto Naskh Arabic','Amiri',serif;font-size:30px;text-align:center">${AYAT_SAMPLE.ar}</div>
          <p class="ad-p" style="text-align:center">${AYAT_SAMPLE.translit} · ${AYAT_SAMPLE.ref} <span class="ad-draft">${t('adult.draft')}</span></p></div>
        <div class="ad-card"><b>${t('placement.ayat.q')}</b><small style="display:block;margin:4px 0 8px">${t('placement.ayat.note')}</small>
          <div class="row" id="adAyat">${['fluent', 'halting', 'no'].map((x) => `<button class="pill" data-v="${x}">${t(`placement.ayat.${x}`)}</button>`).join('')}</div></div>
      </main>`;
      $('#adBack', root).onclick = () => go(home);
      $('#adAyat', root).onclick = (e) => { const v = e.target.dataset.v; if (v) { P.ayat = v; P.results[AYAT_ITEM] = `self:${v}`; P.i++; step(); } };
    }
    function finishPlacement() {
      const map = buildMap(P.results), rec = recommend(P.results);
      localStorage.setItem(placementKey(), JSON.stringify({ at: new Date().toISOString(), results: P.results, ayat: P.ayat, map, rec }));
      root.innerHTML = `<main class="tr-shell">
        <header class="tr-head"><div><h1><span>${t('placement.result.title')}</span></h1><p>${t('placement.result.sub')}</p></div></header>
        <div class="ad-card"><div class="ad-h">${t('placement.map.title')}</div>
          <ul class="ad-list">${AREAS.map((a) => `<li>${t(`placement.area.${a}`)}: <b>${t(`placement.map.${map[a]}`)}</b></li>`).join('')}<li>${t('placement.area.ayat')}: <b>${P.ayat ? t(`placement.ayat.${P.ayat}`) : '-'}</b> <small>(${t('placement.ayat.self')})</small></li></ul></div>
        <div class="ad-card"><div class="ad-h">${t('placement.startpoint')}</div><div class="ad-big">${recText(rec)}</div><small>${t(`placement.reason.${rec.reason}`)} ${t('placement.disclaimer')}</small></div>
        ${rec.kind === 'murajaah' ? '' : `<button class="tr-btn" id="adRecGo">${t('adult.mission.start')}</button>`}
        <button class="lnk" id="adHome" style="margin-top:10px">${t('placement.tohome')}</button></main>`;
      if (rec.kind !== 'murajaah') $('#adRecGo', root).onclick = () => openRec(rec);
      $('#adHome', root).onclick = () => go(home);
    }
    step();
  }

  // ---------- profiles ----------
  function profiles() {
    ping('profiles');
    const newGate = () => ({ a: 6 + Math.floor(Math.random() * 4), b: 6 + Math.floor(Math.random() * 4) });
    let unlocked = false, gate = newGate(), msg = '';
    const deleteData = async (track, name) => {
      if (!confirm(t('profile.delete.confirm', { name: name || t('profile.guest') }))) return;
      const key = track === 'adult' ? name || GUEST_WHO : name, rows = await fetchRows(track, key);
      if (rows.length) await ctx.api('/api/delete', { ids: rows.map((r) => r.id) });
      localKeys(track, key).forEach((k) => localStorage.removeItem(k));
      await clearClips(`rec:${key}:`); if (track === 'child') await clearClips(familyKey(key, '')); else await ctx.api('/api/delete-events', { who: key }).catch(() => {});
      if (name) removeProfile(track, name);
      if (track === 'child' && ctx.state.who === name) { ctx.state.who = ''; localStorage.removeItem('who'); }
      msg = t('profile.deleted', { n: rows.length }); draw();
    };
    function draw() {
      const cur = currentName('adult'), kids = profilesOf('child'), kidNow = ctx.state.who;
      root.innerHTML = `<main class="tr-shell">
        <header class="tr-head"><div><h1><span>${t('profile.title')}</span></h1><p>${t('profile.sub')}</p></div><button class="chip" id="adBack">${t('adult.back')}</button></header>
        ${msg ? `<div class="res pass" style="margin-bottom:10px">${msg}</div>` : ''}
        <div class="ad-card"><div class="ad-h">${t('track.adult')}</div>
          <ul class="ad-list" style="list-style:none;padding:0">${['', ...profilesOf('adult').map((p) => p.name)].map((n) => `<li style="display:flex;gap:6px;align-items:center;justify-content:space-between;margin-bottom:6px">
            <button class="pill ${n === cur ? 'on' : ''}" data-use="${esc(n)}">${n ? esc(n) : t('profile.guest')}</button><button class="lnk" data-del="${esc(n)}">${t('profile.delete')}</button></li>`).join('')}</ul>
          <div class="row"><input id="adNew" class="ad-input" style="flex:1" placeholder="${t('profile.name.placeholder')}"><button class="chip go" id="adAdd">${t('profile.add')}</button></div></div>
        <div class="ad-card"><div class="ad-h">${t('track.child')} · ${t('profile.parent.title')}</div>
          ${unlocked ? `<ul class="ad-list" style="list-style:none;padding:0">${kids.map((p) => `<li style="display:flex;gap:6px;align-items:center;justify-content:space-between;margin-bottom:6px">
              <button class="pill ${p.name === kidNow ? 'on' : ''}" data-usekid="${esc(p.name)}">${esc(p.name)}${p.birth ? ` · ${esc(p.birth)}` : ''}</button><button class="lnk" data-delkid="${esc(p.name)}">${t('profile.delete')}</button></li>`).join('') || `<li><small>${t('profile.kids.none')}</small></li>`}</ul>
            <input id="adKidName" class="ad-input" placeholder="${t('profile.name.placeholder')}" style="margin-bottom:6px">
            <label><small>${t('profile.birth')}</small> <input id="adKidBirth" type="date" class="ad-input" style="width:auto"></label>
            <label style="display:block;margin:8px 0"><input type="checkbox" id="adKidConsent"> <small>${t('profile.consent')}</small></label>
            <button class="chip go" id="adKidAdd">${t('profile.add')}</button>
            ${kidNow ? `<button class="chip" id="adFamily" style="margin-top:10px">${t('family.open', { name: esc(kidNow) })}</button>` : ''}`
    : `<small>${t('profile.parent.text')}</small><div class="row" style="margin-top:8px;align-items:center"><b>${gate.a} + ${gate.b} =</b><input id="adGate" class="ad-input" inputmode="numeric" style="width:90px"><button class="chip go" id="adUnlock">${t('profile.parent.open')}</button></div>`}
        </div></main>`;
      msg = '';
      $('#adBack', root).onclick = () => go(home);
      root.onclick = async (e) => {
        const d = e.target.dataset;
        if (d.use !== undefined) { selectProfile('adult', d.use); go(home); }
        else if (d.del !== undefined) deleteData('adult', d.del);
        else if (d.usekid !== undefined) { selectProfile('child', d.usekid); ctx.state.who = d.usekid; localStorage.setItem('who', d.usekid); draw(); } // the child screen reads this name
        else if (d.delkid !== undefined) deleteData('child', d.delkid);
      };
      $('#adAdd', root).onclick = () => { if (addProfile({ name: $('#adNew', root).value, track: 'adult' })) go(home); };
      if (!unlocked) $('#adUnlock', root).onclick = () => { if (Number($('#adGate', root).value) === gate.a + gate.b) { unlocked = true; draw(); } else { gate = newGate(); msg = t('profile.parent.wrong'); draw(); } };
      else { const fb = $('#adFamily', root); if (fb) fb.onclick = () => { let fc = () => {}; mountFamily(root, cfg, ctx, ctx.state.who, () => go(profiles)).then((f) => { fc = f; }); cleanup = () => fc(); }; }
      if (unlocked) $('#adKidAdd', root).onclick = () => {
        if (!$('#adKidConsent', root).checked) { msg = t('profile.consent.needed'); return draw(); }
        if (addProfile({ name: $('#adKidName', root).value, track: 'child', birth: $('#adKidBirth', root).value })) { ctx.state.who = currentName('child'); localStorage.setItem('who', ctx.state.who); draw(); }
      };
    }
    draw();
  }

  go(home);
}
