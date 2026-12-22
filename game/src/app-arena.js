// BotArena app: Arena live duel, Replay, Leaderboard, Version comparison, Developer.
// Every screen is rendered from the real engine in engine-duel.js; nothing is hard-coded.
import { runDuel, explainOrder } from "./engine-duel.js";
import { referenceBots, allBotVersions, botById, botLabel } from "./bots-reference.js";
import { runRoundRobin, compareBotVersions } from "./league-and-versions.js";
import { botInterfaceExample, exportDuelLogJSON, importDuelLogJSON, downloadDuelLog } from "./bot-interface.js";

const params = new URLSearchParams(location.search);
const state = {
  tab: params.get("shot") || "arena",
  botA: params.get("a") || "taktik-v2",
  botB: params.get("b") || "marge-v2",
  seed: params.get("seed") || "10035",
  cursor: Number(params.get("at") || 16), // events revealed, 0..60
  playing: false,
  timer: null,
  imported: null,
  versionX: "taktik-v1",
  versionY: "taktik-v2",
};
if (!["arena", "replay", "league", "versions", "dev"].includes(state.tab)) state.tab = "arena";
if (params.get("shot") === "replay" && !params.get("at")) state.cursor = 41;
if (params.get("shot") === "arena" && !params.get("at")) state.cursor = 14;

const app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function currentDuel() {
  return state.imported || runDuel(state.seed, botById(state.botA), botById(state.botB));
}
function flatEvents(duel) {
  return duel.legs.flatMap((leg, legIndex) =>
    leg.events.map((event) => ({ leg, legIndex, event })));
}
function botOptions(selected, versions) {
  return (versions ? allBotVersions : referenceBots)
    .map((b) => `<option value="${b.id}"${b.id === selected ? " selected" : ""}>${botLabel(b)}</option>`).join("");
}

function botCard(bot, seat, event, isWinner, decided) {
  const bid = seat === "A" ? event.bidA : event.bidB;
  const valid = seat === "A" ? event.validA : event.validB;
  const reason = seat === "A" ? event.reasonA : event.reasonB;
  const capacity = seat === "A" ? event.capacityA : event.capacityB;
  const score = seat === "A" ? event.scoreA : event.scoreB;
  const bidHtml = bid === null
    ? `<div class="bid pass">PASS</div>`
    : `<div class="bid">${bid}<small> pts sealed bid</small></div>`;
  const tied = event.bidA !== null && event.bidA === event.bidB && event.validA && event.validB;
  const verdict = !decided ? "bidding…"
    : isWinner ? `★ WINS ORDER · +${event.earned} pts`
    : tied ? "equal bid — Seat A priority"
    : valid ? "outbid: lowest valid bid wins" : esc(reason);
  return `<section class="card botcard" style="--c:${bot.color}">
    <div class="seat">Seat ${seat}${seat === "A" ? " · tie priority" : ""}</div>
    <div class="botname">${esc(botLabel(bot))}</div>
    <div class="blurb">${esc(bot.blurb)}</div>
    ${bidHtml}
    <div class="verdict ${isWinner ? "win" : "lose"}">${verdict}</div>
    <div class="meters">
      <div class="meter"><div class="lab">Capacity left</div><div class="val">${capacity} / 24</div>
        <div class="bar"><i style="width:${(capacity / 24) * 100}%"></i></div></div>
      <div class="meter"><div class="lab">Score this leg</div><div class="val">${score} pts</div>
        <div class="bar"><i style="width:${Math.min(100, score * 1.6)}%"></i></div></div>
    </div></section>`;
}

function stageHtml(duel, cursor) {
  const flat = flatEvents(duel);
  const shown = Math.max(1, Math.min(60, cursor));
  const { leg, legIndex, event } = flat[shown - 1];
  const botSeatA = botById(leg.seatA), botSeatB = botById(leg.seatB);
  const chips = (legIdx) => duel.legs[legIdx].events.map((e, i) => {
    const globalIndex = legIdx * 30 + i + 1;
    const winnerBot = e.winnerSeat ? botById(e.winnerSeat === "A" ? duel.legs[legIdx].seatA : duel.legs[legIdx].seatB) : null;
    const bg = globalIndex <= shown && winnerBot ? `background:${winnerBot.color};color:#10131f;font-weight:800` : "";
    return `<div class="chip${globalIndex === shown ? " now" : ""}" style="${bg}" title="Order ${e.order}">${e.order}</div>`;
  }).join("");
  const totalOne = duel.totals[duel.bots[0]], totalTwo = duel.totals[duel.bots[1]];
  const soFar = { [duel.bots[0]]: 0, [duel.bots[1]]: 0 };
  for (const item of flat.slice(0, shown)) if (item.event.winner) soFar[item.event.winner] += item.event.earned;
  const finished = shown >= 60;
  return `
  <div class="stage">
    ${botCard(botSeatA, "A", event, event.winnerSeat === "A", true)}
    <section class="card ordercard">
      <div class="orderno">Leg ${legIndex + 1} of 2 · seats ${legIndex ? "swapped" : "as drawn"} · order ${event.order} / 30</div>
      <div class="orderbig">${event.size} unit${event.size===1?"":"s"}</div>
      <div class="units">${"▣".repeat(event.size)}${"▢".repeat(5 - event.size)}</div>
      <div class="ordergrid">
        <div><div class="lab">Ceiling</div><div class="val">${event.ceiling} pts</div></div>
        <div><div class="lab">Cost 3×${event.size}</div><div class="val">${event.cost} pts</div></div>
        <div><div class="lab">Margin room</div><div class="val">${event.ceiling - event.cost} pts</div></div>
      </div>
      <div class="why">${esc(explainOrder(event, botLabel(botSeatA), botLabel(botSeatB)))}</div>
      <div class="why" style="border-color:var(--amber)">${finished
        ? `Duel over: ${esc(botLabel(botById(duel.bots[0])))} ${totalOne} — ${totalTwo} ${esc(botLabel(botById(duel.bots[1])))}. ${duel.winner === "draw" ? "Equal totals: draw." : esc(botLabel(botById(duel.winner))) + " wins the duel."}`
        : `Duel total so far (both legs): ${esc(botLabel(botById(duel.bots[0])))} ${soFar[duel.bots[0]]} — ${soFar[duel.bots[1]]} ${esc(botLabel(botById(duel.bots[1])))}. Higher total after leg 2 wins; equal totals draw.`}</div>
    </section>
    ${botCard(botSeatB, "B", event, event.winnerSeat === "B", true)}
  </div>
  <div class="striplab">Leg 1 — ${esc(botLabel(botById(duel.legs[0].seatA)))} in Seat A</div>
  <div class="strip">${chips(0)}</div>
  <div class="striplab">Leg 2 — seats swapped, same 30 orders, capacity reset to 24</div>
  <div class="strip">${chips(1)}</div>`;
}

function transportHtml() {
  return `<div class="transport">
    <button class="act" id="t-start">⏮ Start</button>
    <button class="act" id="t-back">◀ Step back</button>
    <button class="act" id="t-play">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="act" id="t-fwd">Step forward ▶</button>
    <button class="act" id="t-end">End ⏭</button>
    <input type="range" id="t-range" min="1" max="60" value="${Math.max(1, state.cursor)}">
    <span class="pos">order ${Math.max(1, state.cursor)} / 60 (2 legs × 30)</span>
  </div>`;
}

function wireTransport() {
  const go = (cursor) => { state.cursor = Math.max(1, Math.min(60, cursor)); render(); };
  document.getElementById("t-start").onclick = () => go(1);
  document.getElementById("t-back").onclick = () => go(state.cursor - 1);
  document.getElementById("t-fwd").onclick = () => go(state.cursor + 1);
  document.getElementById("t-end").onclick = () => go(60);
  document.getElementById("t-range").oninput = (e) => go(Number(e.target.value));
  document.getElementById("t-play").onclick = () => {
    state.playing = !state.playing;
    clearInterval(state.timer);
    if (state.playing) {
      if (state.cursor >= 60) state.cursor = 1;
      state.timer = setInterval(() => {
        if (state.cursor >= 60) { state.playing = false; clearInterval(state.timer); }
        else state.cursor++;
        render();
      }, 650);
    }
    render();
  };
}

function renderArena() {
  const duel = currentDuel();
  app.innerHTML = `
  <div class="controls">
    <label>Bot A<select id="sel-a">${botOptions(state.botA, true)}</select></label>
    <label>Bot B<select id="sel-b">${botOptions(state.botB, true)}</select></label>
    <label>Seed<input id="inp-seed" value="${esc(state.seed)}" size="10"></label>
    <button class="act" id="btn-run">⚔ Run duel</button>
    <button class="act" id="btn-random">🎲 Random seed</button>
    <div class="seedhash"><div class="lab">seed · duel-log hash</div>
      <div class="big">${esc(duel.seed)} · ${duel.hash.slice(0, 12)}…</div></div>
  </div>
  ${stageHtml(duel, state.cursor)}
  ${transportHtml()}`;
  const rerun = () => {
    state.botA = document.getElementById("sel-a").value;
    state.botB = document.getElementById("sel-b").value;
    state.seed = document.getElementById("inp-seed").value.trim() || "1";
    state.imported = null; state.cursor = 1; state.playing = false; clearInterval(state.timer);
    render();
  };
  document.getElementById("btn-run").onclick = rerun;
  document.getElementById("sel-a").onchange = rerun;
  document.getElementById("sel-b").onchange = rerun;
  document.getElementById("btn-random").onclick = () => {
    document.getElementById("inp-seed").value = String(Math.floor(Math.random() * 900000) + 10000);
    rerun();
  };
  wireTransport();
}

function renderReplay() {
  const duel = currentDuel();
  app.innerHTML = `
  <div class="replayhead">
    <div><div class="lab">Replay · seed</div><div class="huge">${esc(duel.seed)}</div></div>
    <div><div class="lab">Duel-log hash (same seed + bots = same hash)</div><div class="huge">${duel.hash.slice(0, 12)}</div></div>
    <div><div class="lab">Final total</div><div class="huge" style="color:var(--amber)">${duel.totals[duel.bots[0]]} : ${duel.totals[duel.bots[1]]}</div></div>
  </div>
  <div class="controls">
    <label>Bot A<select id="sel-a">${botOptions(state.botA, true)}</select></label>
    <label>Bot B<select id="sel-b">${botOptions(state.botB, true)}</select></label>
    <label>Open from seed<input id="inp-seed" value="${esc(state.seed)}" size="10"></label>
    <button class="act" id="btn-run">↺ Reopen duel</button>
    <button class="act" id="btn-export">⬇ Export JSON log</button>
    <span class="small">Step all 60 orders — each order explains why it was won or lost.</span>
  </div>
  ${stageHtml(duel, state.cursor)}
  ${transportHtml()}`;
  document.getElementById("btn-run").onclick = () => {
    state.botA = document.getElementById("sel-a").value;
    state.botB = document.getElementById("sel-b").value;
    state.seed = document.getElementById("inp-seed").value.trim() || "1";
    state.imported = null; state.cursor = 1; render();
  };
  document.getElementById("btn-export").onclick = () => downloadDuelLog(currentDuel());
  wireTransport();
}

function renderLeague() {
  const { rows, fixtures } = runRoundRobin(referenceBots, state.seed);
  const body = rows.map((r, i) => `<tr>
    <td><span class="rank">${i + 1}</span>&nbsp; <span class="dot" style="--c:${r.bot.color}"></span><b>${esc(botLabel(r.bot))}</b>
      <div class="small">${esc(r.bot.blurb)}</div></td>
    <td>${r.played}</td><td>${r.wins}</td><td>${r.draws}</td><td>${r.losses}</td>
    <td><b style="font-size:20px;color:var(--amber)">${r.points}</b></td>
    <td>${r.averageScore.toFixed(1)}</td><td>${r.scoreFor} : ${r.scoreAgainst}</td></tr>`).join("");
  const fixtureRows = fixtures.map((d) => `<tr><td>${esc(botLabel(botById(d.bots[0])))} vs ${esc(botLabel(botById(d.bots[1])))}</td>
    <td>${esc(d.seed)}</td><td><b>${d.totals[d.bots[0]]} : ${d.totals[d.bots[1]]}</b></td>
    <td>${d.winner === "draw" ? "draw" : esc(botLabel(botById(d.winner)))}</td><td style="font-family:ui-monospace,monospace">${d.hash.slice(0, 8)}</td></tr>`).join("");
  app.innerHTML = `
  <h2>Leaderboard — round-robin of all ${referenceBots.length} built-in bots</h2>
  <p class="sub">Every pair meets twice (both seat orders, two seeds from base seed <b>${esc(state.seed)}</b>).
  League points: 3 per win, 1 per draw. ${fixtures.length} duels, each 2 legs × 30 orders.</p>
  <table><tr><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>For : against</th></tr>${body}</table>
  <h2 style="margin-top:16px">All ${fixtures.length} fixtures</h2>
  <div class="scrollbox"><table><tr><th>Fixture</th><th>Seed</th><th>Total</th><th>Winner</th><th>Log hash</th></tr>${fixtureRows}</table></div>`;
}

function renderVersions() {
  const versionX = botById(state.versionX), versionY = botById(state.versionY);
  const opponents = referenceBots.filter((b) => b.name !== versionY.name).slice(0, 3);
  const seeds = [state.seed, state.seed + "-b", state.seed + "-c"];
  const cmp = compareBotVersions(versionX, versionY, opponents, seeds);
  const perOpponent = opponents.map((opp) => {
    const sum = (runs, id) => runs.filter((d) => d.bots.includes(opp.id))
      .reduce((acc, d) => acc + d.totals[id], 0);
    return `<tr><td>vs ${esc(botLabel(opp))}</td><td>${sum(cmp.runs.x, versionX.id)}</td>
      <td>${sum(cmp.runs.y, versionY.id)}</td>
      <td><b>${sum(cmp.runs.y, versionY.id) - sum(cmp.runs.x, versionX.id) >= 0 ? "+" : ""}${sum(cmp.runs.y, versionY.id) - sum(cmp.runs.x, versionX.id)}</b></td></tr>`;
  }).join("");
  const changed = cmp.changedOrders.slice(0, 5).map((c) => `<tr>
    <td>${esc(c.opponent)}</td><td>${esc(c.seed)}</td><td>leg ${c.leg} · order ${c.order}</td>
    <td>${c.size}u · ceil ${c.ceiling}</td>
    <td>${c.bidBefore ?? "pass"} → ${c.bidAfter ?? "pass"}</td>
    <td><b>${c.before} → ${c.after}</b></td></tr>`).join("");
  app.innerHTML = `
  <h2>Version comparison — same opponents, same seeds, only the bot changed</h2>
  <div class="controls">
    <label>Version X (old)<select id="sel-x">${botOptions(state.versionX, true)}</select></label>
    <label>Version Y (new)<select id="sel-y">${botOptions(state.versionY, true)}</select></label>
    <label>Base seed<input id="inp-seed" value="${esc(state.seed)}" size="10"></label>
    <button class="act" id="btn-cmp">Compare</button>
    <span class="small">${cmp.duelsEach} duels each vs ${opponents.map((o) => esc(botLabel(o))).join(", ")} on seeds ${seeds.map(esc).join(", ")}</span>
  </div>
  <div class="vs">
    <section class="card botcard" style="--c:${versionX.color}"><div class="seat">Version X</div>
      <div class="botname">${esc(botLabel(versionX))}</div><div class="blurb">${esc(versionX.blurb)}</div>
      <div class="total">${cmp.totalX}</div><div class="small">total pts · ${cmp.winsX}/${cmp.duelsEach} duels won</div></section>
    <div class="mid"><div class="lab small">DIFFERENCE Y − X</div>
      <div class="diff">${cmp.difference >= 0 ? "+" : ""}${cmp.difference} pts</div>
      <div class="small">${cmp.changedOrders.length} orders changed hands</div></div>
    <section class="card botcard" style="--c:${versionY.color}"><div class="seat">Version Y</div>
      <div class="botname">${esc(botLabel(versionY))}</div><div class="blurb">${esc(versionY.blurb)}</div>
      <div class="total">${cmp.totalY}</div><div class="small">total pts · ${cmp.winsY}/${cmp.duelsEach} duels won</div></section>
  </div>
  <div class="grid2" style="margin-top:14px">
    <table><tr><th>Opponent (3 seeds)</th><th>X total</th><th>Y total</th><th>Δ</th></tr>${perOpponent}</table>
    <div class="scrollbox"><table><tr><th>Changed orders</th><th>Seed</th><th>Where</th><th>Order</th><th>Bid X→Y</th><th>Result</th></tr>${changed || '<tr><td colspan="6">No order changed hands.</td></tr>'}</table></div>
  </div>
  <div class="devstrip">
    <section class="card"><h2 style="font-size:18px">Developer: the bot interface</h2><pre>${esc(botInterfaceExample)}</pre></section>
    <section class="card"><h2 style="font-size:18px">Duel log JSON</h2>
      <p class="small">Export the full log (seed, orders, both legs, every bid, hash) or import one on the Developer tab and replay it order by order. Import re-hashes the contents, so an edited log is rejected.</p>
      <button class="act" id="btn-export2">⬇ Export current duel log</button></section>
  </div>`;
  document.getElementById("btn-cmp").onclick = () => {
    state.versionX = document.getElementById("sel-x").value;
    state.versionY = document.getElementById("sel-y").value;
    state.seed = document.getElementById("inp-seed").value.trim() || "1";
    render();
  };
  document.getElementById("btn-export2").onclick = () => downloadDuelLog(currentDuel());
}

function renderDev() {
  const duel = currentDuel();
  app.innerHTML = `
  <h2>Developer page</h2>
  <p class="sub">Add a bot by adding one object to <code>game/src/bots-reference.js</code> — no engine changes needed.</p>
  <div class="grid2">
    <section class="card"><h2 style="font-size:18px">Bot interface</h2><pre>${esc(botInterfaceExample)}</pre>
      <p class="small">Rules the engine enforces: bid must be a whole number, above cost (3 × size),
      at or below the ceiling, and the bot must have the capacity. Anything else is treated as a pass
      and the replay says why. Lowest valid bid wins; equal bids go to Seat A.</p></section>
    <section class="card"><h2 style="font-size:18px">Export / import a duel log (JSON)</h2>
      <textarea id="log-text">${esc(exportDuelLogJSON(duel).slice(0, 1400))}…</textarea>
      <div class="transport">
        <button class="act" id="btn-dl">⬇ Download full log</button>
        <button class="act" id="btn-copy">Copy full log</button>
        <button class="act" id="btn-import">⬆ Import pasted log &amp; replay</button>
      </div>
      <div class="msg" id="import-msg"></div>
      <p class="small">Current duel: seed ${esc(duel.seed)}, hash ${duel.hash}, ${duel.totals[duel.bots[0]]} : ${duel.totals[duel.bots[1]]}.</p>
    </section>
  </div>`;
  document.getElementById("btn-dl").onclick = () => downloadDuelLog(currentDuel());
  document.getElementById("btn-copy").onclick = () => navigator.clipboard.writeText(exportDuelLogJSON(currentDuel()));
  document.getElementById("btn-import").onclick = () => {
    const result = importDuelLogJSON(document.getElementById("log-text").value);
    const msg = document.getElementById("import-msg");
    if (!result.ok) { msg.className = "msg err"; msg.textContent = "✗ " + result.error; return; }
    state.imported = result.log; state.cursor = 1; state.tab = "replay"; render();
  };
}

function render() {
  document.querySelectorAll("#tabs button").forEach((b) =>
    b.classList.toggle("on", b.dataset.tab === state.tab));
  ({ arena: renderArena, replay: renderReplay, league: renderLeague, versions: renderVersions, dev: renderDev })[state.tab]();
}
document.querySelectorAll("#tabs button").forEach((b) => {
  b.onclick = () => { state.tab = b.dataset.tab; state.playing = false; clearInterval(state.timer); render(); };
});
render();
