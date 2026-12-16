// Browser test of the Kata (word) mode. Needs playwright-core (or set PLAYWRIGHT_CORE to its path) and Chrome.
// Run: node e2e-word.cjs /some/empty/folder   (starts its own server on :5199, no API key needed)
const { chromium } = require(process.env.PLAYWRIGHT_CORE || 'playwright-core');
const { spawn } = require('node:child_process');
const PROTO = __dirname, S = process.argv[2];
(async () => {
  const srv = spawn('node', [PROTO + '/server.mjs'], { env: { ...process.env, PORT: '5199', DATA_DIR: S + '/e2eworddata', COACH: 'off', GEMINI_API_KEY: '' }, stdio: 'ignore' });
  await new Promise((r) => setTimeout(r, 1200));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 393, height: 1300 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('response', (r) => r.status() >= 400 && !r.url().includes('/examples/') && errors.push(r.status() + ' ' + r.url()));
  await page.goto('http://localhost:5199/'); await page.waitForSelector('#modes');
  await page.click('[data-m=word]'); await page.waitForSelector('#wdCv');
  await page.uncheck('#wdAuto');
  const { words } = await page.evaluate(async () => ({ words: (await import('/words.js')).WORDS.map((w) => w.id) }));
  console.log('words in list:', await page.locator('#wdList button').count(), '| expected', words.length);
  const template = (id) => page.evaluate(async (id) => {
    const { buildTemplate } = await import('/wordui.js'), { WORDS } = await import('/words.js'), cv = document.querySelector('#wdCv'), r = cv.getBoundingClientRect();
    const T = buildTemplate(WORDS.find((w) => w.id === id), r.width, r.height);
    return { steps: T.steps.map((s) => (s.type === 'seg' ? { type: 'seg', pts: s.pts.map((p) => [p.x, p.y]) } : { type: 'dot', p: [s.p.x, s.p.y] })), w: r.width, h: r.height };
  }, id);
  const box = () => page.locator('#wdCv').boundingBox();
  const drag = async (pts) => { const b = await box(); await page.mouse.move(b.x + pts[0][0], b.y + pts[0][1]); await page.mouse.down(); for (const [x, y] of pts.slice(1)) await page.mouse.move(b.x + x, b.y + y); await page.mouse.up(); };
  const tap = async ([x, y]) => { const b = await box(); await page.mouse.click(b.x + x, b.y + y); };
  const msg = () => page.locator('#wdMsg').innerText();

  // behaviours on "dar" (dal, alif, ra): reversed first stroke, wrong tap
  await page.click('#wdList [data-w=dar]'); await page.waitForTimeout(80);
  let T = await template('dar');
  console.log('canvas px:', Math.round(T.w), 'x', Math.round(T.h), '| steps:', T.steps.length);
  await drag([...T.steps[0].pts].reverse()); console.log('dar reversed ->', JSON.stringify(await msg()), '| status:', await page.locator('#wdStroke').innerText());
  await drag(T.steps[0].pts); console.log('dar dal ok   ->', await page.locator('#wdStroke').innerText(), '| tries:', await page.locator('#wdTries').innerText());
  await drag(T.steps[2].pts); console.log('dar skipped to ra (wrong place) ->', JSON.stringify(await msg()), '| status:', await page.locator('#wdStroke').innerText());
  await page.screenshot({ path: S + '/word-mid.png' });
  await page.click('#wdReset');

  // every word traced exactly must complete and be stored
  const bad = [];
  for (const id of words) {
    await page.click(`#wdList [data-w="${id}"]`); await page.waitForTimeout(80);
    T = await template(id);
    for (const s of T.steps) { if (s.type === 'seg') await drag(s.pts); else await tap(s.p); }
    const shown = await page.locator('#wdBanner').isVisible();
    if (!shown) bad.push(id + ' (' + await page.locator('#wdStroke').innerText() + ' | ' + await msg() + ')');
    if (id === 'ward') await page.screenshot({ path: S + '/word-done.png' });
  }
  console.log('words that did NOT complete when traced exactly:', bad.length ? bad : 'none');
  console.log('progress badge:', await page.locator('#wdProgress').innerText());
  await page.waitForTimeout(500);
  const rows = await (await fetch('http://localhost:5199/api/attempts')).json();
  console.log('stored rows:', rows.length, '| kinds:', [...new Set(rows.map((r) => r.kind))], '| sample:', JSON.stringify({ letter: rows.at(-1)?.letter, word: rows.at(-1)?.word, score: rows.at(-1)?.coach?.score, verdict: rows.at(-1)?.verdict }));
  // Guru tab renders the word rows without errors
  await page.click('[data-tab=teacher], #nav button:nth-child(2)').catch(() => {});
  await page.waitForTimeout(500); await page.screenshot({ path: S + '/word-guru.png' });
  console.log('page errors:', errors.length ? errors : 'none');
  await browser.close(); srv.kill();
})();
