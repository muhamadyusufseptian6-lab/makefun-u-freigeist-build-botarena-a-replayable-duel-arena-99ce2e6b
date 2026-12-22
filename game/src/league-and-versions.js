// Round-robin leaderboard and bot version comparison, both driven by runDuel.
import { runDuel } from "./engine-duel.js";
import { botLabel } from "./bots-reference.js";

export function runRoundRobin(bots, baseSeed) {
  const table = new Map(bots.map((b) => [b.id, {
    bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreFor: 0, scoreAgainst: 0,
  }]));
  const fixtures = [];
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      // Each pair meets twice: once per seat order, on two different seeds.
      const meetings = [
        runDuel(baseSeed + "-" + i + "v" + j, bots[i], bots[j]),
        runDuel(baseSeed + "-" + j + "v" + i, bots[j], bots[i]),
      ];
      for (const duel of meetings) {
        fixtures.push(duel);
        const [idOne, idTwo] = duel.bots;
        const one = table.get(idOne), two = table.get(idTwo);
        one.played++; two.played++;
        one.scoreFor += duel.totals[idOne]; one.scoreAgainst += duel.totals[idTwo];
        two.scoreFor += duel.totals[idTwo]; two.scoreAgainst += duel.totals[idOne];
        if (duel.winner === "draw") {
          one.draws++; two.draws++; one.points += 1; two.points += 1;
        } else if (duel.winner === idOne) {
          one.wins++; two.losses++; one.points += 3;
        } else {
          two.wins++; one.losses++; two.points += 3;
        }
      }
    }
  }
  const rows = [...table.values()].sort((a, b) =>
    b.points - a.points || (b.scoreFor - b.scoreAgainst) - (a.scoreFor - a.scoreAgainst) ||
    botLabel(a.bot).localeCompare(botLabel(b.bot)));
  for (const row of rows) row.averageScore = row.played ? row.scoreFor / row.played : 0;
  return { rows, fixtures };
}

function outcomeFor(event, botId, leg) {
  if (!event.winnerSeat) return "nobody";
  const winnerId = event.winnerSeat === "A" ? leg.seatA : leg.seatB;
  return winnerId === botId ? "won" : "lost";
}

export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const runs = { x: [], y: [] };
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0;
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const duelX = runDuel(seed, versionX, opponent);
      const duelY = runDuel(seed, versionY, opponent);
      runs.x.push(duelX); runs.y.push(duelY);
      totalX += duelX.totals[versionX.id];
      totalY += duelY.totals[versionY.id];
      if (duelX.winner === versionX.id) winsX++;
      if (duelY.winner === versionY.id) winsY++;
      for (let legIndex = 0; legIndex < 2; legIndex++) {
        const legX = duelX.legs[legIndex], legY = duelY.legs[legIndex];
        for (let k = 0; k < legX.events.length; k++) {
          const ex = legX.events[k], ey = legY.events[k];
          const ox = outcomeFor(ex, versionX.id, legX);
          const oy = outcomeFor(ey, versionY.id, legY);
          if (ox !== oy) {
            changedOrders.push({
              opponent: botLabel(opponent), seed: String(seed), leg: legIndex + 1,
              order: ex.order, size: ex.size, ceiling: ex.ceiling,
              before: ox, after: oy,
              bidBefore: legX.seatA === versionX.id ? ex.bidA : ex.bidB,
              bidAfter: legY.seatA === versionY.id ? ey.bidA : ey.bidB,
            });
          }
        }
      }
    }
  }
  return {
    versionX, versionY, opponents, seeds, runs,
    totalX, totalY, difference: totalY - totalX, winsX, winsY,
    duelsEach: opponents.length * seeds.length, changedOrders,
  };
}
