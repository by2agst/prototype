# Prototype plan: Nura Quran Lab (AI voice + writing feedback)

Source: `doc/ai-quran.pdf` (Robby, 10 Dec 2026, 27 pages). Related: `doc/team 26-12-09/rencana-frame-figcraft-quran-ai.md` (frames Q.01-Q.09), `design/github-tracing-huruf-arab-2026-12-09.md`, existing tracing code in `ai-kids-books-deploy/web/src/utils/arabicWriter/`.

## 1. What the report actually says (condensed)

- Success is decided by teacher-labelled data from real children, not by language or model. That data does not exist yet, and neither does the validator teacher.
- Scope is Level 1 only: single letters + basic harakat (28 x 3 = 84 sounds). First test uses 6 letters: alif, ba, ta, tsa, jim, mim.
- Every judge returns a closed-task answer (target letter is known): Pass / Almost / Not sure (+ "Try again" for bad audio). Never numeric scores for children.
- A false accept (AI says Pass, teacher says wrong) is the worst error. Threshold is one-sided: prefer "Not sure".
- Writing = recognise (which letter) + judge (dots, order, direction). Dots and order are rules on stroke data, not ML.
- Order of work: use ready-made first (Azure, Gemini/GPT-4o, ML Kit, stroke rules), train a model (CNN / closed classifier) only if numbers say so.
- Architecture: PWA on the phone, all AI calls through a backend (keys never on device), DeepSeek only for wording.

## 2. What the prototype is

A test harness, not a polished feature. Chapter 12 asks one question: does the AI's judgement agree with a teacher's, for children 5-8? So the prototype must do three things:

1. Let a child (or adult stand-in) record and write the 6 letters, on a real phone.
2. Run several candidate judges on the same attempt and store every result.
3. Let a teacher label each attempt, then show agreement, false accept rate, hard-pair errors, "Not sure" %, latency, and cost.

The child-facing screens follow Q.01-Q.09, but they are the thin layer. The labelling page and the metrics page are the real deliverable.

Out of scope: auth, payments, parent gate polish, 28 letters, connected letters, tajwid beyond Level 1, own-trained models, native/Capacitor, WhatsApp notifications.

## 3. Stack (lazy but portable)

| Part | Choice | Why |
|---|---|---|
| App | Vite + React 19 + TypeScript + Tailwind, folder `prototype/app` | Same stack as `web/`, so Q screens and `arabicWriter` port back by copy |
| Backend | One Node file (`prototype/server/index.ts`, Hono or Express) | Holds API keys, proxies Azure/Gemini/DeepSeek, saves attempts. No framework beyond that |
| Storage | Local folder on disk: `data/attempts/<id>/{audio.wav, strokes.json, result.json}` + `labels.json` | Skip database for 20-30 children. Export = zip the folder |
| Audio | MediaRecorder with `isTypeSupported` negotiation, then decode in browser and encode 16 kHz mono 16-bit WAV before upload | Avoids the Android-works / iPhone-breaks trap (report 7.2) with no server transcoding |
| Writing | Pointer Events + canvas, strokes stored as point + timestamp arrays | Same data the tracing demo already uses |

Judges plug in behind two interfaces, so adding or dropping one is one file:

```ts
type Verdict = 'pass' | 'almost' | 'not_sure' | 'try_again';
interface VoiceJudge   { id: string; judge(wav: Blob, target: SoundTarget): Promise<{ verdict: Verdict; confidence: number; raw: unknown; ms: number; costIdr: number }> }
interface WritingJudge { id: string; judge(strokes: Stroke[], image: Blob, target: Letter): Promise<{ verdict: Verdict; letter?: string; confidence: number; reasons: string[]; raw: unknown; ms: number; costIdr: number }> }
```

## 4. Phases

Each phase ends with something runnable. Phases 1-2 need no decisions from management.

### Phase 0 - Unblock (1 day, parallel to everything)
- Write `prototype/DECISIONS.md` with defaults so work does not stall: cloud allowed only for adult test voices until written parent consent exists; audio stored locally on the test server; Quran treated as a module (affects nothing in the prototype).
- Ask for the validator teacher name (report Decision 2). Without this, Phase 5 has no labels.
- Draft the parent consent text (report Ch. 11). Blocks any child recording, not the build.

### Phase 1 - Voice capture (2-3 days)
1. Mic permission flow behind a simple parent gate (press-and-hold), refusal falls back to listen-only mode.
2. Record with format negotiation, cap duration (e.g. 5 s).
3. Quality check with Web Audio: silence, too quiet, clipping, noisy. Fail = "try again" with a one-line hint, never sent to a judge.
4. Encode to 16 kHz mono WAV, upload to server, store.
5. Screens Q.01, Q.02, Q.09. Example audio per letter: placeholder clips, flagged "not teacher-recorded".
Check: record on Android Chrome and iPhone Safari, both produce a valid WAV on the server.

### Phase 2 - Writing capture + rules (3-4 days)
1. Copy `arabicWriter` (data, geometry, match, render) into the app. Keep the "machine guess, not validated" warning visible.
2. Tracing mode = the existing demo, restricted to the 6 letters.
3. Free-writing mode: empty canvas, strokes recorded with timing.
4. Stroke-rule judge for free writing: stroke count, direction of body (right to left), body before dots, dot count and above/below position, loose proportions. Tolerances live in one `tolerances.json` so the teacher can change them without code.
5. Screens Q.06, Q.07.
Check: ba with 1 dot below = pass; ba with 2 dots = "that is ya"; ba with dot above = "that is nun"; dot drawn first = order hint. Write these as a small table-driven test.

### Phase 3 - Ready-made judges (3-4 days)
Voice, all behind the backend:
- Azure Pronunciation Assessment, locale `ar-SA`, with reference text. Log whether phoneme fields come back empty (report 8.1 says they may).
- Gemini audio, closed prompt: "is this sound ba, ta, or tsa?" with fixed JSON output, temperature 0, run twice to measure consistency.
- Optional comparison: Whisper (expected to hide errors, report 8.2).
Writing:
- Gemini or Claude image call for letter recognition (closed prompt, JSON out), combined with the rule judge.
- ML Kit and the own CNN are skipped for now (native wrapper / needs data).
Each attempt runs through every enabled judge in parallel; all raw results are saved.
Check: one attempt shows N verdicts side by side with latency and cost.

### Phase 4 - Decision layer and child feedback (2 days)
1. Combine judges into one verdict, one-sided: Pass only when judges agree and confidence is above the threshold; any disagreement or low confidence = Not sure.
2. Thresholds in `thresholds.json`, committed before the first real test and not edited after (report Stage 4).
3. Feedback sentences from a fixed sentence bank (`feedback-bank.json`), keyed by letter + error type. Draft in Indonesian, marked "pending teacher approval". DeepSeek only rephrases, never decides.
4. Screens Q.03, Q.04, Q.05, and the Not sure queue entry.

### Phase 5 - Labelling and metrics (3 days)
1. Teacher page: list of attempts, play audio or view strokes + image, buttons Correct / Almost / Wrong plus a free-text reason. Works on a phone, one tap per attempt.
2. Metrics page, per judge: agreement with teacher, false accept rate (overall and per hard pair: tsa/sa, ha/ha, ain/alif, qaf/kaf as soon as those letters are added), Not sure %, confusion matrix for writing (dot group ba/ta/tsa/nun/ya first), median latency, cost per attempt.
3. Export CSV + the raw folder.
4. Screen Q.08 as the parent/teacher report, using real data.
Check: 10 fake labelled attempts produce a metrics table that matches a hand calculation.

### Phase 6 - Field test (needs decisions 2, 3 and parent consent)
- 20-30 children aged 5-8 plus a few adults, 6 letters, voice and free writing.
- Devices: one cheap Android phone and one iPhone, in a normal noisy room.
- Gate: false accept near zero on hard pairs (proposal in the report, final number set with the teacher). If missed, voice stays "listen and copy" without assessment, writing stays at 6 letters.

## 5. Gaps and risks I found while reading

- Stroke data is a machine guess. The tracing demo itself says so, and the Hanzi Writer Arabic data returned 404, so there is no approved centreline anywhere. Free-writing rules (order, direction) are only as right as that data, and only the teacher can fix it.
- Azure may return empty phoneme fields for Arabic (Microsoft Q&A, June 2025, not retested). Then Azure can only say "word not accurate enough", which is weak for makhraj feedback. Phase 3 must log this explicitly, not assume it works.
- LLM judges (Gemini, GPT-4o) are not calibrated and can change between runs on identical input. Treat them as experiments; the consistency run in Phase 3 exists for this reason. [Medium confidence: the report states this, I did not test it.]
- The "Not sure" queue forces an audio storage decision (report 7.4 and Q.09). The prototype stores locally, but that choice cannot be copied into the real product without the consent text.
- 6 letters do not contain the report's hard makhraj pairs (tsa/sa, ha/ha, ain/alif, qaf/kaf). Only tsa has a close pair. Voice metrics on "hard pairs" will be thin until letters such as sin, ha, kha, ain, qaf are added. Suggest adding sin and ha to the voice set (8 letters) even if writing stays at 6. This deviates from the report, so it needs a yes from the team.
- `doc/nura-v2-belum-selesai.md` says the web code has no mic, canvas or tracing, but `web/src/utils/arabicWriter/` exists (445 lines). One of the two is stale. Verify before porting.
- Q frames are design only and not teacher-checked. Letter shapes, stroke direction and sentences in them are illustrations.
- Report numbers (Azure price, Gemini token price, scores like 8.5/10) are the team's estimates and unverified; the prototype logs real cost per call so these can be replaced by measured values.

## 6. Order of work if time is short

Phase 1 + Phase 5 first (recorder + labelling), because labelled data takes the longest to collect and every judge can be added to old recordings later. Then Phase 2, 3, 4.

## 7. Decisions still needed from the team (from report Ch. 14)

1. Validator teacher: who. Blocks Phase 5 and 6.
2. Cloud permission for children's audio. Blocks Azure/Gemini on child data.
3. Audio storage for the "Not sure" queue.
4. Approval of the Ch. 12 test plan (6 letters, 20-30 children).
5. App-only vs hybrid with a teacher. Changes whether the teacher queue is needed at all; the prototype assumes hybrid because the labelling page is the same screen.
