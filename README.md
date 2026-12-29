# BidCamp

### 🌐 **[bidcamp.ai.studio](https://bidcamp.ai.studio)**

> **No installation needed.** Just open **[bidcamp.ai.studio](https://bidcamp.ai.studio)** in your browser and start playing instantly — no downloads, no setup required.

A real-time IPL cricket auction simulator with multiplayer franchise war rooms, AI managers with distinct scouting styles, an accurate player trading desk, post-auction season simulation, and cricket trivia mini-games.

**Created by Subba Kishan Addagalla**

---

## Highlights

### Live Multiplayer Auctions
- **Real-time WebSocket rooms** powered by an authoritative server clock (`Express` + `ws`).
- **Two lobby layouts** on both desktop and mobile: **Desks** cards and an interactive **Oval Table** boardroom view.
- **5 Auction Formats**:
  - **Mega Auction** — Full 7-set IPL pool (₹120 Cr purse, optional retentions, RTM cards, and 18-player minimum rule).
  - **Express 80** — Fast 80-player marquee draft (₹85 Cr purse).
  - **Mini Auction** — Tighter-budget 120-player draft (₹55 Cr purse).
  - **All-Time Legends** — Vintage icons alongside modern greats (₹120 Cr purse).
  - **WPL Stars** — Showcase pool of Women's Premier League stars (₹85 Cr purse).
- **Custom players & room controls** — Add custom players in the lobby, pause/resume, skip/gavel now, toggle retentions, toggle AI managers, and run an accelerated round for unsold players.
- **Auctioneer Vibe Modes** — Switch between **Classic**, **Blitz**, and **Drama** pacing.
- **Audio & voice** — Browser speech synthesis auctioneer voiceover with selectable voices, stadium ambience, gavel sound effects, live chat, and quick reactions.

### Unique Auction Mechanics
- **Secret Sealed-Bid Envelope Rounds** — Hosts can drop hidden one-shot sealed bids on the active lot; bids remain masked on the server until all envelopes reveal together.
- **Live Value Meter** — Shows **Steal**, **Fair value**, or **Overpay** zones with an estimated price range adjusted by room comparables.
- **Franchise AI Personalities** — All 10 IPL franchises (`CSK`, `MI`, `RCB`, `KKR`, `SRH`, `RR`, `DC`, `PBKS`, `GT`, `LSG`) bid and evaluate trades using distinct role weights, age preferences, aggression, loyalty, and trade tolerance.
- **Bidding War Highlights & Manager Badges** — Tracks the biggest price jumps and awards end-of-auction badges such as *Bargain Hunter*, *Big Spender*, *RTM Master*, *Trade Architect*, *All-Round Architect*, and *Envelope Sniper*.
- **Hall of Fame** — Saves completed auction standings, best score, titles won, and earned badges locally in your browser.

### Accurate Trade Desk & Post-Auction Trade Window
- **Shared server + client valuation engine** (`src/shared/tradeValuation.ts`) used identically during live preview and authoritative server execution.
- **Strict rule validation** on both franchises: player ownership, duplicate pending offers, remaining purse affordability, max squad limits, and overseas slot caps.
- **Dynamic purse-based cash input** — Supports cash transfers up to each franchise's real remaining purse (no artificial ±₹20 Cr cap), clear pay/receive direction text, quick `−5 / −1 / 0 / +1 / +5 Cr` nudges, live fairness gauge, and one-click **Fair Cash** suggestions.
- **Post-Auction Trade Window** — A timed wrap-up phase for final squad moves before locking rosters for final evaluation.

### Mobile Experience
- Single-hand bidding dock with circular timer ring, horizontal franchise purse strip, inline feed/chat/squads tabs, and **Desks / Oval Table** lobby switcher.
- **Clear bowler scouting** — Player cards distinguish **Fast Bowler** vs **Spinner** alongside exact bowling/batting style and specialty.
- **90° Lift-to-Bid** — Optional motion-sensor paddle raise with haptic feedback and a dedicated **Torch / Off** button that releases the camera immediately when turned off.

### Post-Auction & Mini-Games
- **Power Rankings & Squad Inspector** — Scores batting, bowling, and squad balance, selects an optimal Playing XI, flags min-18 disqualifications, and exports dark-themed squad cards as PNG.
- **Season Simulator** — Full season simulation with an optional **mid-season plot twists** toggle (injuries softened by bench depth and form swings).
- **Super Over & Mini-Series** — Ball-by-ball Super Over and Best-of-3 series simulations across 4 iconic venue pitch profiles (`Chinnaswamy`, `Chepauk`, `Wankhede`, `Eden Gardens`).
- **Cricket Grid** — Daily-style 3×3 IPL & international cricket matrix puzzle.
- **Odd One Out** — Solo or 1v1 live multiplayer cricket trivia duel.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, Lucide React
- **Backend:** Node.js, Express 4, WebSockets (`ws`), `tsx`
- **State & Storage:** Server-authoritative in-memory rooms + client `localStorage` for display name and Hall of Fame history

---

## Project Structure

```text
.
├── server.ts                 # Express API, Vite middleware, WebSocket auction & duel engine
├── index.html                # App entry HTML
├── metadata.json             # App metadata
├── .env.example              # Environment variable template
├── vite.config.ts            # Vite configuration
└── src/
    ├── App.tsx               # Navigation, WebSocket lifecycle, room actions, history
    ├── components/           # Auction room, mobile layout, sealed bids, trade desk, results, mini-games
    ├── data/                 # Franchise metadata and player pools
    ├── hooks/                # Device orientation & torch lift-to-bid hook
    ├── shared/               # Shared types, franchise AI personalities, trade valuation engine
    ├── theme/                # Stadium dark theme & franchise accent syncing
    └── utils/                # Sound/voiceover, squad evaluator, season simulator, PNG card export
```

---

## Getting Started

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment variables (optional)**
   Copy `.env.example` to `.env` if you want to set optional runtime variables (`GEMINI_API_KEY`, `APP_URL`).

3. **Run the development server**
   ```bash
   npm run dev
   ```
   Starts the full-stack Express + Vite server on port `3000`.

4. **Type-check & build**
   ```bash
   npm run lint
   npm run build
   ```

5. **Run production start**
   ```bash
   npm start
   ```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start Express + WebSocket + Vite dev server (`tsx server.ts`) |
| `npm run lint` | Run TypeScript type check (`tsc --noEmit`) |
| `npm run build` | Build production frontend bundle (`vite build`) |
| `npm start` | Run server with `tsx server.ts` |
| `npm run preview` | Preview built frontend bundle |
| `npm run clean` | Remove build artifacts (`dist`, `server.js`) |

---

## Author

**Subba Kishan Addagalla** — Creator of BidCamp
