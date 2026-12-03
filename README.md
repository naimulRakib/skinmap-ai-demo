# 🌿 SkinMap AI (স্কিনম্যাপ এআই)

> **আপনার ত্বক বদলায়। আপনার যত্নও শিখুক।**  
> *(Your skin changes. Your care should learn too.)*

**SkinMap AI** is an intelligent, privacy-first skincare companion app designed for the Bengali-speaking demographic. It tracks your skin's progress over time, manages your routines, and provides smart insights based on daily check-ins and facial scans.

> **⚠️ Note to Investors & Reviewers:** This repository contains the interactive **Demo Prototype**. It includes a "Demo Mode" that injects synthetic data (scans, routines, check-ins) to showcase the full app experience without requiring real user data over time. All data is processed and stored locally on the device.

---

## ✨ Key Features

- 📸 **Live face scan:** MediaPipe face landmarks in the browser with a live quality gate (light, blur, angle, distance), then server-side analysis per region: redness, spots, shine, texture, skin-tone estimate, **acne lesion detection** (trained model) and **wrinkles** (experimental). Photo upload works too.
- 🔬 **Skin probe:** an ESP32 probe measuring skin temperature, pH, water loss (TEWL), hydration and pigment, over **Web Bluetooth**, plus a realistic simulator that speaks the same protocol.
- 🧠 **Fusion and decisions:** probe + camera + check-ins fused into one skin state with per-value source and confidence; deterministic decision rules show *why*.
- 💬 **Bengali AI assistant:** Claude-powered explanations behind a Bengali safety filter, with instant emergency advice for warning signs and offline fallbacks.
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
- **AI:** Anthropic Claude (`src/server/ai`), shared zod contracts (`src/contracts`)

---

## 🚀 Getting Started

### Prerequisites
Make sure you have [Node.js](https://nodejs.org/) installed (v18.17+ recommended).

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

## 📱 Design Philosophy

- **Tap Targets:** All interactive elements are strictly built for mobile touch accessibility (min `48x48px`).
- **Typography:** Uses `Noto Sans Bengali` and `Hind Siliguri` to ensure beautiful, legible Bengali rendering without improper letter-spacing or transformations.
- **Aesthetics:** Navy and Teal primary palette, soft gradients, and minimal skeletal loading screens to create a premium, medical-yet-approachable feel.

---

## 📄 License
All rights reserved for the SkinMap AI prototype. Not for open-source distribution without permission.
