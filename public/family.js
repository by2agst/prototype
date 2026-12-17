// Family voice (spec 5.4): a parent/grandparent records the 28 letters + one short phrase; the child hears it as the example sound
// (teacher recording still wins; family voice replaces the machine voice). Stored only on this device, per child profile, never uploaded.
import { t } from './i18n.js';
import { createRecorder } from './recorder.js';
import { putClip, getClip, delClip, listClips, familyKey } from './audiostore.js';

const $ = (s, r = document) => r.querySelector(s);
export const FAMILY_PHRASE = { id: 'bismillah', ar: 'بِسْمِ اللَّهِ' }; // the "short prayer" slot; the phrase itself is a draft choice

export async function mountFamily(root, cfg, ctx, who, onBack) {
  const items = [...Object.keys(cfg.letters).map((k) => ({ id: k, ar: k === 'alif' ? 'أَ' : `${cfg.letters[k].ar}َ` })), FAMILY_PHRASE];
  let cleanup = () => {};
  const done = new Set((await listClips(familyKey(who, '')).catch(() => [])).map((k) => k.slice(familyKey(who, '').length)));
  const back = () => { cleanup(); onBack(); };
  function list() {
    cleanup(); cleanup = () => {};
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>${t('family.title')}</span></h1><p>${t('family.sub', { name: who })}</p></div><button class="chip" id="fmBack">${t('adult.back')}</button></header>
      <small class="tr-note">${t('family.note')}</small>
      <div class="tr-letters" id="fmGrid">${items.map((i) => `<button class="tr-l ${done.has(i.id) ? 'hk-pass' : ''}" data-k="${i.id}" ${i.id === FAMILY_PHRASE.id ? 'style="font-size:14px"' : ''}>${i.ar}</button>`).join('')}</div>
      <small class="tr-note">${t('family.progress', { done: done.size, total: items.length })}</small></main>`;
    $('#fmBack', root).onclick = back;
    $('#fmGrid', root).onclick = (e) => { const k = e.target.closest('[data-k]')?.dataset.k; if (k) one(k); };
  }
  async function one(id) {
    const item = items.find((i) => i.id === id), clip = await getClip(familyKey(who, id)).catch(() => null);
    root.innerHTML = `<main class="tr-shell">
      <header class="tr-head"><div><h1><span>${t('family.title')}</span></h1><p>${t('family.record.hint')}</p></div><button class="chip" id="fmBack">${t('adult.back')}</button></header>
      <div class="ad-card"><div class="ad-big" dir="rtl" style="font-size:44px;text-align:center">${item.ar}</div></div>
      <button class="tr-btn" id="fmRec">${t('adult.rec')}</button>
      <div id="fmOut" style="margin-top:10px;width:100%;max-width:360px">${clip ? `<small>${t('family.saved')}</small><audio controls id="fmPlay" src="${URL.createObjectURL(clip.blob)}" style="width:100%;height:44px"></audio><button class="lnk" id="fmDel">${t('cmp.delete')}</button>` : ''}</div></main>`;
    const R = createRecorder(ctx, {
      maxMs: id === FAMILY_PHRASE.id ? 8000 : 5000, onState: (on) => { $('#fmRec', root).textContent = t(on ? 'adult.stop' : 'adult.rec'); },
      onDone: async ({ blob }) => { await putClip(familyKey(who, id), blob); done.add(id); one(id); },
      onError: () => { $('#fmOut', root).innerHTML = `<div class="res not_sure">${t('adult.denied')}</div>`; },
    });
    cleanup = () => R.cleanup();
    $('#fmRec', root).onclick = () => R.toggle();
    $('#fmBack', root).onclick = () => { cleanup(); list(); };
    const del = $('#fmDel', root); if (del) del.onclick = async () => { await delClip(familyKey(who, id)); done.delete(id); one(id); };
  }
  list();
  return () => cleanup();
}
