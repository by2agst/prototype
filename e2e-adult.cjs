// Browser test of Mode Dewasa phase 1. Needs playwright-core (or set PLAYWRIGHT_CORE) and Chrome. Uses a fake microphone and an in-process FAKE Gemini,
// so it checks our own wiring (verdict mapping, one instruction, privacy of the adult list, metrics) and says NOTHING about real judge accuracy.
// Run: node e2e-adult.cjs /some/empty/folder   (starts its own server on :5199)
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { spawn } = require('node:child_process');
const http = require('node:http');
const PROTO = __dirname, S = process.argv[2];
const ok = (cond, what) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) process.exitCode = 1; };
(async () => {
  let heard = 'unclear', confident = true, geminiCalls = 0;
  const fake = http.createServer((req, res) => { geminiCalls++; req.resume(); res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ heard, confident }) }] } }], usageMetadata: { totalTokenCount: 111 } })); }).listen(5196);
  const srv = spawn('node', [PROTO + '/server.mjs'], { env: { ...process.env, PORT: '5199', DATA_DIR: S + '/e2eadultdata', COACH: 'off', GEMINI_API_KEY: 'fake', GEMINI_BASE: 'http://localhost:5196', AZURE_SPEECH_KEY: '' }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] });
  const ctxb = await browser.newContext({ viewport: { width: 393, height: 1500 }, permissions: ['microphone'], locale: 'en-US' });
  const page = await ctxb.newPage();
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => r.status() >= 400 && !r.url().includes('/examples/') && errors.push(r.status() + ' ' + r.url()));
  const BASE = 'http://localhost:5199';
  const cfg = await (await fetch(BASE + '/api/config')).json();
  const dict = await page.goto(BASE + '/').then(() => page.evaluate(async () => (await import('/locales.js')).DICT.en));
  await page.waitForSelector('#modes');

  // 1) track switch, remembered, child path intact
  ok(await page.locator('#trackSwitch button').count() === 2, 'track switch has Child and Adult');
  await page.click('[data-track=adult]'); await page.waitForSelector('.ad-pairs');
  await page.reload(); await page.waitForSelector('.ad-pairs'); ok(true, 'adult track is remembered after reload');
  ok(await page.locator('.ad-pair').count() === 8, 'home lists the 8 pair groups');
  ok((await page.locator('#adult .tr-shell').innerText()).includes(dict['adult.streak.none']), 'streak says none before any practice');
  await page.click('[data-track=child]'); await page.waitForSelector('#modes'); ok(await page.locator('#modes button').count() === 4, 'child path still has its 4 modes');
  await page.click('[data-track=adult]'); await page.waitForSelector('.ad-pairs');

  // 2) practise tsa/sin/sad: pass, almost, not sure
  await page.click('.ad-pair >> nth=0'); await page.waitForSelector('#adRec');
  const record = async () => { await page.click('#adRec'); await page.waitForTimeout(2600); await page.click('#adRec'); await page.waitForSelector('#adPlay:not(.hide)', { timeout: 8000 }); };
  await record();
  const judgeVisible = await page.locator('#adJudge').isVisible();
  ok(judgeVisible, 'after recording, the judge button is offered (fake mic passed the quality check)');
  ok(geminiCalls === 0, 'nothing was sent to the judge before the button was pressed (calls: ' + geminiCalls + ')');
  heard = cfg.letters.tsa.say; confident = true;
  await page.click('#adJudge'); await page.waitForSelector('#adRes');
  let txt = await page.locator('#adOut').innerText();
  ok(await page.locator('#adRes').getAttribute('data-verdict') === 'pass' && txt.includes(dict['adult.verdict.pass']), 'heard the target -> Pas');
  ok(!/\d/.test(txt), 'no number on the result screen');
  await page.click('#adNext'); await page.waitForSelector('#adRec'); await record();
  heard = cfg.letters.tsa.say; // target is now sin, judge hears tsa
  await page.click('#adJudge'); await page.waitForSelector('#adRes');
  txt = await page.locator('#adOut').innerText();
  ok(await page.locator('#adRes').getAttribute('data-verdict') === 'almost' && txt.includes(dict['fix.sin']), 'heard another letter -> Almost + the one correction for sin');
  ok(!txt.includes(dict['fix.tsa']) && !txt.includes(dict['fix.sad']), 'only one instruction is shown');
  await page.click('#adNext'); await page.waitForSelector('#adRec'); await record();
  confident = false;
  await page.click('#adJudge'); await page.waitForSelector('#adRes');
  txt = await page.locator('#adOut').innerText();
  ok(await page.locator('#adRes').getAttribute('data-verdict') === 'not_sure' && txt.includes(dict['adult.fix.notsure']) && !txt.includes(dict['fix.sad']), 'unsure judge -> Not sure with a recording hint, no pronunciation guess');

  // 3) stored rows, privacy of the adult list, rejudge
  const all = await (await fetch(BASE + '/api/attempts')).json();
  const mine = all.filter((a) => a.track === 'adult');
  ok(mine.length === 3 && mine.every((a) => a.pair === 'tsa-sin-sad' && a.kind === 'voice' && a.who === 'tamu'), '3 adult rows stored with pair and guest profile');
  await fetch(BASE + '/api/attempt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'voice', letter: 'ba', who: 'kid-1', wav: Buffer.from('x').toString('base64') }) });
  const listed = await (await fetch(BASE + '/api/attempts?track=adult&who=tamu')).json();
  ok(listed.length === 3 && listed.every((a) => a.track === 'adult' && !('strokes' in a)), 'adult list returns only adult rows (a child row exists but is not returned)');
  ok((await fetch(BASE + '/api/attempt', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'writing', letter: 'ba', track: 'adult', pair: 'qaf-kaf', png: 'data:image/png;base64,AA==', strokes: [] }) })).status === 400, 'adult attempt must be voice on a letter of the pair (else 400)');
  heard = cfg.letters.tsa.say; confident = true; // judge now answers differently from the first run of the third row (which was not sure)
  const rj = await (await fetch(BASE + '/api/rejudge', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: mine[2].id }) })).json();
  ok(rj.ok === true && rj.same === false, 're-check stores a second verdict and flags the difference');
  for (const [i, label] of [[0, 'correct'], [1, 'correct'], [2, 'wrong']]) await fetch(BASE + '/api/label', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: mine[i].id, label }) });

  // 4) home reflects the practice; teacher + metrics render
  await page.click('#adBack, [data-track=adult]').catch(() => {}); await page.waitForSelector('.ad-pairs');
  const home = await page.locator('#adult .tr-shell').innerText();
  ok(home.includes('3 of 3') && home.includes(dict['adult.mission.done']), 'mission shows 3 of 3 and done');
  ok(home.includes(dict['adult.streak.days_one']), 'streak is 1 day');
  await page.click('[data-tab=teacher]'); await page.waitForSelector('[data-aibox]');
  ok((await page.locator('#app').innerText()).includes(dict['teacher.rejudge.diff']), 'teacher tab shows the re-check difference');
  await page.click('[data-tab=metrics]'); await page.waitForSelector('table');
  const mtxt = await page.locator('#app').innerText();
  ok(mtxt.includes(dict['metrics.adult.title']) && mtxt.includes(dict['metrics.col.fr']), 'metrics tab has the adult per-pair table with false reject');
  await page.screenshot({ path: S + '/adult-metrics.png', fullPage: true });
  await page.click('[data-tab=child]'); await page.waitForSelector('.ad-pairs'); await page.screenshot({ path: S + '/adult-home.png', fullPage: true });
  console.log('page errors:', errors.length ? errors : 'none'); ok(errors.length === 0, 'no page errors');
  await browser.close(); srv.kill(); fake.close();
})();
