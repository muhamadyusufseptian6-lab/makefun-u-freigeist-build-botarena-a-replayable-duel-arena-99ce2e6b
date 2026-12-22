// Six deterministic reference bots plus older versions for version comparison.
// A bot is a plain object: { id, name, version, blurb, bid(state) -> integer | null }.
// state = { orderIndex, orderSize, ceiling, cost, capacityLeft, ordersLeft, seat }.
import { seededRandom, seedToInt } from "./engine-duel.js";

function clampBid(wanted, state) {
  if (state.capacityLeft < state.orderSize) return null;
  const bid = Math.round(wanted);
  if (bid <= state.cost || bid > state.ceiling) return null;
  return bid;
}

export const sprintV1 = {
  id: "sprint-v1", name: "Sprint", version: "v1", color: "#ffb020",
  blurb: "Bids cost + 2 on everything. Volume first, margin second.",
  bid: (s) => clampBid(s.cost + 2, s),
};
export const sprintV2 = {
  id: "sprint-v2", name: "Sprint", version: "v2", color: "#ffb020",
  blurb: "Bids cost + 1 on everything. Wins almost every order it can carry.",
  bid: (s) => clampBid(s.cost + 1, s),
};
export const margeV1 = {
  id: "marge-v1", name: "Marge", version: "v1", color: "#ff5d8f",
  blurb: "Asks for 75% of the gap between cost and ceiling. Rich or nothing.",
  bid: (s) => clampBid(s.cost + (s.ceiling - s.cost) * 0.75, s),
};
export const margeV2 = {
  id: "marge-v2", name: "Marge", version: "v2", color: "#ff5d8f",
  blurb: "Asks for 58% of the gap. Still proud, slightly less lonely.",
  bid: (s) => clampBid(s.cost + (s.ceiling - s.cost) * 0.58, s),
};
export const taktikV1 = {
  id: "taktik-v1", name: "Taktik", version: "v1", color: "#2ee6a8",
  blurb: "Flat cost + 4, but skips 5-unit orders when capacity runs low.",
  bid: (s) => {
    if (s.orderSize === 5 && s.capacityLeft < 12) return null;
    return clampBid(s.cost + 4, s);
  },
};
export const taktikV2 = {
  id: "taktik-v2", name: "Taktik", version: "v2", color: "#2ee6a8",
  blurb: "Prices scarcity: the less capacity per remaining order, the higher the bid; dumps capacity late.",
  bid: (s) => {
    const perOrder = s.capacityLeft / Math.max(1, s.ordersLeft + 1);
    const gap = s.ceiling - s.cost;
    if (gap <= 0) return null;
    let share;
    if (s.ordersLeft <= 4) share = 0.12;            // endgame: spend it or lose it
    else if (perOrder < 0.8) share = 0.75;          // scarce: only rich orders
    else if (perOrder < 1.6) share = 0.5;
    else share = 0.3;                               // plenty: chase volume
    if (s.orderSize >= 4 && gap < 5 && s.ordersLeft > 6) return null; // big, thin, early: pass
    return clampBid(s.cost + Math.max(1, gap * share), s);
  },
};
export const zufallFix = {
  id: "zufall-fix", name: "Zufall-fix", version: "v1", color: "#8f7bff",
  blurb: "Seeded pseudo-random bid between cost + 1 and the ceiling. Same state, same bid, forever.",
  bid: (s) => {
    if (s.capacityLeft < s.orderSize || s.ceiling <= s.cost) return null;
    const rand = seededRandom(seedToInt(
      ["zufall", s.orderIndex, s.orderSize, s.ceiling, s.capacityLeft, s.seat].join(":"),
    ));
    const roll = rand();
    if (roll < 0.12) return null;
    return s.cost + 1 + Math.floor(rand() * (s.ceiling - s.cost));
  },
};
export const sparfuchs = {
  id: "sparfuchs", name: "Sparfuchs", version: "v1", color: "#37c8ff",
  blurb: "Only carries small orders (1-2 units) at cost + 2. Never wastes a unit of capacity.",
  bid: (s) => (s.orderSize <= 2 ? clampBid(s.cost + 2, s) : null),
};
export const spiegel = {
  id: "spiegel", name: "Spiegel", version: "v1", color: "#ff7847",
  blurb: "Mirrors the ceiling: bids 82% of it, whatever the order. Loves generous ceilings.",
  bid: (s) => clampBid(Math.floor(s.ceiling * 0.82), s),
};

export const referenceBots = [sprintV2, margeV2, taktikV2, zufallFix, sparfuchs, spiegel];
export const allBotVersions = [
  sprintV1, sprintV2, margeV1, margeV2, taktikV1, taktikV2, zufallFix, sparfuchs, spiegel,
];
export function botById(id) {
  return allBotVersions.find((b) => b.id === id) || referenceBots[0];
}
export function botLabel(bot) {
  return bot.name + " " + bot.version;
}
