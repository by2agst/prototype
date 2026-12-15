# Nura Quran Lab (runnable prototype)

Plan and reasoning: `PLAN.md`. No `npm install` needed (Node 18+, zero dependencies).

```bash
cd prototype
node check.mjs          # rule judge self-check
node server.mjs         # http://localhost:5180
GEMINI_API_KEY=... node server.mjs   # optional real voice judge (untested)
```

Tabs: **Anak** (record a letter sound / write a letter free-hand), **Guru** (play or view each attempt, tap Benar / Hampir / Salah), **Metrik** (false accept, Not sure %, agreement, confusion table, latency).
Data lands in `prototype/data/` (`attempts.json`, `audio/*.wav`, `img/*.png`). Delete the folder to reset.

## Test on a phone
The microphone only works on `localhost` or HTTPS. A phone opening `http://<laptop-ip>:5180` will not get the mic. Use an HTTPS tunnel (e.g. `cloudflared tunnel --url http://localhost:5180`) and open that URL. Writing works over plain HTTP.

## What is real and what is not
- Writing judge: real, rule-based (dot count/position, order, direction, rough proportion). It cannot tell ba from jim, and it does not check curve shape. Tolerances in `public/rules.js` are guesses, not teacher-approved.
- Voice judge: none by default, so every voice attempt returns "Not sure". That is deliberate: a fake "Pass" would poison the test. With `GEMINI_API_KEY` it asks Gemini a closed question and only a confident exact match counts as Pass. Not verified against the live API.
- Not built: Azure judge, parent consent flow, parent gate, example audio, tracing mode, teacher queue/WhatsApp, 28 letters.
- Feedback sentences are drafts pending Quran-teacher approval.

## 28 letters, teacher score, rate limit (15 Dec 2026)
- All 28 letters are selectable. alif, ba, ta, tsa, ha, kha, dal, dzal, ra, zay, sin, syin, ain, kaf, nun, lam, ya have animated examples extracted from the reference frames in `doc/arah_huruf`; jim and mim are hand-redrawn from user images; sad, dad, tha, zha, ghain, fa, qaf, waw, ha-kecil show a ghost letter and a written tip only (their strokes loop or cross, extraction was unreliable).
- Letters beyond the first six have no shape rule: rules check dot count, dot position and "dots last", the shape comes from the Gemini image recogniser.
- Teacher score (0-10 + comment) is made by a second Gemini call after the child gets the verdict. Visible only in the Guru tab, never to the child.
- Free-tier Gemini is limited per minute (HTTP 429). One attempt = 2 calls. Set `COACH=off` to halve the calls; the judge call is never retried.
- Voice with Gemini alone is weak for similar sounds (see the 15 Dec test numbers in the daily notes). Use Azure and real recordings before trusting it.

## Telusuri (trace) mode (15 Dec 2026)
- Third mode on the child screen. Layout and the shake animation follow `doc/hijaiyah_guide_latihan_menulis_huruf_arab.html`. No AI call: the template is the stroke data in `public/examples.js`, matching is in `public/trace.js` (start, end, direction, coverage, off-track), UI in `public/traceui.js`.
- Failures show one reason + one action (wrong start, reversed, stopped early, drifted). There is no "salah" counter, only a soft "coba lagi N×".
- Pen may lift between segments (jim, sin, sad, ain ... are several segments, like the reference app). Dots are tapped, in reference order (tsa: top, right, left).
- A deterministic 0-10 score is stored with the attempt (`kind: trace`) and shown only in the Guru tab. It is computed from the line the child actually drew (`strokeQuality` in `trace.js`): average drift from the template, smoothness (tremble/zigzag), extra path length (scribbling), start/end accuracy, minus 1 per retry (max 3). The saved image is the template in cream plus the child's real line, with rejected tries in thin red; rejected strokes are stored as `rejected`. All scales are guesses, uncalibrated.
- The guide file's tolerance (15.5% of canvas) accepted a stroke that stopped 20% early, so `TRACE_TOL` in `trace.js` is tighter (12%). Both are guesses: calibrate with real traces.
- Tests: `node check.mjs` (logic) and `node e2e-trace.cjs <empty folder>` (browser: all 28 letters traced exactly along their template must complete).

## i18n (15 Dec 2026): Indonesian + English
- Switch with the `ID | EN` buttons under the tabs. The choice is saved in `localStorage` (`lang`); the first visit follows the browser language (English only if the browser is English, otherwise Indonesian).
- All text lives in `public/locales.js` (flat keys, `id` is the source and fallback). `public/i18n.js` has `t(key, vars)`; `{name}` is replaced, a var value starting with `@` is another key, and a `key_one` form is used when `n` is 1.
- Messages made by the rules, the judges and the trace logic are stored as `{key, vars}` (`msg()`), not as text, and translated when shown. So an attempt saved in Indonesian reads correctly after switching to English. Rows saved before i18n hold plain text and are shown as they are.
- The trace teacher comment is stored as `{base, retries, reasons}` (`traceComment` / `traceCommentText` in `trace.js`).
- The Gemini coach comment and flaws are written in the language selected when the attempt was sent (`lang` is in the POST body), so they do not change when the UI language changes afterwards.
- Add a language: copy the `en` block in `locales.js`, translate it, add it to `LANGS` in `i18n.js` and a button in `index.html`. `node check.mjs` fails if a key or a `{placeholder}` is missing.
- English is a draft, not reviewed by a native speaker or a Quran teacher.
