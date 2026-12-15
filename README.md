# Nura Quran Lab (runnable prototype)

A test prototype for teaching Hijaiyah letters to children: **say it** (voice), **write it** (free-hand) and **trace it** (follow the dots), with a teacher tab to label results and a metrics tab. It is **not validated by a Quran teacher**: stroke order, tolerances and feedback sentences are drafts. Use it with adult test data only (see "Before you share it").

## Quick start (from the zip)

You need **Node.js 18 or newer** (https://nodejs.org, the LTS version). There is nothing to `npm install`.

1. Unzip the file and open a terminal in the folder.
2. Start it:
   - macOS / Linux: `./start.sh`
   - Windows: double-click `start.bat` (needs Node 20.6+ to read `.env`)
   - any system: `node server.mjs`
3. Open **http://localhost:5180** in Chrome.
4. Use the `ID | EN` buttons for the language. Choose **Telusuri** (trace), **Tulis** (write) or **Ucapkan** (say it), then tap a letter.

That is enough to try **Telusuri**, which needs no AI and no keys. Tulis and Ucapkan work in a reduced way without keys (below).

If the port is busy: `PORT=5181 ./start.sh` (Windows: `set PORT=5181` first).

## API keys (optional)

On the first run `start.sh` copies `.env.example` to `.env`. Open `.env` and fill in what you have, then restart. `API-KEYS.md` explains how to get each key.

| Variable | What it switches on |
|---|---|
| `GEMINI_API_KEY` | Writing: Gemini reads the image and names the letter. Voice: Gemini listens. Teacher score (0-10 + comment) in the Guru tab. |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | A second voice judge (Azure Pronunciation Assessment). |
| `COACH=off` | Skips the teacher-score call. Halves the Gemini calls. |
| `PORT`, `DATA_DIR` | Port (default 5180) and where attempts are saved (default `data/`). |

Without keys: Telusuri works fully; Tulis is judged by simple rules only (dot count, dot position, order, direction), so it cannot tell similar letters apart; Ucapkan answers "not sure" every time, on purpose, because a fake "pass" would ruin the test. The page shows a red "AI OFF" note when the writing AI is missing.

The free Gemini tier allows roughly 10 calls per minute (HTTP 429 above that), and one attempt makes up to 2 calls. If several people test at once, set `COACH=off`.

## Using it

- **Child tab**: three modes. Tapping a letter in the grid plays its sound. The sound is a browser machine voice (TTS) unless you put a real recording at `public/examples/<letter>.mp3` (for example `ba.mp3`); machine Arabic is not a valid reference for makhraj.
- **Teacher tab**: every attempt with its image or audio, the AI verdict and score, and buttons Correct / Almost / Wrong. Label first, then compare. There are delete buttons, including bulk delete.
- **Metrics tab**: false accept (AI says pass, teacher says wrong, the most dangerous error), not-sure rate, agreement, a confusion table and AI score vs teacher label. These numbers mean nothing until a teacher has labelled attempts.
- Saved data is in `data/` (`attempts.json`, `audio/*.wav`, `img/*.png`). Delete the folder to reset.

## Before you share it

- **There is no login.** Anyone who can open the page can read and delete every attempt and use your API keys. Run it on your own computer, or put it behind a password or a private network before giving anyone a link.
- Do not record children without written parent consent (report ch. 11). Test with adults.
- Never commit or send `.env`. `make-zip.sh` leaves it out and aborts if it finds a key-looking string.

## On a phone

The microphone works only on `localhost` or HTTPS. On the same computer that is fine. A phone opening `http://<computer-ip>:5180` gets no microphone (writing and tracing still work). For the mic on a phone, use an HTTPS tunnel, for example `cloudflared tunnel --url http://localhost:5180`, and open the URL it prints.

## What is real and what is not

- Writing judge: rules (dots, order, direction, rough proportion) plus Gemini image recognition. Both must agree for a pass. Tolerances in `public/rules.js` are guesses.
- Voice with Gemini alone is weak for similar sounds (in my test with machine voices only 11 of 28 letters were heard correctly, with zero false accepts). Use Azure and real recordings before trusting it.
- Telusuri: deterministic matching and a 0-10 line-quality score for teachers and parents only (details below). All scales are guesses until compared with teacher labels.
- All 28 letters have stroke data and an animated example. Stroke order and direction come from reference frames and a reference app, not from a teacher.
- Hamzah and lam-alif are not included. There is no parent consent flow or parent gate.
- English text is a draft, not reviewed by a native speaker.

## Troubleshooting

- `node: command not found`: install Node.js (LTS) and open a new terminal.
- Blank page or "AI OFF" note: the page loads, but keys are missing in `.env` (restart after editing it).
- Many "not sure" results right after a few attempts: Gemini rate limit; wait a minute or set `COACH=off`.
- The microphone does nothing: open the page as `http://localhost:5180`, not by IP address, and allow the microphone in Chrome.

## For the person who builds the zip

- `./make-zip.sh` writes `dist/nura-quran-lab-<date>.zip` (top folder `nura-quran-lab/`). It leaves out `.env`, `data/`, `.git`, `node_modules` and `dist`, and fails if the staged files contain a key-looking string.
- `node check.mjs` runs the logic tests (rules, trace scoring, i18n keys). `node e2e-trace.cjs <empty folder>` is a browser test of Telusuri (needs `playwright-core` and Chrome; set `PLAYWRIGHT_CORE` to its path).
- Plan and reasoning: `PLAN.md`.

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
