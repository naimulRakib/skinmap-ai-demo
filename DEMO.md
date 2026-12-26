# SkinMap AI: demo guide

How to set up, run and present the working demo: a live camera scan with ML models, a skin probe
(simulated or a real ESP32 over Bluetooth), sensor + camera fusion, and a Bengali AI assistant.

## 1. One-time setup (about 15 minutes)

```bash
npm install
# vision service (face analysis + ML models)
cd services/vision && python3 -m venv .venv && .venv/bin/pip install -e '.[dev]' onnxruntime && cd ../..
# skin-probe simulator
cd services/device-sim && python3 -m venv .venv && .venv/bin/pip install -e '.[dev]' && cd ../..
```

ML models (`services/vision/models/*.onnx`) are not in git. Build them with the steps in `ml/README.md`,
or copy the folder from a machine that has them. Without them the scan still works, but shows no acne or wrinkle results.

The synthetic face set for the labelling page also needs `ml/.venv` (see `ml/README.md`).

**Gemini.** Make a key at https://aistudio.google.com/apikey and put `GEMINI_API_KEY=...` in `.env.local`; `npm run ai:status` says whether it works.
Without a key the app answers from its own Bengali rules and says so. A free key is enough for the assistant, the day agent and the doctor's brief on
sample patients. Google may use what a free key sends, so face photos go out only with billing on and `GEMINI_PAID=true`.

## 2. Start

```bash
npm run demo              # starts everything, prints READY and the admin password; Ctrl-C stops it
PORT=3100 npm run demo    # when another program uses port 3000
```

The demo keeps its own data in `.demo-data/`. It never reads or changes `.data/` or `.dataset/`. `npm run demo:reset` clears it.

Open **http://localhost:3000/bn in Chrome** on a laptop. The camera needs localhost or HTTPS, and Bluetooth works only in Chrome or Edge (not on an iPhone).
On a projector the app is shown inside a phone frame. Press **D** for the Demo Director (switch persona, time-travel, force offline, show talking points).

## 2b. The 3-minute pitch (competition)

- **Words, clicks and answers to likely questions:** `pitch/PITCH.md` (Bengali). Change a line in `pitch/pitch.json`, not there.
- **Film with the words as subtitles:** `npm run pitch` while the demo runs on port 3100 (after `npm run demo:reset`). Writes `pitch/skinmap-pitch.mp4` and `.srt`; takes about two minutes. It is silent: speak over it, or play it if the live demo fails.
- **Route:** `/bn` (the investor deck as 17 slides: arrow keys or a clicker, the name at the bottom opens the list) → **সেন্সর 3D-তে দেখুন** `/bn/probe` (arrow keys change the scene) → **অ্যাপ খুলুন** (sample person, premium on, 90-second guide beside the phone) → **শেষ, স্লাইডে ফিরুন** (opens Phase 1; then right arrow to budget, business, scaling, safety, the ask).
- The pictures on the app slide come from the running app: `npm run deck:shots` takes them again. The deck's source is `src/components/landing/copy.ts`.
- Open `/bn/probe` and start one scan before the judges arrive, so the 3D and face models are already loaded.
- If the scan has not finished after 15 seconds, press the next step and carry on. For a judge who does not read Bengali, the front page has an **English** button.

Which part answers which criterion: impact = slides 2, 3, 15; innovation and technical = 5, 6, 7, 8 and the app; business and scalability = 9 to 14; presentation = this route.

## 3. The 6-minute script (patient app, then doctor portal)

| Time | Screen | Do | Say |
|---|---|---|---|
| 0:00 | Onboarding | Tap **ডেমো দেখুন (নমুনা তথ্য)** (**শুরু করুন** is the real sign-up questionnaire) | Demo data is synthetic and stays on the device. |
| 0:20 | **Scan** tab | Give image consent, face the camera, hold still; it captures automatically | 478 face points; light, blur and angle are checked live before anything is analysed. |
| 0:50 | Scan result | Point at the whole-face acne count, the regions, the skin-tone estimate | The acne detector was trained on dermatologist-labelled photos. Wrinkles are marked experimental. |
| 1:10 | (optional) | **গ্যালারি থেকে আপলোড করুন**: pick a prepared photo | Use this to show acne detection on a face with visible acne. |
| 1:30 | More → **Sensor** | Simulator: pick **অস্বস্তিকর ত্বক**, press measure (8 s) | pH, water loss, hydration, redness: things a camera cannot measure. |
| 2:00 | Sensor | Switch to **ব্লুটুথ প্রোব**, connect (if the ESP32 is there) | Same screen, real hardware; every number is labelled with its source. |
| 2:30 | More → **কেন এই সিদ্ধান্ত?** | Show the decision and its inputs | The decision rules are deterministic; each input shows where it came from (sensor, camera, user). |
| 3:00 | More → **স্কিন সহকারী** | Tap **আমার ত্বকের অবস্থা ব্যাখ্যা করুন**, then type `আমার মুখ ফুলে যাচ্ছে` | Every answer passes a Bengali safety filter; warning signs get emergency advice at once. |
| 3:40 | More → **রুটিন** | Tick two steps, open **কীভাবে ব্যবহার করবেন** on one | How to use, amount, wait time, "why for you today" from the probe; streak, week strip and 4-week heatmap. |
| 4:10 | More → **বিশেষজ্ঞ** | **শেয়ার করুন** → consent sheet → confirm | Only numbers are shared, never the photo. |
| 4:30 | Second window: `/bn/doctor` → **Enter as demo doctor** | The shared patient appears at the top with **LIVE** | Clinic view in English: triage by urgency, cohort stats, all computed by the same decision engine. |
| 4:50 | Click the LIVE patient | Click a day bar; then **AI assist** → **Use** on a suggestion → **Send to patient** | Day-by-day timeline from the probe and check-ins. AI only suggests; the doctor decides. |
| 5:30 | Back in the app (**বিশেষজ্ঞ**) | The doctor's advice appears within 5 s → **পরিবর্তন গ্রহণ করুন** → open **রুটিন** | The new step carries the **ডাক্তারের পরামর্শে** badge. |
| 5:50 | `/bn/doctor/api` | Press **Try it** | Clinics can pull the same data over a REST API (OpenAPI at `/api/v1/openapi.json`). |
| 6:10 | Close | Press D → talking points | What's next: consented South Asian skin data and a real probe. |

## 3b. What replaces the missing outside services

| What | In the demo | Where the audience sees it is simulated |
|---|---|---|
| bKash | A payment page on this computer, called with the same requests as the real one | On the button and on the page |
| Dermatologists' review | 19 items; two fictional doctors have voted | Banner on the review page, "ডেমো যাচাই" in the app |
| Consented face photos | 298 drawn faces with two simulated experts | "SYNTHETIC" on each picture, notice on the page |
| Training the Bangladeshi model | Really run on the drawn faces, with really measured results | Under the result table |
| Gemini, when no key is set | Rule-based Bengali answers | "নিয়মভিত্তিক সারাংশ" |

Reminders with the app closed are **real** (needs internet and Chrome). Switch notifications on before the judges arrive: Chrome took about 30 seconds to connect the first time, and the page shows when it is ready.

| Time | Do | Say |
|---|---|---|
| 0:00 | New Chrome window (not incognito) → **শুরু করুন** → answer the questions | The routine comes from these answers. |
| 0:40 | More → account → **নতুন? অ্যাকাউন্ট খুলুন** | Data follows the person to another phone. |
| 1:10 | **প্রিমিয়াম** → **ডেমো পেমেন্ট** → **পেমেন্ট সফল ধরে নিন** | Same steps as bKash. The app trusts bKash's own confirmation, not the return link. |
| 1:40 | Agent → turn on notifications → **টেস্ট রিমাইন্ডার পাঠান** → close the tab | It arrives 8 seconds later with the app closed. |
| 2:10 | `/bn/admin` (password in the terminal) → approve the waiting doctor | Nobody sees patients before a person has checked their BMDC number. |
| 2:40 | `/bn/doctor/review` as demo doctor → **Approve** on "Warning signs" | Two approvals turn it to Reviewed. If the text changes, it goes back to draft. |
| 3:10 | `/bn/label` as demo expert → label the open photo | Two blind opinions per photo, targets per skin tone, then training. |
| 3:50 | Point at **ট্রেনিংয়ের মহড়া** | The whole process works. How good it is on real skin is unknown until real photos exist. |
| 4:20 | In a terminal: `cd skinmap-ai && claude`, ask *"Use skinmap: who should I see first today, and why?"* | An outside AI assistant, working on the app's data through our MCP server. Add `SKINMAP_URL=http://localhost:3100` in front when the port differs. |

Try the whole list once on the presentation computer. For Claude Code, sign in with the Pro account . It asks once whether to trust the `skinmap` server.

### Extra: the day agent, cloud photo analysis and expert labelling

| Screen | Do | Say |
|---|---|---|
| Home | Point at the agent card and the UV line | Live hourly forecast for the user's city (Profile → city). Offline it shows a labelled dummy forecast. |
| More → **স্কিন এজেন্ট** | Show the two free reminders | Without an account they appear while the app is open; with one they also come when it is closed. |
| **প্রিমিয়াম** | **ডেমো হিসেবে আনলক করুন** | Free unlock for demo personas only. Real accounts pay with bKash once merchant credentials are set. |
| Agent | Type `দুপুর ১টায় সানস্ক্রিন মনে করিয়ে দাও` | Every step gets a time; sunscreen repeats follow the UV index. The AI may only move times and add reminders, never change products. |
| Scan result | **ছবি বিশ্লেষণ করুন** → consent | The only place a face photo leaves this computer, and only after consent. |
| Scan result | **বাংলাদেশের ত্বকের এআই শেখাতে…** | A second, separate consent. The owner can delete the photo on the Privacy page. |
| `/bn/label` | **ডেমো বিশেষজ্ঞ হিসেবে ঢুকুন**, label a drawn sample, turn on **এআই প্রস্তাব** | Two blind labels per photo, a third on disagreement. |
| n8n (`npm run automation`) | Open **SkinMap: clinic AI agent (MCP)** and ask about today's patients | Gemini picks the tools; a safety gate outside the model checks every answer. Needs a Gemini credential in n8n. Details: `automation/README.md`. |

The sensor page works without the Python simulator (built-in dummy probe).

## 4. Before you present: checklist

- [ ] `npm run demo:reset`, then open `/bn/doctor` once (8 synthetic patients, none LIVE)

- [ ] `npm run demo` prints READY, and `vision models` shows `"acne":true,"wrinkle":true`
- [ ] Laptop **plugged in, lid open**; good, even light on your face (window light, no strong backlight)
- [ ] Chrome has camera permission for localhost
- [ ] One frontal photo with visible acne ready to upload, if you want to show the acne model
- [ ] Probe: if you use the ESP32, flash it and test the connection before the meeting; otherwise use the simulator

## 5. If something goes wrong on stage

| Symptom | Fix |
|---|---|
| Scan shows **ক্যাশড ডেমো ফলাফল** (cached) | The vision service is down: check `.demo-logs/vision.log`. The cached result is labelled, so carry on. |
| Scan never captures; it says look straight / come closer | Follow the hint: face the camera, come closer, add light. Or use photo upload. |
| Sensor says the simulator is not running | `npm run demo` was not used, or port 8765 is taken. Restart the demo. |
| Bluetooth chooser is empty | Probe not powered or not advertising; switch to **সিমুলেটর** and continue. |
| A page looks empty after a refresh | Go to Home once (the demo persona reloads automatically). |
| Doctor portal shows old consultations | `npm run demo:reset` (deletes `.demo-data/`; the synthetic cohort regenerates). |
| AI assist says "Rule-based summary" | No `GEMINI_API_KEY` (or offline): `npm run ai:status`. The rule-based brief is labelled; carry on. |
| Need a clean start | Demo Director (D) → reset, or Privacy → delete all data. |

## 6. Be honest about (investors will ask)

- **Acne model:** trained on ACNE04 (side-view clinical photos, East Asian patients, academic licence). Test-set lesion-count correlation is 0.73 and the severity grade is within one level 97% of the time. It has not been validated on frontal selfies or South Asian skin.
- **Wrinkle model:** a published research model. Its output looks right, but its published accuracy could not be reproduced here, so it is labelled experimental and never drives decisions.
- **Probe:** the ESP32 firmware compiles and is tested on the host, but has not yet been run on assembled hardware. Calibration against a Corneometer and a pH meter is still to do.
- **Bangladeshi acne model:** does not exist yet. The collection, labelling and fine-tuning tools work; the consented data is still to be collected (about 200 people for a first try). The training result on `/bn/label` comes from drawn faces.
- **Reminders with the app closed:** tested for real in Chrome on a computer (test reminder, page closed), not yet on a phone. They need an account, HTTPS and one always-on server.
- **Payment:** the bKash code follows the v2 documentation and was tested against a stand-in, not against bKash itself.
- **Accounts:** emails and phone numbers are not verified, and the admin checks BMDC numbers by hand.
- **Medical content:** all rules and product texts are drafts until two dermatologists approve them at `/bn/doctor/review`.
- **Weather:** Open-Meteo's free tier is for non-commercial use.
- **Not a medical device:** these are wellness indicators, not a diagnosis.

Details: `ml/README.md` (models), `firmware/esp32-probe/README.md` (hardware), `services/*/README.md`.
