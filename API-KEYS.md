# How to get the API keys

The prototype works with no keys at all (writing is rule-based, voice returns "Not sure"). Keys only switch on real voice judges. Only two are wired in: **Azure Speech** and **Gemini**. DeepSeek, GPT, and Claude are in the report but are not used by this prototype, so no key is needed for them.

> Steps below are written from memory of the consoles as of late 2026. Menus move around. Confidence per step is tagged. If a screen does not match, search the product name + "API key" and trust the console over this file.

Put keys in `prototype/.env` (copy from `.env.example`), then start with `npm run start:env`. Never paste a key into chat, a commit, or a screenshot. `.env` is already in `.gitignore`.

---

## 1. Gemini (Google AI Studio)

Used for: closed-task voice judge ("which sound is this?"). Env: `GEMINI_API_KEY`, optional `GEMINI_MODEL`.

1. Open https://aistudio.google.com/apikey and sign in with a Google account. [Medium confidence]
2. Click **Create API key**. Choose an existing Google Cloud project or let it create one. [Medium confidence]
3. Copy the key into `.env`: `GEMINI_API_KEY=...`
4. Find a valid model name for your account (the default `gemini-2.0-flash` is a guess and may be retired):
   ```bash
   curl -s "https://generativelanguage.googleapis.com/v1beta/models?key=YOUR_KEY" | grep '"name"'
   ```
   Pick a name that supports audio input and put it in `.env` as `GEMINI_MODEL=<name without the "models/" prefix>`.
5. Check it works: record once in the app. The teacher tab, "Lihat hasil AI", should show a `gemini:` line. `gemini http 404` = wrong model name, `gemini http 400/403` = bad key or API not enabled.

Watch out:
- A free tier exists, but free-tier terms may allow Google to use submitted content to improve its products. [Low confidence: check the current terms before sending any child's voice.]
- Billing, quota, and price per audio second: check the pricing page. The report's cost figures are estimates only.

---

## 2. Azure Speech (Pronunciation Assessment)

Used for: scored pronunciation judge (accuracy, per-word, per-phoneme if Arabic supports it). Env: `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION`, optional `AZURE_LOCALE` (default `ar-SA`).

1. You need an Azure account with a subscription. New accounts normally need a credit/debit card for identity checks even on free tiers. [Medium confidence]
2. Open https://portal.azure.com, search **Speech** (service name "Speech", under Azure AI services), click **Create**. [Medium confidence]
3. Fill in:
   - Subscription and Resource group (create a new group, e.g. `nura-lab`).
   - Region: pick one close to you, e.g. `southeastasia`. Remember it exactly.
   - Name: any unique name.
   - Pricing tier: **Free (F0)** if offered. The report states the free tier is 5 audio hours per month. [Medium confidence: from the report, billed like standard speech-to-text; confirm on the pricing page.]
4. After deployment, open the resource, then **Keys and Endpoint** (left menu). [Medium confidence]
5. Copy **KEY 1** and the **Location/Region** into `.env`:
   ```
   AZURE_SPEECH_KEY=<KEY 1>
   AZURE_SPEECH_REGION=southeastasia
   ```
   The region is the short code (`southeastasia`), not a URL.
6. Check the key and region match (returns a long token text if OK, 401 if not):
   ```bash
   curl -s -X POST "https://<REGION>.api.cognitive.microsoft.com/sts/v1.0/issueToken" -H "Ocp-Apim-Subscription-Key: <KEY>" -H "Content-Length: 0" | head -c 40
   ```
   [Medium confidence on this endpoint.]
7. Record once in the app. The teacher tab should show an `azure:` line. `azure http 401/403` = wrong key or region. `azure status NoMatch` or `InitialSilenceTimeout` = Azure heard nothing usable (common for a single short letter; this is a test finding, not a bug).

Watch out:
- Report ch. 8.1: for Arabic, phoneme-level detail may come back empty. The app logs `no phoneme detail` in reasons when that happens.
- Children's audio goes to Microsoft's cloud. Report ch. 11 says this needs written parent consent. Test with adult voices until that exists.

---

## 3. Not needed for this prototype

| Service | Why it is not wired in |
|---|---|
| DeepSeek | Only for feedback wording in the report. The prototype uses a fixed sentence bank instead. |
| OpenAI (GPT-4o) | Listed in the report as a second experiment candidate. Not built. |
| Anthropic (Claude) | Cannot take audio. Image judging for writing is not built. |
| Whisper / ASR | The report recommends against it as a judge. |

If one of these gets added later, add its env var to `.env.example` and a section here.

## 4. Quick safety checklist

- `.env` is listed in `.gitignore`. If this folder is ever put in git, run `git status` first and confirm `.env` and `data/` are not staged.
- `data/` contains recordings of whoever used the app. Treat it as personal data, especially if children were recorded.
- If a key leaks, delete or regenerate it in the same console where you created it.
