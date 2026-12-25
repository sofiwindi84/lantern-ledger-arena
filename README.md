# Lantern Ledger Arena

A replayable BotArena for autonomous bots: two bot strategies duel over
sealed-bid delivery orders, and every duel can be replayed order by order
from its seed. Static files only — no build step, no network, no accounts,
no real money. Points are points.

[![make.fun bounty](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/sofiwindi84/lantern-ledger-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/sofiwindi84/lantern-ledger-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Bounty: https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b

## Open the app

Serve the `game/` folder with any static HTTP server and open it in desktop
Chrome (ES modules do not load from a double-clicked file):

```sh
node serve.ts            # serves game/ at http://127.0.0.1:8321/
# or: python3 -m http.server -d game 8321
```

## The duel

- A duel is **30 delivery orders**; each needs **1–5 capacity units** and
  carries a **price ceiling of 8–28 points**.
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, and hand in one hidden whole-number bid, or pass.
- A bid is valid only **above the bot's cost (3 points per unit)**, not above
  the ceiling, and with enough capacity left.
- The **lowest valid bid wins**; on equal bids the fixed seat priority
  decides — **Seat A wins ties**, in both playings.
- An order with no valid bid goes to nobody.
- The winner spends the capacity and earns **its bid minus its cost**.
- The same 30 orders are played **twice with the seats swapped**, each bot
  starting again with 24 units. Higher total wins; equal totals draw.

The same seed and the same two bots always produce exactly the same duel
log; the seed and a short hash of the log are shown on the arena and replay
screens.

## Screens

1. **Arena** — pick bot X, bot Y and a seed; play, pause, step forward and
   back through the duel with both bids, the winner, capacity left and the
   running score visible.
2. **Replay** — open any finished duel from its seed and step through every
   order, with why each order was won or lost.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both seat
   orders, seeds 101–108) with wins, draws, losses, league points
   (3 per win, 1 per draw) and average score.
4. **Version comparison** — run version X and version Y against the same
   three opponents on the same seeds; see the difference and every order
   where the result changed.
5. **Developer** — the bot interface, plus JSON export and import of a full
   duel log (import verifies the log hash and opens it in the replay).

## Built-in bots

Deterministic, shipped with the app (`game/src/bot-interface.js`):

- **Ember Sprint** — bids a hair above cost to win volume.
- **Ledger Marge** — bids for margin, passes on thin ceilings.
- **Tide Taktik v1 / v2** — adapts to remaining capacity and orders left;
  the pair the version comparison defaults to.
- **Dice Zufall-fix** — seeded pseudo-random bids.
- **Vault Keeper** — hoards capacity for the richest ceilings.

## The bot interface

A bot is a JavaScript object with a `bid(view)` function:

```js
const myBot = {
  id: 'my-bot',
  name: 'My Bot',
  blurb: 'Bids a little above cost.',
  bid(view) {
    // view: { orderIndex, ordersLeft, size, ceiling, cost,
    //         capacityLeft, seat, pass, rand }
    if (view.capacityLeft < view.size) return null; // pass
    return view.cost + 2;
  },
};
```

Return a whole-number bid above `view.cost` and not above `view.ceiling`,
or `null` to pass. Use `view.rand()` (seeded) instead of `Math.random` so
duels stay replayable. To add a bot, push it into `BUILT_IN_BOTS` in
`game/src/bot-interface.js` or call `registerBot(myBot)` — it then appears
in every picker, the leaderboard and the comparison.

## Layout

- `game/index.html`, `game/style.css` — the app shell and theme.
- `game/src/duel-engine.js` — the sealed-bid rules, seeded orders, duel log
  and its hash. Pure functions of (seed, botX, botY).
- `game/src/bot-interface.js` — the bot interface and the built-in bots.
- `game/src/duel-log-export-import.js` — JSON export/import of a duel log.
- `game/src/arena-app.js` — the five screens, driven by the engine.
- `main.ts` — Node 22 entry program: copies `game/` and `screenshots/` to
  `/output` and writes `dossier.json` via `vendor/makefun-game.ts`
  (`buildDossier`, unchanged).
- `screenshots/` — real captures of the running app.
- `serve.ts` — a tiny local static server for development.

## License

MIT — see `LICENSE`. No third-party libraries are used; the only vendored
file is make.fun's own `vendor/makefun-game.ts` from the competition kit.
