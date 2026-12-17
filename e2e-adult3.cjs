// Browser test of Mode Dewasa phase 3-4: murajaah, record & compare, report/share/certificate, usage signals, family voice. Fake microphone; no judge is involved.
// Run: node e2e-adult3.cjs /some/empty/folder   (starts its own server on :5199)
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { spawn } = require('node:child_process');
const PROTO = __dirname, S = process.argv[2], BASE = 'http://localhost:5199';
const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) process.exitCode = 1; };
(async () => {
  const srv = spawn('node', [PROTO + '/server.mjs'], { env: { ...process.env, PORT: '5199', DATA_DIR: S + '/e2eadult3data', COACH: 'off', GEMINI_API_KEY: '', AZURE_SPEECH_KEY: '' }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const bctx = await browser.newContext({ viewport: { width: 393, height: 1500 }, permissions: ['microphone'], locale: 'en-US', acceptDownloads: true });
  const page = await bctx.newPage();
  const errors = [], uploads = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => r.status() >= 400 && !r.url().includes('/examples/') && errors.push(r.status() + ' ' + r.url()));
  page.on('request', (r) => r.method() === 'POST' && r.url().includes('/api/attempt') && uploads.push(r.url()));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE + '/'); await page.waitForSelector('#modes');
  const D = await page.evaluate(async () => (await import('/locales.js')).DICT.en);
  const text = () => page.locator('#adult').innerText();
  const record = async (sel) => { await page.click(sel); await page.waitForTimeout(2300); await page.click(sel); };

  await page.click('[data-track=adult]'); await page.waitForSelector('#adMur');

  // 1) murajaah: 6 surahs, hidden-text levels, peek, self-rating
  await page.click('#adMur'); await page.waitForSelector('#exList');
  ok(await page.locator('#exList [data-s]').count() === 6, 'six surahs listed');
  ok((await text()).includes(D['mur.draft.note'].slice(0, 30)), 'murajaah says the text is a draft');
  await page.click('[data-s="112"]'); await page.waitForSelector('#exAyat');
  ok(await page.locator('#exAyat [data-n]').count() === 4, 'Al-Ikhlas has 4 verses');
  await page.click('[data-n="1"]'); await page.waitForSelector('#exRec');
  ok((await page.locator('#exText').innerText()).length > 5, 'level 0 shows the whole verse');
  await page.click('[data-l="1"]'); await page.waitForSelector('#exPeek');
  const t1 = await page.locator('#exText').innerText(); ok(t1.includes('﹍'), 'level 1 shows the first word, the rest hidden');
  await page.click('[data-l="2"]'); await page.waitForSelector('#exPeek');
  ok((await page.locator('#exText').innerText()).trim() === '', 'level 2 hides the text completely');
  await page.click('#exPeek'); ok((await page.locator('#exText').innerText()).trim().length > 5, 'peek shows it again');
  await record('#exRec'); await page.waitForSelector('#exMineBox:not(.hide)', { timeout: 8000 });
  await page.click('[data-v=fluent]'); await page.waitForSelector('#exNext');
  let log = await page.evaluate(() => JSON.parse(localStorage.getItem('murajaah:tamu')));
  ok(log.length === 1 && log[0].key === '112:1' && log[0].self === 'fluent' && log[0].level === 0 && log[0].peek === true, 'a peeked recitation is stored as level 0 (cannot count towards memorised)');
  ok((await page.locator('#adult').innerText()).includes(D['mur.self.note'].slice(0, 25)), 'screen says the rating is your own, not AI');
  // finish the surah without peeking, hidden text, fluent
  for (let n = 1; n <= 4; n++) {
    await page.click(`[data-l="2"]`).catch(() => {}); await page.waitForSelector('#exRec');
    if ((await page.locator('#exLevels .on').innerText()) !== D['mur.level.2']) { await page.click('[data-l="2"]'); await page.waitForSelector('#exRec'); }
    await record('#exRec'); await page.waitForSelector('#exMineBox:not(.hide)', { timeout: 8000 });
    await page.click('[data-v=fluent]'); await page.waitForSelector('#exNext'); await page.click('#exNext');
    await page.waitForSelector(n < 4 ? '#exRec' : '#exAyat');
  }
  await page.waitForTimeout(100);
  ok((await text()).includes(D['mur.status.hafal']), 'after all 4 verses fluent with hidden text the surah shows as memorised (own account)');
  ok(uploads.length === 0, 'no recording was sent to the server (0 /api/attempt calls)');

  // 2) home: ayat mission, streak counts murajaah days
  await page.click('#exBack'); await page.waitForSelector('#exList'); await page.click('#exBack'); await page.waitForSelector('#adMur');
  const home = await text();
  ok(home.includes('4 of 3 verses today'), 'home shows the verse mission (4 of 3)');
  ok((await page.locator('.ad-card', { hasText: D['adult.streak.title'] }).first().innerText()).includes('1'), 'a murajaah-only day counts for the streak');

  // 3) record & compare: local only, waveform, delete
  await page.click('#adCmp'); await page.waitForSelector('#exItem');
  await record('#exRec'); await page.waitForSelector('#exBox:not(.hide)', { timeout: 8000 });
  await page.waitForTimeout(500);
  const drawn = await page.evaluate(() => { const c = document.querySelector('#exWaveMine'), d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 2] < 100) n++; return n; });
  ok(drawn > 20, 'waveform of the recording is drawn (' + drawn + ' orange pixels)');
  ok((await text()).includes(D['cmp.wave.none']), 'no teacher clip -> says there is no example waveform (machine voice)');
  ok(await page.locator('#exPlayMine').count() === 1 && await page.locator('#exBoth').count() === 1, 'play mine and example-then-mine buttons exist');
  const keys = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('nura-audio', 1); r.onsuccess = () => { const q = r.result.transaction('clips').objectStore('clips').getAllKeys(); q.onsuccess = () => res(q.result); }; }));
  ok(keys.includes('rec:tamu:letter:alif'), 'recording stored in IndexedDB under the profile (' + keys.join(',') + ')');
  await page.selectOption('#exItem', 'ayat:112:2'); await page.waitForSelector('#exRec');
  ok(await page.locator('#exBox.hide').count() === 1, 'a different item has its own (empty) recording slot');
  await page.selectOption('#exItem', 'letter:alif'); await page.waitForSelector('#exDel');
  await page.click('#exDel'); await page.waitForSelector('#exBox.hide', { state: 'attached' });
  ok(!(await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('nura-audio', 1); r.onsuccess = () => { const q = r.result.transaction('clips').objectStore('clips').getAllKeys(); q.onsuccess = () => res(q.result); }; }))).includes('rec:tamu:letter:alif'), 'delete removes the recording from storage'); ok(uploads.length === 0, 'still no upload after record & compare');
  await page.click('#exBack'); await page.waitForSelector('#adMur');

  // 4) report, share text, reminder, certificate
  await page.click('#adRep'); await page.waitForSelector('#exStats');
  const rt = await text();
  ok(/Practice sessions: [1-9]/.test(rt) && rt.includes('Practice time: about') && rt.includes('estimate'), 'weekly report shows sessions and an estimated time');
  ok(rt.includes('Streak: 1 days') || rt.includes('Streak: 1'), 'report shows the streak');
  ok(!/\bscore\b/i.test(rt), 'no score on the report');
  await page.evaluate(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
  await page.click('#exWa'); const opened = await page.evaluate(() => window.__opened);
  ok(opened.length === 1 && opened[0].startsWith('https://wa.me/?text=') && decodeURIComponent(opened[0]).includes('http://localhost:5199'), 'WhatsApp share opens a wa.me link with the text and the local link');
  ok(await page.locator('[data-cert]:not([disabled])').count() === 0, 'no certificate is available yet (nothing passed)');
  await page.fill('#exTime', '06:30'); await page.dispatchEvent('#exTime', 'change');
  ok(await page.evaluate(() => JSON.parse(localStorage.getItem('adult-reminder:tamu')).time) === '06:30', 'reminder time saved locally');
  await page.evaluate(() => { // seed all 6 surahs as memorised to reach the murajaah stage (the UI path was exercised above for one surah)
    const ids = { 1: 7, 112: 4, 113: 5, 114: 6, 108: 3, 103: 3 }, log = [];
    for (const [id, n] of Object.entries(ids)) for (let i = 1; i <= n; i++) log.push({ at: new Date().toISOString(), key: `${id}:${i}`, self: 'fluent', level: 2 });
    localStorage.setItem('murajaah:tamu', JSON.stringify(log));
  });
  await page.click('[data-track=child]'); await page.click('[data-track=adult]'); await page.waitForSelector('#adRep'); await page.click('#adRep'); await page.waitForSelector('[data-cert]:not([disabled])');
  ok(await page.locator('[data-cert]:not([disabled])').count() === 1, 'only the murajaah stage certificate is enabled');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-cert=murajaah]')]);
  const path = await dl.path(), head = require('node:fs').readFileSync(path).subarray(0, 8);
  ok(dl.suggestedFilename() === 'certificate-murajaah.png' && head.toString('hex') === '89504e470d0a1a0a', 'certificate downloads as a real PNG');
  await page.click('#exBack'); await page.waitForSelector('#adMur');

  // 5) usage signals reach the server and the Metrics tab
  const ev = await (await fetch(BASE + '/api/events?who=tamu')).json(), screens = new Set(ev.map((e) => e.screen));
  ok(['home', 'murajaah', 'surah', 'ayat', 'compare', 'report'].every((s) => screens.has(s)), 'screen events stored: ' + [...screens].join(','));
  const bad = await fetch(BASE + '/api/event', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ screen: '<script>' }) });
  ok(bad.status === 400, 'event with a free-text screen name is rejected');
  await page.click('[data-tab=metrics]'); await page.waitForSelector('table');
  ok((await page.locator('#app, body').first().innerText()).includes(D['usage.title']) && (await page.locator('body').innerText()).includes(D['usage.stops']), 'Metrics tab shows the adult usage signals');
  await page.click('[data-tab=child]');

  // 6) family voice: parent gate -> record a letter -> the child hears it as the example
  await page.click('[data-track=adult]'); await page.waitForSelector('#adProfiles'); await page.click('#adProfiles'); await page.waitForSelector('#adGate');
  const q = (await text()).match(/(\d+) \+ (\d+) =/); await page.fill('#adGate', String(Number(q[1]) + Number(q[2]))); await page.click('#adUnlock'); await page.waitForSelector('#adKidName');
  await page.fill('#adKidName', 'Aisyah'); await page.fill('#adKidBirth', '2019-05-01'); await page.check('#adKidConsent'); await page.click('#adKidAdd'); await page.waitForSelector('#adFamily');
  await page.click('#adFamily'); await page.waitForSelector('#fmGrid');
  ok(await page.locator('#fmGrid button').count() === 29, 'family voice lists 28 letters + 1 phrase');
  await page.click('#fmGrid [data-k=ba]'); await page.waitForSelector('#fmRec'); await page.click('#fmRec'); await page.waitForTimeout(2300); await page.click('#fmRec'); await page.waitForSelector('#fmPlay', { timeout: 8000 });
  await page.click('#fmBack'); await page.waitForSelector('#fmGrid .hk-pass');
  ok(await page.locator('#fmGrid .hk-pass').count() === 1, 'the recorded letter is marked');
  await page.click('#fmBack'); await page.waitForSelector('#adNew');
  await page.evaluate(() => { window.__played = []; const O = window.Audio; window.Audio = function (src) { window.__played.push(src); return new O(src); }; window.Audio.prototype = O.prototype; });
  await page.click('[data-track=child]'); await page.waitForSelector('#trLetters');
  await page.click('#trLetters [data-l=ba]'); await page.waitForTimeout(800);
  const played = await page.evaluate(() => window.__played);
  ok(played.some((s) => String(s).startsWith('blob:')), 'child taps ba: the family recording plays instead of the machine voice');
  await page.click('#trLetters [data-l=ta]'); await page.waitForTimeout(500);
  ok((await page.evaluate(() => window.__played)).length === played.length, 'a letter without a family recording does not play one (falls back)');

  // 7) delete data wipes the local audio, the log and the events
  await page.click('[data-track=adult]'); await page.waitForSelector('#adProfiles'); await page.click('#adProfiles'); await page.waitForSelector('#adNew');
  await page.click('[data-del=""]'); await page.waitForSelector('.res.pass');
  ok(await page.evaluate(() => localStorage.getItem('murajaah:tamu') === null && localStorage.getItem('adult-reminder:tamu') === null), 'deleting the guest removes the murajaah log and reminder');
  ok((await (await fetch(BASE + '/api/events?who=tamu')).json()).length === 0, 'and the usage events on the server');
  const keys2 = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('nura-audio', 1); r.onsuccess = () => { const q = r.result.transaction('clips').objectStore('clips').getAllKeys(); q.onsuccess = () => res(q.result); }; }));
  ok(!keys2.some((k) => k.startsWith('rec:tamu:')) && keys2.some((k) => k.startsWith('family:Aisyah:')), 'guest recordings gone; the child profile family voice is untouched');
  await page.waitForSelector('#adGate'); const q2 = (await text()).match(/(\d+) \+ (\d+) =/); await page.fill('#adGate', String(Number(q2[1]) + Number(q2[2]))); await page.click('#adUnlock'); await page.waitForSelector('[data-delkid=Aisyah]');
  await page.click('[data-delkid=Aisyah]'); await page.waitForSelector('.res.pass');
  const keys3 = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open('nura-audio', 1); r.onsuccess = () => { const q = r.result.transaction('clips').objectStore('clips').getAllKeys(); q.onsuccess = () => res(q.result); }; }));
  ok(keys3.length === 0, 'deleting the child profile removes its family voice');

  console.log('page errors:', errors.length ? errors : 'none'); ok(errors.length === 0, 'no page errors');
  await browser.close(); srv.kill();
})();
