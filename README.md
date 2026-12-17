# Nura Quran Lab (runnable prototype)

A test prototype for teaching Hijaiyah letters to children: **say it** (voice), **write it** (free-hand) and **trace it** (follow the dots), with a teacher tab to label results and a metrics tab. It is **not validated by a Quran teacher**: stroke order, tolerances and feedback sentences are drafts. Use it with adult test data only (see "Before you share it").

## Quick start (from the zip)

You need **Node.js 18 or newer** (https://nodejs.org, the LTS version). There is nothing to `npm install`.

1. Unzip the file and open a terminal in the folder.
2. Start it (open a terminal in the folder first: on macOS right-click the folder, **New Terminal at Folder**):
   - macOS / Linux: `./start.sh` (if it says "permission denied": `bash start.sh`)
   - Windows: double-click `start.bat` (needs Node 20.6+ to read `.env`)
   - any system: `node server.mjs`
3. Open **http://localhost:5180** in Chrome.
4. Use the `ID | EN` buttons for the language. Choose **Telusuri** (trace), **Tulis** (write), **Ucapkan** (say it) or **Kata** (trace a whole word), then tap a letter or word.

That is enough to try **Telusuri**, which needs no AI and no keys. Tulis and Ucapkan work in a reduced way without keys (below).

If the port is busy: `PORT=5181 ./start.sh` (Windows: `set PORT=5181` first).

## API keys (optional)

On the first run `start.sh` (or `start.bat`) copies the visible template `env.example` to `.env` and tells you so. Open `.env`, fill in what you have, then restart. A file name that starts with a dot is hidden by Finder on macOS: press Cmd+Shift+. in Finder to show it, or open it from a terminal in this folder with `open -e .env` (macOS) or `notepad .env` (Windows). You can also edit `env.example` and rename it to `.env` yourself. The steps to get each key are in the next section.

| Variable | What it switches on |
|---|---|
| `GEMINI_API_KEY` | Writing: Gemini reads the image and names the letter. Voice: Gemini listens. Teacher score (0-10 + comment) in the Guru tab. |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | A second voice judge (Azure Pronunciation Assessment). |
| `COACH=off` | Skips the teacher-score call. Halves the Gemini calls. |
| `PORT`, `DATA_DIR` | Port (default 5180) and where attempts are saved (default `data/`). |

Without keys: Telusuri works fully; Tulis is judged by simple rules only (dot count, dot position, order, direction), so it cannot tell similar letters apart; Ucapkan answers "not sure" every time, on purpose, because a fake "pass" would ruin the test. The page shows an "AI MATI" / "AI OFF" note when the writing AI is missing.

The free Gemini tier allows roughly 10 calls per minute (HTTP 429 above that), and one attempt makes up to 2 calls. If several people test at once, set `COACH=off`.

## How to get the API keys

All of this is optional. Do it only if you want the AI judges. Menus on these websites move around, so the steps are from memory of the consoles and may differ a little on your screen [Medium confidence]. Prices and free-tier limits change: read the pricing page before you rely on them.

Rules for `.env` (a plain text file in the app folder): one `NAME=value` per line, **no spaces, no quotes**, no `#` in front of the line you want active. Save it, then stop the app (Ctrl+C) and start it again. Never paste a key into chat, email or a screenshot.

### Gemini (Google AI Studio): needed for writing recognition, the teacher score and the voice judge

1. Open https://aistudio.google.com/apikey and sign in with a Google account.
2. Click **Create API key**. Pick an existing Google Cloud project or let it create one.
3. Copy the key into `.env`:
   ```
   GEMINI_API_KEY=your-key-here
   ```
4. Restart the app. The "AI MATI" (English: "AI OFF") note on the child screen should disappear.
5. Check it, if you want a direct test (macOS/Linux terminal). A list of model names means the key works, `400` or `403` means a bad key:
   ```bash
   curl -s "https://generativelanguage.googleapis.com/v1beta/models?key=YOUR_KEY" | grep '"name"' | head -5
   ```
6. The app uses the model `gemini-2.5-flash` by default. If a result in the Teacher tab says `gemini http 404`, that model is not available for your account: pick another name from the list in step 5 and set `GEMINI_MODEL=<name without the "models/" prefix>` in `.env`.

Things to know:
- There is a free tier with a per-minute limit (HTTP 429 when exceeded). One writing attempt makes 2 calls; set `COACH=off` in `.env` to make it 1.
- On the free tier, Google's terms may allow submitted content to be used to improve its products [Low confidence: check the current terms]. Do not send children's voice or drawings through a free key.
- Tapping a letter, the example sound and the whole Telusuri mode do not call Gemini, so they cost nothing.

### Azure Speech (Pronunciation Assessment): optional second voice judge

1. You need a Microsoft Azure account. New accounts usually need a credit or debit card for identity checks, even for free tiers [Medium confidence].
2. Open https://portal.azure.com, search for **Speech** (under Azure AI services) and click **Create**.
3. Fill in:
   - Subscription and Resource group (create a new group, for example `nura-lab`).
   - Region: pick one close to you, for example `southeastasia`. Write it down exactly.
   - Name: anything unique.
   - Pricing tier: **Free (F0)** if it is offered. The project report says the free tier is 5 audio hours per month [Medium confidence: confirm on the pricing page].
4. After the deployment finishes, open the resource and then **Keys and Endpoint** in the left menu.
5. Copy **KEY 1** and the **Location/Region** into `.env`. The region is the short code, not a URL:
   ```
   AZURE_SPEECH_KEY=your-key-here
   AZURE_SPEECH_REGION=southeastasia
   ```
6. Optional direct test (macOS/Linux). Text back means key and region match, `401` means they do not:
   ```bash
   curl -s -X POST "https://<REGION>.api.cognitive.microsoft.com/sts/v1.0/issueToken" -H "Ocp-Apim-Subscription-Key: <KEY>" -H "Content-Length: 0" | head -c 40
   ```
7. Restart the app, record a letter in **Ucapkan**, then open the **Guru** tab. The attempt should list an `azure` judge line. `azure http 401/403` = wrong key or region. `NoMatch` or `InitialSilenceTimeout` = Azure heard nothing usable, which is common for one very short letter and is a test finding, not an install error.

Things to know:
- Azure is for voice only. Writing and Telusuri do not use it.
- For Arabic, phoneme-level detail may come back empty. The app then notes `no phoneme detail`.
- Children's audio sent to Google or Microsoft needs written parent consent (report ch. 11). Test with adult voices.
- If a key leaks, delete or regenerate it in the same console where you created it.

### Check that the keys work

1. Start the app and open http://localhost:5180. With a Gemini key there is no "AI MATI / AI OFF" note.
2. In **Tulis**, pick *ba*, draw it with one dot below, tap **Selesai**. You should see a result after a few seconds.
3. Open **Guru**. The attempt shows the judges that ran (`rules`, `gemini-image`) and, below, the AI teacher box with a score. If only `rules` appears, the Gemini key is missing or wrong (check for spaces or quotes in `.env`, and that you restarted).

## Using it

- **Child tab**: four modes. Tapping a letter in the grid plays its sound. The sound is a browser machine voice (TTS) unless you put a real recording at `public/examples/<letter>.mp3` (for example `ba.mp3`); machine Arabic is not a valid reference for makhraj.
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
- `404 .../examples/ba.mp3` in the browser console: harmless. The app asks whether a recorded example sound exists and falls back to the machine voice.
- Windows window closes at once or complains about `--env-file`: your Node is probably older than 20.6. Install the current LTS from https://nodejs.org. [Medium confidence: not tested on Windows]
- The microphone does nothing: open the page as `http://localhost:5180`, not by IP address, and allow the microphone in Chrome.

## For the person who builds the zip

- `./make-zip.sh` writes `dist/nura-quran-lab-<date>.zip` (top folder `nura-quran-lab/`). It leaves out `.env`, `data/`, `.git`, `node_modules` and `dist`, and fails if the staged files contain a key-looking string.
- `node check.mjs` runs the logic tests (rules, trace scoring, i18n keys). `node e2e-trace.cjs <empty folder>` and `node e2e-word.cjs <empty folder>` are browser tests of Telusuri and Kata (needs `playwright-core` and Chrome; set `PLAYWRIGHT_CORE` to its path).
- Plan and reasoning: `PLAN.md`.

## Telusuri (trace) mode (15 Dec 2026)
- Third mode on the child screen. Layout and the shake animation follow `doc/hijaiyah_guide_latihan_menulis_huruf_arab.html`. No AI call: the template is the stroke data in `public/examples.js`, matching is in `public/trace.js` (start, end, direction, coverage, off-track), UI in `public/traceui.js`.
- Failures show one reason + one action (wrong start, reversed, stopped early, drifted). There is no "salah" counter, only a soft "coba lagi N×".
- Pen may lift between segments (jim, sin, sad, ain ... are several segments, like the reference app). Dots are tapped, in reference order (tsa: top, right, left).
- A deterministic 0-10 score is stored with the attempt (`kind: trace`) and shown only in the Guru tab. It is computed from the line the child actually drew (`strokeQuality` in `public/trace.js`): average drift from the template, smoothness (tremble/zigzag), extra path length (scribbling), start/end accuracy, minus 1 per retry (max 3). The saved image is the template in cream plus the child's real line, with rejected tries in thin red; rejected strokes are stored as `rejected`. All scales are guesses, uncalibrated.
- The guide file's tolerance (15.5% of canvas) accepted a stroke that stopped 20% early, so `TRACE_TOL` in `public/trace.js` is tighter (12%). Both are guesses: calibrate with real traces.
- Tests: `node check.mjs` (logic) and `node e2e-trace.cjs <empty folder>` (browser: all 28 letters traced exactly along their template must complete).

## Kata (word) mode (16 Dec 2026)
- Fourth mode: trace a whole word, letter by letter, right to left, on one wide canvas. Code is separate (`public/words.js`, `public/wordui.js`); the letter modes are unchanged. Server side, `kind: 'word'` is handled like `trace` (no AI, deterministic 0-10 score for the Guru tab only), and the Guru tab shows the word instead of a letter.
- Six words: رد (rad), زر (zar), ود (wud), دار (dar), ورد (ward), زاد (zad). They only use letters that never join the next letter (alif, dal, dzal, ra, zay, waw), so every letter keeps its stand-alone shape and the stroke data in `examples.js` is valid. Words with joining letters (most of Arabic) need new stroke data for the initial, medial and final forms of each letter and are not built. `node check.mjs` fails if a word uses a joining letter.
- This is drawing letters side by side in the right order, not yet writing real connected Arabic. Do not present it as "learning to write words" beyond these six.
- Meanings in `locales.js` (`word.m.*`) are drafts: a Quran teacher must confirm the word list and meanings. No harakat.
- The glyphs are smaller than in Telusuri (the canvas is shorter), so an exact trace scores 8-9 here and 10 there. Do not compare scores across the two modes. The tolerances are the same guesses as in Telusuri.
- The Sound button plays `public/examples/word-<id>.mp3` if it exists (for example `word-dar.mp3`), otherwise the browser's machine voice.
- Test: `node e2e-word.cjs <empty folder>` (all six words traced exactly must complete and be stored).

## Mode Dewasa, phase 1 (17 Dec 2026)
Built from `doc/2026-12-14/new feature.md`, phase 1 only. Phases 2-4 (harakat 84 items, placement test, guest profiles, Juz Amma, record-and-compare, reports, family voices) are not built.
- **Track switch** (Child | Adult) above the child screen, remembered in `localStorage` (`track`). The child path is unchanged. The first tab is now labelled "Latihan / Practice" instead of "Anak / Child" because it holds both tracks.
- **Adult home** (`public/adult.js`): today's mission (3 attempts on one pair; it keeps the pair of the first attempt of the day), streak, weekly target (adjustable, default 3 days), "continue" button, progress per pair, and the five open decisions from spec section 10 (`public/decisions.js`) listed as open. Logic is pure and tested in `public/adult-logic.js`. Guest profile: the name is optional, empty means "tamu"; rows are filtered by `track` and name, so a child's data never reaches the adult screens.
- **Tahsin Makhraj**: 8 groups in `public/pairs.js` (ث/س/ص, ح/ه, ع/ا, ق/ك, ذ/ز, ط/ت, ض/د, خ/غ). Per group a short makhraj explanation and, per letter, one correction (`pair.*.how`, `fix.*` in `locales.js`). **All of it is draft text, not validated by a Quran teacher**, and is labelled so on screen.
- Flow: hear the example (machine voice unless `public/examples/<letter>.mp3` exists; a badge says so) -> record -> play back -> press **Nilai bacaan** -> result. The recording leaves the page only on that press (spec section 10 decision 2 is open, so there is a visible placeholder note). Results: Pas / Hampir / Coba lagi / Belum yakin, with one instruction; no numeric score. The judges are the same as in Ucapkan (Gemini and/or Azure), so without keys the result is always "Belum yakin".
- **Where the four states come from**: the voice judges only return Pas, Hampir (a confident different letter) or Belum yakin. "Coba lagi" appears only for a recording problem (silent, quiet, clipped), shown before anything is sent. The correction shown for "Hampir" is the target letter's fixed text, not a diagnosis of what the user did wrong. For "Belum yakin" the hint is about re-recording, never a pronunciation guess.
- **Metrics tab**: the child table no longer counts adult rows. A new table shows per pair and per letter: false accept, false reject (new: AI said Hampir/Coba lagi, teacher said Benar), not-sure %, agreement, judge consistency, median latency and tokens. Consistency: the Teacher tab has a "Cek ulang juri" button on adult voice rows, which runs the judges again on the stored recording (`POST /api/rejudge`, spends API calls) and the Metrics tab counts differences. Cost in money is not computed because no price per token is filled in. Everything needs teacher labels before it means anything.
- **Not done from spec section 7**: usage signals (sessions per day, drop-off per menu, longest streak), and one central tolerance config file (that would touch the existing child code).
- Tests: `node check.mjs` (pairs data, streak, mission, pair status, voice metrics) and `node e2e-adult.cjs <empty folder>` (fake microphone and a FAKE Gemini on :5196, so it tests our wiring, not judge accuracy).

## Mode Dewasa, phase 2 (17 Dec 2026)

- **Harakat**: 28 letters x fathah/kasrah/dammah = 84 items. Tap a letter, record, press "Nilai bacaan". The judge now also checks the vowel (a/i/u), so "bi" for "ba" is not a Pas. A wrong vowel gets the vowel instruction, a wrong letter gets the letter instruction. Teacher recordings go in `public/examples/<letter>-<harakat>.mp3` (for example `ba-kasrah.mp3`); without a file the app uses a machine voice and says so on screen.
- **Placement test** (10 items: 3 letters, 3 hard pairs, 3 harakat, 1 short verse). The result is a skill map and a start point, not a score. The verse item is a self-report because no judge can assess a whole verse yet. "Murajaah" is only a text recommendation until phase 3.
- **Guest and profiles**: an adult can practise at once as "Tamu" (no form). After the first practice the home screen offers to save progress under a name (the guest rows are moved to that name). Several profiles per device, with a delete-data button. Child profiles (name, birth date, consent tick) are behind a simple arithmetic parent gate. This is a device convenience, not security: no password, localStorage only.
- Guru/Metrics tabs show harakat and placement rows. New endpoints: `GET /api/attempts?track=adult|child&who=`, `POST /api/rename-who`.
- Placeholders still open (spec section 10): validator teacher, cloud audio retention, price, consent text, icon. The consent line on the child profile form is a placeholder.
- Tests: `node check.mjs` and `node e2e-adult2.cjs <empty folder>` (fake microphone and a FAKE Gemini, so wiring only, not judge accuracy).

## Mode Dewasa, phase 3 and 4 (17 Dec 2026)

- **Murajaah Juz Amma**: Al-Fatihah, Al-Ikhlas, Al-Falaq, An-Nas, Al-Kautsar, Al-Asr (28 verses). Listen, record, then rate yourself (Lancar / Terbata-bata / Belum bisa). Hide levels: full text, first word only, no text, plus a peek button (a peeked verse is stored at level 0). A surah counts as memorised only when every verse's latest rating is Lancar with the text hidden. **This is a self-rating, not an AI judgement**: no judge here can assess a whole verse. **The Arabic text, transliteration and translations were typed from memory and are NOT checked against a mushaf or by a teacher.** Have a teacher verify `public/surah.js` before anyone relies on it.
- **Record & Compare**: record a letter or verse, see the waveform, play the example and your recording back to back, delete it. Stored in the browser (IndexedDB) per profile, never uploaded, no API key. The example waveform only exists when a teacher mp3 is present; a machine voice has none.
- **Mission and streak**: the home screen has a verse target (3 verses a day) next to the pair mission; murajaah days count for the streak. The reminder time is saved on the device and the reminder text is copyable; automatic WhatsApp/push sending is not built.
- **Weekly report**: sessions, estimated minutes (sessions are attempts closer than 30 min; this is an estimate), steady Pas items, items still Almost, streak, memorised surahs. WhatsApp share (wa.me link with the text) and a copy button. Stage certificates (PNG from a canvas) unlock when a stage's whole material is currently good (Tahsin: 8 steady pairs, Harakat: 84 Pas, Murajaah: 6 memorised). The limits are guesses and the certificate says "prototype draft".
- **Family voice** (child track): in Profiles, behind the parent gate, record the 28 letters and one short phrase for a child profile. The child then hears it as the example sound (teacher mp3 first, family voice instead of the machine voice). Stored only on the device.
- **Usage signals** (Metrics tab): sessions, active days, sessions per active day, days a mission was completed, longest streak, stop points (last screen of each session). Each screen open sends only a fixed screen name to `POST /api/event` (stored in `data/events.json`). Deleting a profile's data also removes its events, log, recordings and family voice.
- All adult-side thresholds live in `public/tolerances.js`. Still outside it: the judge rules in `server.mjs` and the recording-quality limits in `app.js`.
- Tests: `node check.mjs`, `node e2e-adult3.cjs <empty folder>` (fake microphone, no judge needed).
- Not built: automatic reminder sending, real payments or packages (spec section 10 decisions stay open), teacher voice recordings for harakat/verses, usage signals beyond the screen names above.

## i18n (15 Dec 2026): Indonesian + English
- Switch with the `ID | EN` buttons under the tabs. The choice is saved in `localStorage` (`lang`); the first visit follows the browser language (English only if the browser is English, otherwise Indonesian).
- All text lives in `public/locales.js` (flat keys, `id` is the source and fallback). `public/i18n.js` has `t(key, vars)`; `{name}` is replaced, a var value starting with `@` is another key, and a `key_one` form is used when `n` is 1.
- Messages made by the rules, the judges and the trace logic are stored as `{key, vars}` (`msg()`), not as text, and translated when shown. So an attempt saved in Indonesian reads correctly after switching to English. Rows saved before i18n hold plain text and are shown as they are.
- The trace teacher comment is stored as `{base, retries, reasons}` (`traceComment` / `traceCommentText` in `public/trace.js`).
- The Gemini coach comment and flaws are written in the language selected when the attempt was sent (`lang` is in the POST body), so they do not change when the UI language changes afterwards.
- Add a language: copy the `en` block in `public/locales.js`, translate it, add it to `LANGS` in `public/i18n.js` and a button in `index.html`. `node check.mjs` fails if a key or a `{placeholder}` is missing.
- English is a draft, not reviewed by a native speaker or a Quran teacher.
