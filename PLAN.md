# Whist — pointtavle (PWA)

A personal, offline-first Progressive Web App for tracking Danish Whist scores on an iPhone.
Data is stored locally on the device; the app is hosted for free on GitHub Pages (HTTPS is required for installing a PWA).

## Scoring rules (source of truth)

**Base values**
- Almindelige: `5 · 2^(call − 7)` → 7 = 5, 8 = 10, 9 = 20 … 13 = 320
- Halve / Gode: double → 7 = 10 … 13 = 640
- Vip: the Halve/Gode base × 1 / 2 / 4 for 1 / 2 / 3 cards flipped
- Sol variants (flat base): Sol 40 · Ren sol 80 · Bordlægger 180 · Ultimativ bordlægger 360

**Multiplier**
- Win: `stik − call + 1` (exactly made = ×1)
- Loss: `call − stik`

`X = base × multiplier`

| Situation | Caller | Partner | Each opponent | Sum |
|---|---|---|---|---|
| Normal, won | +X | +X | −X | 0 |
| Normal, lost | −X | −X | +X | 0 |
| Selvmakker, won | +3X | — | −X | 0 |
| Selvmakker, lost | −X | — | +X | +2X |
| Sol, won | +3 × base | — | −base | 0 |
| Sol, lost | −base × (stik over max) | — | +base × (stik over max) | +2 × that |

- Sol: max 1 stik for plain Sol, 0 for the other three Sol variants.
- The player sitting out always gets 0.
- Example: "8 gode", selvmakker, 6 stik → caller −40, each opponent +40.

**Call ladder** (button order):
7A < 7H < 7G < 7V < 8A < … < 9A < **Sol** < 9H < … < 10A < **Ren sol** < 10H < … < 11A < **Bordlægger** < 11H < … < 12A < **Ultimativ bordlægger** < 12H < … < 13V

**Who sits out**
- The seating order is set at game start, and the dealer sits out.
- After each round, the turn to sit out passes to the next player in seating order.
- If you change who sits out, the rotation continues from the player you chose.

## Tech stack

- Vite + Svelte + TypeScript
- vite-plugin-pwa (install + offline)
- Dexie (IndexedDB)
- Chart.js
- Vitest (scoring + rotation tests)
- GitHub Pages, deployed by GitHub Actions on every push to `main`
- UI language: Danish

## Data model

```
Player   { id, name, color, archived }
Session  { id (unique ID = "tag"), date, hostId, seating[playerIds],
           status: "live" | "finished", source: "live" | "manual", note }
Round    { sessionId, index, sitterId, deltas{playerId: points},
           call?{ callerId, type, level, vipFlips, partnerId | "self", stik },
           overridden: bool }
```

- Only per-round changes are stored. Running totals and all stats are calculated from them.
- `call` exists only for live games. Games entered from paper have points only.

**Export:** JSON `{ app: "whist", version: 1, players, sessions(with rounds) }`, for one session or everything.
On import, sessions whose ID already exists are skipped, and players are matched by ID, then by name.

## Screens

| Screen | Contents |
|---|---|
| **Hjem** | Overall standings, last game, highlights, **Nyt spil** / **Indtast spil** buttons, a "Fortsæt spil" banner while a game is in progress |
| **Historik** | List of games (date, host, winner, number of rounds). Detail page: line chart of running totals, final standings, round table, biggest swing, call list (live games only), edit / delete / export |
| **Indtast spil** | Date, host, players (seating order). A grid where you type the running totals from the paper. The app works out who sat out and the per-round changes, and warns when a round doesn't sum to 0. Optional photo of the score sheet shown above the grid. |
| **Spil (live)** | Setup: players, seating order, host, who sits out first. Each round: caller → call → partner/selvmakker → stik → points preview → confirm. Live scoreboard and graph, undo/edit round, manual override, change who sits out. Saved after every round. |
| **Spillere** | Create / rename / archive players. Per-player stats: total, average per game, games won, form over time, call success rate (live data) |
| **Indstillinger** | Export all, import, backup status |

## Phases

1. **Setup:** project scaffold, PWA shell, GitHub Pages deploy, test install on iPhone
2. **Scoring engine:** pure TypeScript, with tests
3. **Data layer:** Dexie schema, players, export/import with duplicate checks
4. **Indtast spil + Historik + game page**
5. **Live play**
6. **Hjem + Spillere stats**
7. **Polish:** persistent storage request, backup reminder, share-sheet export, icon, dark mode
8. *(Optional)* AI scanning of score sheets

## iPhone notes

- Install from Safari: Del → **Føj til hjemmeskærm**.
- The installed app has its own storage, separate from Safari's. Always use the home-screen app.
- Export backups regularly. Uninstalling the app or resetting the phone deletes the data.
