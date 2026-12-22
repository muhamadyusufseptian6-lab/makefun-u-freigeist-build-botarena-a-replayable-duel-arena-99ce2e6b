// Developer surface: the bot interface, and JSON export / import of a full duel log.
import { hashDuelLog } from "./engine-duel.js";

export const botInterfaceExample = [
  "// A bot is a function. It receives only what it may see and",
  "// returns one whole-number bid, or null to pass.",
  "function myBot(state) {",
  "  // state = { orderIndex, orderSize, ceiling, cost,",
  "  //           capacityLeft, ordersLeft, seat }",
  "  if (state.capacityLeft < state.orderSize) return null;",
  "  const bid = state.cost + 3;      // valid: above cost,",
  "  return bid <= state.ceiling ? bid : null;  // at/below ceiling",
  "}",
].join("\n");

export function exportDuelLogJSON(duelLog) {
  return JSON.stringify(duelLog, null, 2);
}

export function importDuelLogJSON(text) {
  let log;
  try {
    log = JSON.parse(text);
  } catch {
    return { ok: false, error: "That text is not valid JSON." };
  }
  const problems = validateDuelLog(log);
  if (problems.length) return { ok: false, error: problems.join(" ") };
  const { hash, ...unsigned } = log;
  const recomputed = hashDuelLog(unsigned);
  if (recomputed !== hash) {
    return { ok: false, error: "Hash mismatch: log says " + hash + ", contents hash to " + recomputed + ". The log was edited after the duel." };
  }
  return { ok: true, log };
}

export function validateDuelLog(log) {
  const problems = [];
  if (!log || typeof log !== "object") return ["Log is not an object."];
  if (log.app !== "BotArena") problems.push("Missing app: \"BotArena\".");
  if (typeof log.seed !== "string") problems.push("Missing seed.");
  if (!Array.isArray(log.bots) || log.bots.length !== 2) problems.push("bots must name two bots.");
  if (!Array.isArray(log.orders) || log.orders.length !== 30) problems.push("orders must hold exactly 30 orders.");
  if (!Array.isArray(log.legs) || log.legs.length !== 2) problems.push("legs must hold the two seat-swapped playings.");
  else for (const leg of log.legs) {
    if (!Array.isArray(leg.events) || leg.events.length !== 30) {
      problems.push("Each leg must hold 30 order events.");
      break;
    }
  }
  if (typeof log.hash !== "string") problems.push("Missing log hash.");
  return problems;
}

export function downloadDuelLog(duelLog) {
  const blob = new Blob([exportDuelLogJSON(duelLog)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "botarena-seed-" + duelLog.seed + "-" + duelLog.hash.slice(0, 8) + ".json";
  link.click();
  URL.revokeObjectURL(url);
}
