// Browser test of Mode Dewasa phase 2: placement test, harakat, guest -> named profile, parent gate. Fake microphone + FAKE Gemini (our wiring only, not judge accuracy).
// Run: node e2e-adult2.cjs /some/empty/folder   (starts its own server on :5199)
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { spawn } = require('node:child_process');
const http = require('node:http');
const PROTO = __dirname, S = process.argv[2], BASE = 'http://localhost:5199';
const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) process.exitCode = 1; };
const post = (url, body) => fetch(BASE + url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
(async () => {
  let current = { heard: 'unclear', vowel: 'unclear', confident: true };
  const fake = http.createServer((req, res) => { req.resume(); res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(current) }] } }], usageMetadata: { totalTokenCount: 50 } })); }).listen(5196);
  const srv = spawn('node', [PROTO + '/server.mjs'], { env: { ...process.env, PORT: '5199', DATA_DIR: S + '/e2eadult2data', COACH: 'off', GEMINI_API_KEY: 'fake', GEMINI_BASE: 'http://localhost:5196', AZURE_SPEECH_KEY: '' }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));
  const cfg = await (await fetch(BASE + '/api/config')).json(), say = (k) => cfg.letters[k].say;
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const bctx = await browser.newContext({ viewport: { width: 393, height: 1500 }, permissions: ['microphone'], locale: 'en-US' });
  const page = await bctx.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => r.status() >= 400 && !r.url().includes('/examples/') && errors.push(r.status() + ' ' + r.url()));
  page.on('dialog', (d) => d.accept());
  await page.goto(BASE + '/'); await page.waitForSelector('#modes');
  const D = await page.evaluate(async () => (await import('/locales.js')).DICT.en);
  const text = () => page.locator('#adult').innerText();
  const record = async () => { await page.click('#adRec'); await page.waitForTimeout(2600); await page.click('#adRec'); await page.waitForSelector('#adPlay:not(.hide)', { timeout: 8000 }); };
  const judge = async (answer) => { current = answer; await page.click('#adJudge'); await page.waitForSelector('#adRes'); return page.locator('#adRes').getAttribute('data-verdict'); };

  // 1) a brand-new adult sees the placement offer, no form
  await page.click('[data-track=adult]'); await page.waitForSelector('.ad-pairs');
  ok((await text()).includes(D['placement.offer.title']) && await page.locator('#adWho').count() === 0, 'new adult: placement offered at once, no name form in front');
  ok((await text()).includes(D['profile.guest']), 'runs as guest');

  // 2) placement: 9 judged items + 1 self-report. p5 (ha) heard as another letter, p8 (sin dammah) wrong vowel; everything else right.
  await page.click('#adPlaceStart');
  const plan = [['ba'], ['jim'], ['mim'], ['tsa'], ['ha', 'WRONG_LETTER'], ['qaf'], ['ba', 'kasrah'], ['sin', 'dammah', 'WRONG_VOWEL'], ['kaf', 'kasrah']];
  const VOW = { fathah: 'a', kasrah: 'i', dammah: 'u' };
  for (const [letter, harakat, flaw] of plan.map(([l, h, f]) => (h === 'WRONG_LETTER' ? [l, undefined, h] : [l, h, f]))) {
    await page.waitForSelector('#adRec'); await record();
    const heard = flaw === 'WRONG_LETTER' ? say('ha-kecil') : say(letter), vowel = harakat ? (flaw === 'WRONG_VOWEL' ? 'i' : VOW[harakat]) : undefined;
    await judge({ heard, vowel, confident: true });
    await page.click('#adNext');
  }
  await page.waitForSelector('#adAyat'); ok((await text()).includes(D['placement.ayat.note']), 'verse item says it is a self-report, not an AI judgement');
  await page.click('[data-v=fluent]'); await page.waitForSelector('.ad-list');
  const res = await text();
  ok(res.includes(D['placement.map.weak']) && res.includes(D['placement.map.strong']), 'skill map shows weak and strong areas');
  ok(res.includes(D['placement.rec.tahsin'].split('{')[0].trim()) && res.includes('ح / ه'), 'recommendation: Tahsin pair ح / ه (the weak pair comes first)');
  ok(!/\b\d+\s*\/\s*10\b/.test(res), 'no headline score on the result');
  const rows = await (await fetch(BASE + '/api/attempts?track=adult&who=tamu')).json();
  const pl = rows.filter((r) => r.context === 'placement');
  ok(pl.length === 9 && pl.filter((r) => r.harakat).length === 3 && pl.filter((r) => r.pair).length === 3, 'placement stored 9 adult rows (3 with harakat, 3 with a pair)');
  const wrongVowel = pl.find((r) => r.letter === 'sin' && r.harakat === 'dammah');
  ok(wrongVowel.verdict === 'almost' && wrongVowel.reasons.some((x) => /vowel i/.test(x)), 'wrong vowel is Almost with a vowel reason (not a false accept)');
  ok(pl.find((r) => r.letter === 'ha').verdict === 'almost', 'wrong letter is Almost');
  await page.click('#adHome'); await page.waitForSelector('.ad-pairs');
  const homeTxt = await text();
  ok(homeTxt.toLowerCase().includes(D['placement.startpoint'].toLowerCase()) && homeTxt.includes('ح / ه'), 'home keeps the start point');
  ok(homeTxt.includes(`${D['adult.mission.text'].split('{')[0].trim()}`) && (await page.locator('.ad-card', { hasText: D['adult.mission.title'] }).first().innerText()).includes('ح / ه'), 'home mission follows the recommendation');
  ok(homeTxt.includes('0 of 3 attempts'), 'placement rows do not count toward the mission');

  // 3) harakat: 28 per tab, vowel-aware judging, one instruction
  await page.click('#adHarakat'); await page.waitForSelector('#adGrid');
  ok(await page.locator('#adGrid button').count() === 28, 'harakat grid has 28 letters per harakat (x3 = 84 items)');
  await page.click('[data-h=kasrah]'); await page.waitForSelector('#adGrid');
  await page.click('#adGrid [data-k=ba]'); await page.waitForSelector('#adRec');
  ok((await page.locator('.tr-big').innerText()).includes('ِ'), 'kasrah mark is shown on the target');
  await record(); let v = await judge({ heard: say('ba'), vowel: 'i', confident: true });
  ok(v === 'pass', 'right letter + right vowel -> Pas');
  await page.click('#adNext'); await page.waitForSelector('#adRec'); await record();   // next letter: ta, kasrah
  v = await judge({ heard: say('ta'), vowel: 'a', confident: true }); let txt = await page.locator('#adOut').innerText();
  ok(v === 'almost' && txt.includes(D['harakat.fix.kasrah']), 'right letter, wrong vowel -> Almost + the kasrah instruction');
  await page.click('#adNext'); await page.waitForSelector('#adRec'); await record();   // tsa
  v = await judge({ heard: say('ta'), vowel: 'i', confident: true }); txt = await page.locator('#adOut').innerText();
  ok(v === 'almost' && txt.includes(D['fix.tsa']) && !txt.includes(D['harakat.fix.kasrah']), 'wrong letter, right vowel -> Almost + the letter instruction only (not the vowel one)');
  await page.click('#adNext'); await page.waitForSelector('#adRec'); await record();   // jim
  v = await judge({ heard: 'unclear', vowel: 'unclear', confident: true }); txt = await page.locator('#adOut').innerText();
  ok(v === 'not_sure' && txt.includes(D['adult.fix.notsure']), 'unclear -> Not sure, no guess');
  await page.click('#adBack'); await page.waitForSelector('#adGrid');
  const tab = await page.locator('#adTabs .on').innerText(); ok(tab.includes('Kasrah') && tab.includes('2/28'), 'progress per harakat is separate: Kasrah 2/28 (ba + kaf; ba counted once, latest attempt) (' + tab.replace(/\s+/g, ' ') + ')');
  ok((await page.locator('#adGrid .hk-pass').count()) === 2 && (await page.locator('#adGrid .hk-almost').count()) === 2 && (await page.locator('#adGrid .hk-trying').count()) === 1, 'grid colours: 2 Pas (ba, kaf), 2 Almost, 1 Not sure');
  await page.click('[data-h=fathah]'); await page.waitForSelector('#adTabs .on:has-text("Fathah")'); ok((await page.locator('#adGrid .hk-pass, #adGrid .hk-almost').count()) === 0, 'fathah tab is untouched by kasrah attempts');

  // 4) server validation for adult attempts
  const wav = Buffer.from('x').toString('base64');
  ok((await post('/api/attempt', { kind: 'voice', letter: 'ba', track: 'adult', harakat: 'sukun', wav })).status === 400, 'unknown harakat -> 400');
  ok((await post('/api/attempt', { kind: 'voice', letter: 'ba', track: 'adult', wav })).status === 400, 'adult attempt with no pair/harakat/placement context -> 400');
  ok((await post('/api/attempt', { kind: 'voice', letter: 'ba', track: 'adult', context: 'placement', wav })).status === 200, 'placement-context attempt is accepted');

  // 5) guest -> named profile keeps progress
  await page.click('[data-track=child]'); await page.click('[data-track=adult]'); await page.waitForSelector('.ad-pairs');
  ok(await page.locator('#adInvName').count() === 1, 'after the first practice the app invites the guest to save progress under a name');
  await page.fill('#adInvName', 'Budi'); await page.click('#adInvSave'); await page.waitForSelector('.ad-card b:text-is("Budi")');
  ok((await text()).includes('Budi'), 'profile name shown');
  const moved = await (await fetch(BASE + '/api/attempts?track=adult&who=Budi')).json(), left = await (await fetch(BASE + '/api/attempts?track=adult&who=tamu')).json();
  ok(moved.length >= 13 && left.length === 0, 'guest rows moved to Budi (' + moved.length + ' rows), none left on tamu');
  ok((await text()).toLowerCase().includes(D['placement.startpoint'].toLowerCase()) && await page.locator('#adPlaceStart').count() === 1, 'the placement result followed the name (shown as start point with a redo link)');
  ok((await page.locator('.ad-card', { hasText: D['adult.streak.title'] }).first().innerText()).includes(D['adult.streak.days_one']), 'streak continues under the new name');

  // 6) profiles screen + parent gate + deletion
  await page.click('#adProfiles'); await page.waitForSelector('#adNew');
  ok(await page.locator('#adGate').count() === 1 && await page.locator('#adKidName').count() === 0, 'child profiles are locked behind the parent gate');
  await page.fill('#adGate', '1'); await page.click('#adUnlock'); await page.waitForSelector('#adGate');
  ok((await page.locator('#adult').innerText()).includes(D['profile.parent.wrong']), 'wrong gate answer stays locked and says so');
  const q = (await page.locator('#adult').innerText()).match(/(\d+) \+ (\d+) =/); await page.fill('#adGate', String(Number(q[1]) + Number(q[2]))); await page.click('#adUnlock'); await page.waitForSelector('#adKidName');
  await page.fill('#adKidName', 'Aisyah'); await page.click('#adKidAdd'); await page.waitForSelector('#adKidName');
  ok((await page.locator('#adult').innerText()).includes(D['profile.consent.needed']), 'a child profile needs the consent tick');
  await page.fill('#adKidName', 'Aisyah'); await page.fill('#adKidBirth', '2019-05-01'); await page.check('#adKidConsent'); await page.click('#adKidAdd'); await page.waitForSelector('[data-usekid=Aisyah]');
  ok(await page.evaluate(() => localStorage.getItem('who')) === 'Aisyah', 'selecting a child profile sets the name the child screens use');
  await page.click('[data-track=child]'); await page.waitForSelector('#who');
  ok(await page.locator('#who').inputValue() === 'Aisyah' && await page.locator('#modes button').count() === 4, 'child screen shows that name; its 4 modes are unchanged');
  await page.click('[data-track=adult]'); await page.waitForSelector('.ad-pairs'); await page.click('#adProfiles'); await page.waitForSelector('#adNew');
  await page.click('[data-del=Budi]'); await page.waitForSelector('.res.pass');
  const gone = await (await fetch(BASE + '/api/attempts?track=adult&who=Budi')).json();
  ok(gone.length === 0 && await page.locator('[data-use=Budi]').count() === 0, 'deleting a profile removes its server rows and the profile');
  ok((await (await fetch(BASE + '/api/attempts?track=child&who=Aisyah')).json()).length === 0, 'child list endpoint returns no adult rows');

  await page.click('[data-tab=metrics]'); await page.waitForSelector('table');
  console.log('page errors:', errors.length ? errors : 'none'); ok(errors.length === 0, 'no page errors');
  await browser.close(); srv.kill(); fake.close();
})();
