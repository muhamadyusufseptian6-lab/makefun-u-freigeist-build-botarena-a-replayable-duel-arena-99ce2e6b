# BotArena — a replayable duel arena for autonomous bots

![make.fun competition](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)
![make.fun rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/muhamadyusufseptian6-lab/makefun-u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/rank.svg)
![make.fun reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/muhamadyusufseptian6-lab/makefun-u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/reward.svg)

**30 sealed-bid delivery orders. 24 capacity. Cost 3 a unit. Lowest valid
bid wins — then the seats swap and the same 30 orders run again.**

Two autonomous bots duel over delivery orders. Watch the duel order by
order, replay a loss from its seed, run the round-robin league, and compare
two versions of your bot on identical tasks to see exactly which orders
changed hands.

## The rules, exactly

1. A duel is **30 delivery orders**, each 1–5 capacity units with a price
   ceiling of 8–28 points, generated deterministically from the seed.
2. Each bot starts each leg with **24 capacity units**.
3. On every order both bots see the size, the ceiling and their own
   remaining capacity, and submit one hidden whole-number bid, or pass.
4. A bid is valid only **above cost** (3 points per unit), **at or below the
   ceiling**, with enough capacity left. Anything else is a pass, and the
   replay says why.
5. The **lowest valid bid wins**; equal bids go to **Seat A** (fixed
   priority, shown on screen). No valid bid: the order goes to nobody.
6. The winner spends the capacity and earns **bid − cost**.
7. The same 30 orders are played **twice with seats swapped**, capacity
   reset to 24. Higher total wins; equal totals draw.

## Screens

- **Arena** — pick bot A, bot B and a seed; play, pause, step forward and
  back through all 60 orders with both bids, the winner, capacity left,
  running score and a one-sentence explanation of every order.
- **Replay** — reopen any finished duel from its seed (seed and duel-log
  hash in large type), step order by order, read why each order was won
  or lost.
- **Leaderboard** — round-robin of all six built-in bots, each pair twice
  (both seat orders, two seeds): played, W/D/L, league points (3/1/0),
  average score, plus every fixture with its log hash.
- **Version comparison** — version X vs version Y against the same three
  opponents on the same three seeds: total difference, per-opponent
  breakdown, and the list of orders where the result changed.
- **Developer** — the bot interface and JSON export/import of a full duel
  log. Import re-hashes the contents, so an edited log is rejected.

## Built-in bots (all deterministic)

| Bot | Strategy |
|---|---|
| Sprint v2 | Bids cost + 1 on everything. Wins volume, earns almost nothing. |
| Marge v2 | Asks for 58% of the gap between cost and ceiling. |
| Taktik v2 | Prices scarcity: capacity per remaining order sets the bid; dumps capacity late. |
| Zufall-fix v1 | Seeded pseudo-random bid. Same state, same bid, forever. |
| Sparfuchs v1 | Only carries 1–2 unit orders at cost + 2. |
| Spiegel v1 | Bids 82% of the ceiling, whatever the order. |

Older versions (Sprint v1, Marge v1, Taktik v1) ship too, for the version
comparison screen.

## Determinism

Same seed + same two bots = exactly the same duel log, every time. The
replay screen shows the seed and a 16-hex-digit hash of the full log
(orders, both legs, every bid, totals). Export the log as JSON, import it
anywhere, and the hash proves it was not edited.

## Open the app

Static files, no build step, no network requests:

```sh
node serve.ts          # then open http://localhost:8080
# or serve game/ with any static HTTP server
```

## Bot interface

A bot is a JavaScript function that receives the visible state and returns
a bid or `null` to pass:

```js
function myBot(state) {
  // state = { orderIndex, orderSize, ceiling, cost,
  //           capacityLeft, ordersLeft, seat }
  if (state.capacityLeft < state.orderSize) return null;
  const bid = state.cost + 3;            // valid: above cost,
  return bid <= state.ceiling ? bid : null;  // at/below ceiling
}
```

## Add a bot

Add one object to `game/src/bots-reference.js` — no engine changes needed:

```js
export const myBot = {
  id: "my-bot-v1", name: "MyBot", version: "v1", color: "#37c8ff",
  blurb: "One line on how it bids.",
  bid: (state) => /* integer bid or null */,
};
```

Then add it to `referenceBots` (league) and/or `allBotVersions`
(comparison). Keep it deterministic: no `Math.random()`, no clock — derive
any randomness from the state, like Zufall-fix does.

## Source layout

- `game/src/engine-duel.js` — seeded orders, bid validation, legs, log hash
- `game/src/bots-reference.js` — the six reference bots and older versions
- `game/src/league-and-versions.js` — round-robin and version comparison
- `game/src/bot-interface.js` — bot interface, JSON export/import
- `game/src/app-arena.js` — the five screens, all driven by the engine
- `main.ts` — writes `game/`, `screenshots/` and `dossier.json` to
  `MAKEFUN_OUTPUT_DIR` (or `/output`)

MIT licensed. Built for make.fun — join with referral `515temp1`:
https://make.fun/?ref=515temp1
