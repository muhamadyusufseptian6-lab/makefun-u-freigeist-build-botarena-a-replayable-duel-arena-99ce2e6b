// BotArena duel engine: 30 sealed-bid delivery orders, played twice with seats swapped.
// Rules: size 1-5 units, ceiling 8-28 pts, each bot starts a leg with 24 capacity,
// cost is 3 pts per unit, a valid bid is an integer above cost and at or below the
// ceiling with enough capacity left, the lowest valid bid wins and earns bid minus
// cost, equal bids go to Seat A (fixed priority), no valid bid means nobody wins.
export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const TIE_PRIORITY_SEAT = "A";

export function seedToInt(seed) {
  const text = String(seed);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function seededRandom(seedInt) {
  let a = seedInt >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateOrders(seed) {
  const rand = seededRandom(seedToInt("orders:" + seed));
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({
      index: i + 1,
      size: 1 + Math.floor(rand() * 5),
      ceiling: 8 + Math.floor(rand() * 21),
    });
  }
  return orders;
}

export function orderCost(order) {
  return order.size * COST_PER_UNIT;
}

export function validateBid(bid, order, capacityLeft) {
  if (bid === null || bid === undefined) return { valid: false, reason: "passed" };
  if (!Number.isInteger(bid)) return { valid: false, reason: "bid is not a whole number" };
  if (capacityLeft < order.size) return { valid: false, reason: "not enough capacity left" };
  if (bid <= orderCost(order)) return { valid: false, reason: "bid at or below cost " + orderCost(order) };
  if (bid > order.ceiling) return { valid: false, reason: "bid above ceiling " + order.ceiling };
  return { valid: true, reason: "valid bid" };
}

function visibleState(order, capacityLeft, seat, ordersLeft) {
  return {
    orderIndex: order.index,
    orderSize: order.size,
    ceiling: order.ceiling,
    cost: orderCost(order),
    capacityLeft,
    ordersLeft,
    seat,
  };
}

export function playLeg(orders, seatABot, seatBBot) {
  const bots = { A: seatABot, B: seatBBot };
  const capacity = { A: START_CAPACITY, B: START_CAPACITY };
  const score = { A: 0, B: 0 };
  const events = [];
  for (const order of orders) {
    const ordersLeft = ORDERS_PER_DUEL - order.index;
    const raw = {
      A: bots.A.bid(visibleState(order, capacity.A, "A", ordersLeft)),
      B: bots.B.bid(visibleState(order, capacity.B, "B", ordersLeft)),
    };
    const check = {
      A: validateBid(raw.A, order, capacity.A),
      B: validateBid(raw.B, order, capacity.B),
    };
    let winnerSeat = null;
    let why;
    if (check.A.valid && check.B.valid) {
      if (raw.A < raw.B) { winnerSeat = "A"; why = "lowest valid bid wins"; }
      else if (raw.B < raw.A) { winnerSeat = "B"; why = "lowest valid bid wins"; }
      else { winnerSeat = TIE_PRIORITY_SEAT; why = "equal bids: fixed Seat A priority decides"; }
    } else if (check.A.valid) { winnerSeat = "A"; why = "only valid bid"; }
    else if (check.B.valid) { winnerSeat = "B"; why = "only valid bid"; }
    else why = "no valid bid: order goes to nobody";
    let earned = 0;
    if (winnerSeat) {
      earned = raw[winnerSeat] - orderCost(order);
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += earned;
    }
    events.push({
      order: order.index, size: order.size, ceiling: order.ceiling, cost: orderCost(order),
      bidA: raw.A ?? null, bidB: raw.B ?? null,
      validA: check.A.valid, validB: check.B.valid,
      reasonA: check.A.reason, reasonB: check.B.reason,
      winnerSeat, winner: winnerSeat ? bots[winnerSeat].id : null, earned, why,
      capacityA: capacity.A, capacityB: capacity.B, scoreA: score.A, scoreB: score.B,
    });
  }
  return { seatA: seatABot.id, seatB: seatBBot.id, events, scoreA: score.A, scoreB: score.B };
}

export function hashDuelLog(logWithoutHash) {
  const text = JSON.stringify(logWithoutHash);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

export function runDuel(seed, botOne, botTwo) {
  const orders = generateOrders(seed);
  const leg1 = playLeg(orders, botOne, botTwo);
  const leg2 = playLeg(orders, botTwo, botOne);
  const totalOne = leg1.scoreA + leg2.scoreB;
  const totalTwo = leg1.scoreB + leg2.scoreA;
  const log = {
    app: "BotArena", logVersion: 1, seed: String(seed),
    bots: [botOne.id, botTwo.id], tiePrioritySeat: TIE_PRIORITY_SEAT,
    orders, legs: [leg1, leg2],
    totals: { [botOne.id]: totalOne, [botTwo.id]: totalTwo },
    winner: totalOne === totalTwo ? "draw" : totalOne > totalTwo ? botOne.id : botTwo.id,
  };
  log.hash = hashDuelLog(log);
  return log;
}

export function explainOrder(event, nameA, nameB) {
  const bidText = (bid, valid, reason) =>
    bid === null ? "passed" : "bid " + bid + (valid ? "" : " (invalid: " + reason + ")");
  const head = "Order " + event.order + ": " + event.size + " units, ceiling " + event.ceiling +
    ", cost " + event.cost + ". " + nameA + " " + bidText(event.bidA, event.validA, event.reasonA) +
    "; " + nameB + " " + bidText(event.bidB, event.validB, event.reasonB) + ".";
  if (!event.winnerSeat) return head + " " + event.why + ".";
  const winnerName = event.winnerSeat === "A" ? nameA : nameB;
  return head + " " + winnerName + " wins (" + event.why + "), spends " + event.size +
    " capacity and earns " + event.earned + " points.";
}
