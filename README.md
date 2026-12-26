# 🌿 SkinMap AI (স্কিনম্যাপ এআই)

> **আপনার ত্বক বদলায়। আপনার যত্নও শিখুক।**  
> *(Your skin changes. Your care should learn too.)*

**SkinMap AI** is an intelligent, privacy-first skincare companion app designed for the Bengali-speaking demographic. It tracks your skin's progress over time, manages your routines, and provides smart insights based on daily check-ins and facial scans.

> **⚠️ Note to Investors & Reviewers:** This repository contains the interactive **Demo Prototype**. Demo mode (`SKINMAP_DEMO=true`, set by `npm run dev` and `npm run demo`) adds synthetic personas and a demo doctor. Without it, only real accounts exist.

---

## ✨ Key Features

- 📸 **Live face scan:** MediaPipe face landmarks in the browser with a live quality gate (light, blur, angle, distance), then server-side analysis per region: redness, spots, shine, texture, skin-tone estimate, **acne lesion detection** (trained model) and **wrinkles** (experimental). Photo upload works too.
- 🔬 **Skin probe:** an ESP32 probe measuring skin temperature, pH, water loss (TEWL), hydration and pigment, over **Web Bluetooth**, plus a realistic simulator that speaks the same protocol.
- 🧠 **Fusion and decisions:** probe + camera + check-ins fused into one skin state with per-value source and confidence; deterministic decision rules show *why*.
- 💬 **Bengali AI assistant:** Gemini-powered explanations behind a Bengali safety filter, with instant emergency advice for warning signs and offline fallbacks.
- 🧴 **Routines and check-ins**, 📈 **progress**, 🔒 **privacy-first** (face photos are analysed on your own server and never stored), 🇧🇩 **fully Bengali**.

**Running the demo:** see **[DEMO.md](DEMO.md)**: one command (`npm run demo`), a 4-minute script, a checklist and troubleshooting.

---

## 🛠️ Technology Stack

- **Framework:** [Next.js](https://nextjs.org/) (App Router, React Server Components)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/) (Custom UI/UX with glassmorphism, dynamic gradients, and fluid Bengali typography)
- **State Management:** [Zustand](https://github.com/pmndrs/zustand) (Persistent local storage adapters)
- **Localization:** [`next-intl`](https://next-intl-docs.vercel.app/)
- **Icons & UI:** `lucide-react`, `framer-motion`
- **Vision service:** Python FastAPI + OpenCV + ONNX Runtime (`services/vision`); models trained in `ml/` (PyTorch)
- **Hardware:** ESP32-S3 firmware with NimBLE (`firmware/esp32-probe`), Python probe simulator (`services/device-sim`)
- **AI:** Google Gemini (`src/server/ai`), shared zod contracts (`src/contracts`)

---

## 🚀 Getting Started

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed (22.18 or newer; accounts use its built-in SQLite).

### Installation

1. Clone the repository:
   ```bash
   git clone https://github.com/naimulRakib/skinmap-ai-demo.git
   cd skinmap-ai
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Run the development server (uses Turbopack for ultra-fast HMR):
   ```bash
   npm run dev
   ```

4. Open [http://localhost:3000](http://localhost:3000) in your browser. The app defaults to the Bengali (`/bn`) locale.

---

## 🎭 Running the Demo (Investor Mode)

`npm run demo` starts the app, the vision service and the probe simulator together. Full instructions, the presenter
script and a pre-meeting checklist are in **[DEMO.md](DEMO.md)**. The app-only path above (`npm run dev`) still works,
but without the vision service scans fall back to a labelled cached result, and the sensor page needs the simulator.

---

## 🔐 Running it for real users

`npm run build && npm start`, without `SKINMAP_DEMO`. Settings go in `.env.local` (see [`.env.example`](.env.example)).

1. **Host:** HTTPS, a disk that survives restarts, and exactly one server process. Accounts, saved skin data, reminders and payments live in one SQLite file in `.data/`, so serverless hosting does not work. Back up `.data/` and `.dataset/`.
2. **First admin:** open the app once, then `npm run admin:create -- you@example.com "Your name"`. It prints a password once.
3. **Doctors and labelling experts** apply at `/bn/doctor` and `/bn/label`. The admin checks the BMDC number and approves at `/bn/admin`. Any approved doctor can see every patient who chose to share.
4. **Medical review:** two approved doctors must approve each rule and product text at `/bn/doctor/review`. Until then the app calls them drafts. Changing a text or threshold reopens it.
5. **Gemini:** `GEMINI_API_KEY` from a project with billing on, plus `GEMINI_PAID=true`; real users' questions and photos are not sent without it. `npm run ai:status` checks the key and `npm run ai:check` asks 20 real questions and writes the answers to `.ai-report/report.md` for a person to read. Google's [terms](https://ai.google.dev/gemini-api/terms) do not allow Gemini in clinical practice or for users under 18, so the brief for real patients is always made by the fixed rules.
6. **bKash:** merchant credentials for Tokenized Checkout v2. Without them the premium page says payment is not open yet.
7. **Reminders with the app closed** need an account and HTTPS. On an iPhone the user must first add the app to the home screen.

Emails and phone numbers are not verified, and a forgotten password is reset by the admin.

## ✅ Tests

```bash
npm test            # unit and API tests
npm run build && npm run e2e   # browser tests on their own ports and a throw-away database
```

---

## 📱 Design Philosophy

- **Tap Targets:** All interactive elements are strictly built for mobile touch accessibility (min `48x48px`).
- **Typography:** Uses `Noto Sans Bengali` and `Hind Siliguri` to ensure beautiful, legible Bengali rendering without improper letter-spacing or transformations.
- **Aesthetics:** Navy and Teal primary palette, soft gradients, and minimal skeletal loading screens to create a premium, medical-yet-approachable feel.

---

## 📄 License
All rights reserved for the SkinMap AI prototype. Not for open-source distribution without permission.
