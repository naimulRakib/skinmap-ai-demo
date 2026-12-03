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

Optional: put `ANTHROPIC_API_KEY=...` in `.env.local` so the assistant answers with Claude.
Without it the assistant answers from built-in Bengali summaries (still correct, just less conversational).

## 2. Start

```bash
npm run demo          # builds if needed, starts all 3 services, prints READY; Ctrl-C stops everything
```

Open **http://localhost:3000/bn in Chrome** on a laptop. The camera needs localhost or HTTPS, and Bluetooth works only in Chrome or Edge (not on an iPhone).
On a projector the app is shown inside a phone frame. Press **D** for the Demo Director (switch persona, time-travel, force offline, show talking points).

## 3. The 4-minute script

| Time | Screen | Do | Say |
|---|---|---|---|
| 0:00 | Onboarding | Tap **শুরু করুন** | Demo data is synthetic and stays on the device. |
| 0:20 | **Scan** tab | Give image consent, face the camera, hold still; it captures automatically | 478 face points; light, blur and angle are checked live before anything is analysed. |
| 0:50 | Scan result | Point at the whole-face acne count, the regions, the skin-tone estimate | The acne detector was trained on dermatologist-labelled photos. Wrinkles are marked experimental. |
| 1:10 | (optional) | **গ্যালারি থেকে আপলোড করুন**: pick a prepared photo | Use this to show acne detection on a face with visible acne. |
| 1:30 | More → **Sensor** | Simulator: pick **অস্বস্তিকর ত্বক**, press measure (8 s) | pH, water loss, hydration, redness: things a camera cannot measure. |
| 2:00 | Sensor | Switch to **ব্লুটুথ প্রোব**, connect (if the ESP32 is there) | Same screen, real hardware; every number is labelled with its source. |
| 2:30 | More → **কেন এই সিদ্ধান্ত?** | Show the decision and its inputs | The decision rules are deterministic; each input shows where it came from (sensor, camera, user). |
| 3:00 | More → **স্কিন সহকারী** | Tap **আমার ত্বকের অবস্থা ব্যাখ্যা করুন**, then type `আমার মুখ ফুলে যাচ্ছে` | Every answer passes a Bengali safety filter; warning signs get emergency advice at once. |
| 3:40 | Close | Press D → talking points | What's next: consented South Asian skin data and a real probe. |

## 4. Before you present: checklist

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
| Need a clean start | Demo Director (D) → reset, or Privacy → delete all data. |

## 6. Be honest about (investors will ask)

- **Acne model:** trained on ACNE04 (side-view clinical photos, East Asian patients, academic licence). Test-set lesion-count correlation is 0.73 and the severity grade is within one level 97% of the time. It has not been validated on frontal selfies or South Asian skin.
- **Wrinkle model:** a published research model. Its output looks right, but its published accuracy could not be reproduced here, so it is labelled experimental and never drives decisions.
- **Probe:** the ESP32 firmware compiles and is tested on the host, but has not yet been run on assembled hardware. Calibration against a Corneometer and a pH meter is still to do.
- **Not a medical device:** these are wellness indicators, not a diagnosis.

Details: `ml/README.md` (models), `firmware/esp32-probe/README.md` (hardware), `services/*/README.md`.
