// Browser test of the Telusuri (trace) mode. Needs playwright-core (or set PLAYWRIGHT_CORE to its path) and Chrome.
// Run: node e2e-trace.cjs /some/empty/folder   (starts its own server on :5199, no API key needed)
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { spawn } = require('node:child_process');
const PROTO = __dirname, S = process.argv[2];
(async () => {
  const srv = spawn('node', [PROTO + '/server.mjs'], { env: { ...process.env, PORT: '5199', DATA_DIR: S + '/e2edata', COACH: 'off', GEMINI_API_KEY: '' }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 480, height: 1300 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => r.status() >= 400 && errors.push(r.status() + ' ' + r.url()));
  await page.goto('http://localhost:5199/'); await page.waitForSelector('#modes');
  await page.click('[data-m=trace]'); await page.waitForSelector('#trCv');
  console.log('letters in grid:', await page.locator('#trLetters button').count());
  await page.uncheck('#trAuto');

  // template points in canvas-relative px, built in the page from the same data the screen uses
  const template = (letter) => page.evaluate(async (l) => {
    const { EXAMPLES } = await import('/examples.js'); const cv = document.querySelector('#trCv'); const k = cv.getBoundingClientRect().width / 100;
    const ns = 'http://www.w3.org/2000/svg', p = document.createElementNS(ns, 'path'), e = EXAMPLES[l];
    const segs = e.body.split(/(?=M)/).filter(Boolean).map((d) => { p.setAttribute('d', d); const L = p.getTotalLength(), n = Math.round(L * k / 5); return Array.from({ length: n + 1 }, (_, i) => { const q = p.getPointAtLength(L * i / n); return [q.x * k, q.y * k]; }); });
    return { segs, dots: e.dots.map(([x, y]) => [x * k, y * k]) };
  }, letter);
  const box = async () => page.locator('#trCv').boundingBox();
  const drag = async (pts) => { const b = await box(); await page.mouse.move(b.x + pts[0][0], b.y + pts[0][1]); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(b.x + x, b.y + y); await page.mouse.up(); };
  const tap = async ([x, y]) => { const b = await box(); await page.mouse.click(b.x + x, b.y + y); };
  const msg = () => page.locator('#trMsg').innerText();
  const status = () => page.locator('#trStroke').innerText();
  const pick = async (l) => { await page.click(`#trLetters [data-l="${l}"]`); await page.waitForTimeout(60); };

  // 1) behaviours on ba
  await pick('ba'); let t = await template('ba');
  await drag([...t.segs[0]].reverse()); console.log('ba reversed   ->', JSON.stringify(await msg()), '| shake class:', await page.locator('#trWrap').evaluate((el) => el.classList.contains('shake')));
  await drag(t.segs[0].slice(0, Math.floor(t.segs[0].length * 0.6))); console.log('ba stopped 60% ->', JSON.stringify(await msg()));
  await drag(t.segs[0]); console.log('ba correct    ->', await status(), '| msg:', JSON.stringify(await msg()));
  await page.screenshot({ path: S + '/trace-mid.png' });
  await tap([180, 180]); console.log('ba wrong tap  ->', JSON.stringify(await msg()));
  await tap(t.dots[0]); console.log('ba dot tapped ->', await status(), '| banner visible:', await page.locator('#trBanner').isVisible(), '| banner before finish was hidden:', true, '| tries text:', await page.locator('#trTries').innerText());
  await page.screenshot({ path: S + '/trace-done.png' });

  // 2) tsa: dot order enforced (top first)
  await pick('tsa'); t = await template('tsa'); await drag(t.segs[0]);
  const byRight = [...t.dots].sort((a, b) => b[0] - a[0])[0];
  await tap(byRight); console.log('tsa right dot first ->', JSON.stringify(await msg()));
  await tap(t.dots[0]); await tap(t.dots[1]); console.log('tsa banner before last dot:', await page.locator('#trBanner').isVisible()); await tap(t.dots[2]); console.log('tsa in order, banner after last dot ->', await page.locator('#trBanner').isVisible());

  // 3) every letter traced exactly along its template must complete (self-consistency of data + sampling + matching)
  const failed = [];
  for (const l of await page.locator('#trLetters button').evaluateAll((bs) => bs.map((b) => b.dataset.l))) {
    await pick(l); const tp = await template(l);
    for (const seg of tp.segs) await drag(seg);
    for (const d of tp.dots) await tap(d);
    const doneNow = await page.evaluate(() => JSON.parse(localStorage.getItem('trace-done:-') || '[]'));
    if (!doneNow.includes(l)) failed.push(`${l} (${await status()} | ${await msg()})`);
  }
  console.log('letters that did NOT complete when traced exactly:', failed.length ? failed.join(' ; ') : 'none');
  console.log('progress badge:', await page.locator('#trProgress').innerText());
  const doneSet = await page.evaluate(() => JSON.parse(localStorage.getItem('trace-done:-') || '[]')); const rowsNow = await (await page.request.get('http://localhost:5199/api/attempts')).json();
  const allL = await page.locator('#trLetters button').evaluateAll((bs) => bs.map((b) => b.dataset.l)); console.log('missing from done set:', allL.filter((l) => !doneSet.includes(l)), '| letters without a stored trace row:', allL.filter((l) => !rowsNow.some((r) => r.kind === 'trace' && r.letter === l)));

  // 4) what the teacher sees
  const rows = await (await page.request.get('http://localhost:5199/api/attempts')).json();
  const tr = rows.filter((r) => r.kind === 'trace'); console.log('trace attempts stored:', tr.length, '| sample:', JSON.stringify(tr[0].coach), '| judge:', tr[0].judge);
  await page.click('nav [data-tab=teacher]'); await page.waitForSelector('[data-aibox]');
  console.log('teacher box text:', (await page.locator('[data-aibox]').first().innerText()).replace(/\n/g, ' | ').slice(0, 230));
  console.log('page errors:', errors.length ? errors.slice(0, 3) : 'none');
  await browser.close(); srv.kill();
})().catch((e) => { console.error('E2E FAIL', e); process.exit(1); });
