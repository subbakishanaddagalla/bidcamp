# 🏏 BidCamp — Live IPL Cricket Auction Arena

### 🌐 **[bidcamp.ai.studio](https://bidcamp.ai.studio)**

> **Zero setup needed.** Open **[bidcamp.ai.studio](https://bidcamp.ai.studio)** in your browser on desktop or mobile and start drafting instantly — no downloads or installs required.
>
> **Created by Subba Kishan Addagalla**

`React 19` · `TypeScript` · `Vite 8` · `Tailwind CSS v4` · `Three.js 3D Gavel` · `Express + WebSockets` · `PWA`

[Formats](#-5-auction-formats) · [IPL 2025/26 Rules](#-authentic-ipl-202526-rules) · [Highlights](#-war-room--gameplay-highlights) · [Mini-Games](#-post-auction--trivia-mini-games) · [Getting Started](#-getting-started)

---

## 📊 At a Glance

| 574 Players | 359 Shortlist | 11 Official Sets | 654 Total Pool | 10 AI Franchises |
| :---: | :---: | :---: | :---: | :---: |
| Full IPL Mega Pool | Real IPL Mini Draft | Marquee to Split Uncapped | IPL + Legends + WPL | Distinct Bidding Styles |

**BidCamp** is a real-time multiplayer IPL cricket auction simulator powered by an authoritative Node.js + WebSocket server clock, distinct franchise AI personalities, 3D WebGL hammer-down physics, live player trading, and full post-auction season & Super Over simulations.

---

## 🎯 5 Auction Formats

| Format | Pool | Purse Cap | RTM Cards | Key Rule Highlights |
| :--- | :---: | :---: | :---: | :--- |
| 🏆 **Mega Auction** | **574** Players | `₹120 Cr` | Dynamic (`6 − Kept`) | Full 11-set rebuild, Retention Room, 75% spend floor, 18-man min |
| ⚡ **Mini Auction** | **359** Shortlist | `₹55 Cr` | Disabled | Real **₹18 Cr overseas fee cap** — excess routes to BCCI Welfare Fund |
| 🔥 **Express 80** | **84** Stars | `₹85 Cr` | `1` Card | Fast evening draft built for 15-minute multiplayer battles |
| 👑 **All-Time Legends** | **80** Icons | `₹120 Cr` | — | Sachin, Warne, Lara & Akram alongside ABD, Gayle & modern greats |
| 💫 **WPL Stars** | **64** Stars | `₹85 Cr` | — | High-stakes Women's Premier League showcase draft |

---

## 📜 Authentic IPL 2025/26 Rules

BidCamp enforces official IPL auction mechanics directly on the server:

1. **11 Official Sets** — `Marquee` → `Batters` → `Wicketkeepers` → `All-Rounders` → `Fast Bowlers` → `Spinners` → 5 role-split uncapped sets (`Uncapped Batters`, `Uncapped Wicketkeepers`, `Uncapped All-Rounders`, `Uncapped Fast Bowlers`, `Uncapped Spinners`).
2. **6 Retentions & Dynamic RTM (`6 − Retained`)** — Interactive pre-auction **Retention Strategy Room** allowing up to **6 retentions** (max **5 Capped** at `₹18 / ₹14 / ₹11 / ₹18 / ₹14 Cr` and max **2 Uncapped** Indians at `₹4 Cr` each).
3. **3-Stage "One Final Hike" RTM Flow** — Eligible only for a player's **most recent franchise**:
   - Former club raises RTM after the hammer drops.
   - Highest bidder gets **one final price hike** opportunity.
   - Former club matches the hiked bid or walks away.
4. **Official Slabs & Increments** — Uses the 8 official base-price slabs (`₹30L` to `₹2 Cr`) and real step-ups (`+₹5L` under `₹1 Cr`, `+₹10L` for `₹1–2 Cr`, `+₹20L` for `₹2–5 Cr`, `+₹25L` above `₹5 Cr`).
5. **Team-Nominated Accelerated Passes** — Franchises nominate up to **5 unsold players per team** across Accelerated Pass 1 & Pass 2.
6. **75% Spend Floor & Qualification Check** — Teams must spend at least **₹90 Cr** on a `₹120 Cr` purse and finish with **18+ players** to qualify in final standings.

---

## ✨ War Room & Gameplay Highlights

### 🏟️ Live Multiplayer & Browser Refresh Recovery
- **Authoritative WebSocket Rooms** (`Express` + `ws`) sync bids in real time across desktop and mobile.
- **Refresh Persistence** saves your active room code in the URL (`?room=`) and `localStorage` so refreshing your browser automatically restores your franchise seat, purse, and live lot.
- **Two Lobby Layouts** — Switch smoothly between **Desks** cards and an interactive **Oval Table** boardroom view.
- **Auctioneer & Host Controls** — Add custom players, pause/resume, gavel early, **Undo Last Lot**, or switch pacing between **Classic**, **Blitz**, and **Drama**.

### 🔨 3D Gavel, Sealed Bids & Audio Atmosphere
- **3D Wooden Gavel & Lightning Impact** — WebGL (`Three.js`) hammer-down overlay for **SOLD**, **RTM**, and **UNSOLD** outcomes.
- **Secret Sealed-Bid Envelopes** — Hosts can drop hidden one-shot bids kept masked on the server until every envelope opens together.
- **Live Crowd & Voiceover** — Selectable browser speech synthesis auctioneer voices, stadium ambience, soundboard stings, bluff callouts, and **Steal / Overpay** community lot votes.

### 🤖 10 Franchise AI Personalities & Trade Desk
- **Smart Franchise Owners** — `CSK`, `MI`, `RCB`, `KKR`, `SRH`, `RR`, `DC`, `PBKS`, `GT`, and `LSG` bid, submit accelerated nominations, execute RTM hikes, and evaluate trades with distinct role and age preferences.
- **Live Value Meter** — Flags **Steal**, **Fair Value**, or **Overpay** zones using room comparables.
- **Shared Trade Valuation Engine** (`src/shared/tradeValuation.ts`) — Validates squad caps, overseas limits, and real remaining purse with `−5 / −1 / 0 / +1 / +5 Cr` nudges, **Fair Cash** suggestions, and a **2-minute Post-Auction Trade Window**.

### 📱 Mobile Bidding & Installable PWA
- **Single-Hand Bidding Dock** — Circular timer ring, horizontal franchise purse strip, and explicit **Fast Bowler** vs **Spinner** tags.
- **90° Lift-to-Bid** — Optional motion-sensor paddle raise with haptic feedback and a **Torch / Off** button that releases the camera immediately when turned off.
- **Installable PWA** — Built with `vite-plugin-pwa` for fast app-shell loading on phones and desktops.

---

## 🏆 Homepage Arena, Post-Auction & Mini-Games

| Feature | What You Can Do |
| :--- | :--- |
| 🎯 **Interactive Homepage** | Test bids on the Hero Block, scout all **11 sets** with the **Official Rulebook**, compare stars in **Head-to-Head Showdown**, and plan bids in the **₹120 Cr Purse Planner** |
| 📊 **Squad Evaluator & PNG Export** | Score batting, bowling & balance, auto-pick your optimal Playing XI, check DQ rules, and export dark-themed squad cards as crisp PNG images |
| 🏏 **Season Simulator & Super Over** | Simulate the full league + playoffs (with optional plot twists), plus ball-by-ball Super Over & Best-of-3 series on 4 iconic venue pitches |
| 🧩 **Cricket Grid** | Solve the daily-style **3×3 IPL & international cricket matrix puzzle** |
| ❓ **Odd One Out** | Play fast-fire cricket trivia **Solo** or in **1v1 live WebSocket duels** |

---

## 🛠 Tech Stack & Project Structure

| Layer | Stack |
| :--- | :--- |
| **Frontend** | `React 19`, `TypeScript`, `Vite 8`, `Tailwind CSS v4`, `Three.js`, `Lucide React`, `vite-plugin-pwa` |
| **Backend** | `Node.js`, `Express 4`, `ws` (WebSockets), `tsx` |
| **Storage** | Authoritative in-memory rooms + `localStorage` / `sessionStorage` for reconnect recovery, manager badges & Hall of Fame |

```text
.
├── server.ts                 # Express API, Vite middleware, photo proxy cache, WebSocket auction & duel engine
├── index.html                # App entry HTML & OpenGraph metadata
├── metadata.json             # App metadata
├── .env.example              # Optional runtime environment template
├── vite.config.ts            # Vite 8 + Tailwind v4 + PWA configuration
└── src/
    ├── App.tsx               # Navigation, WebSocket reconnect, lazy-loaded routes & history
    ├── components/           # Stadium hero, 11-set scout, showdown, purse planner, war room, 3D gavel, mini-games
    ├── data/                 # 574 IPL + 80 Legends/WPL players (654 total), retentions, teams & photo map
    ├── hooks/                # Device orientation lift-to-bid & PWA install hooks
    ├── shared/               # Official IPL slab helpers, types, franchise AI & trade valuation engine
    ├── theme/                # Stadium Night theme & franchise accent syncing
    └── utils/                # Voiceover/audio, squad evaluator, season simulator & PNG card exporter
```

---

## 🚀 Getting Started

```bash
# 1. Install dependencies
npm install

# 2. (Optional) Copy environment template
cp .env.example .env

# 3. Start full-stack Express + Vite + WebSocket dev server on port 3000
npm run dev
```

| Script | Description |
| :--- | :--- |
| `npm run dev` | Start Express + WebSocket + Vite dev server (`tsx server.ts`) |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npm run build` | Build production frontend bundle into `dist/` |
| `npm start` | Start production server (`tsx server.ts`) |
| `npm run clean` | Remove build artifacts |

---

> Built for cricket fans by **Subba Kishan Addagalla** · Play live at **[bidcamp.ai.studio](https://bidcamp.ai.studio)**
