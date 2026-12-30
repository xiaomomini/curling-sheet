// match.js — ends, turn order, hammer, scores, screen state machine.
import { TOTAL_ENDS, STONES_PER_TEAM } from "./config.js";
import { makeStone, scoreEnd, stonesInPlay } from "./stones.js";

export function newMatch() {
  return {
    screen: "title", // title | play | endSummary | matchOver | paused(overlay flag)
    paused: false,
    end: 1, totalEnds: TOTAL_ENDS, extraEnd: false,
    hammer: "BLUE", // RED scored last gets hammer to other; end1 RED first => BLUE hammer
    scores: { RED: [], BLUE: [] }, // per end
    stones: [], thrown: { RED: 0, BLUE: 0 }, // stones delivered this end per team
    turn: "RED", turnIndex: 0, // 0..7 delivery order in this end
    delivering: null, // stone currently sliding
    toast: null, toastT: 0,
    lastEndResult: null, winner: null,
    aimX: 640, weight: 0, curlDir: 1, dragging: false, dragStartY: 0,
    sweeping: false, sweptDistance: 0,
    message: "", statusT: 0,
    endTimer: 0,
  };
}

export function totals(m) {
  return { RED: m.scores.RED.reduce((a, b) => a + b, 0), BLUE: m.scores.BLUE.reduce((a, b) => a + b, 0) };
}

// Delivery order for an end: non-hammer team throws first, hammer last (alternating).
export function deliveryOrder(m) {
  const first = m.hammer === "RED" ? "BLUE" : "RED";
  const seq = [];
  for (let i = 0; i < STONES_PER_TEAM; i++) { seq.push(first); seq.push(first === "RED" ? "BLUE" : "RED"); }
  return seq;
}

export function startMatch(m) {
  m.scores = { RED: [], BLUE: [] };
  m.hammer = "BLUE"; m.end = 1; m.extraEnd = false; m.winner = null;
  startEnd(m);
  m.screen = "play";
}

export function startEnd(m) {
  m.stones = []; m.thrown = { RED: 0, BLUE: 0 }; m.turnIndex = 0;
  m.turn = deliveryOrder(m)[0];
  m.delivering = null; m.sweeping = false; m.weight = 0; m.curlDir = 1;
  m.message = `${m.turn} TO THROW — END ${m.end}${m.extraEnd ? " (EXTRA)" : ""}`;
  m.statusT = 3;
}

export function beginDelivery(m, stone) {
  m.delivering = stone; m.sweeping = false; m.sweptDistance = 0;
  m.stones.push(stone); m.thrown[stone.team]++;
}

export function finishDelivery(m) {
  // Hog-line rule (simplified): a delivered stone that never crossed the hog
  // line and stopped short is removed.
  const s = m.delivering;
  if (s && s.inPlay && s.y > 500 + 26) { s.inPlay = false; s.out = true; s.hogFault = true; }
  m.delivering = null; m.sweeping = false;
  m.turnIndex++;
  const order = deliveryOrder(m);
  if (m.turnIndex >= order.length) { completeEnd(m); return; }
  m.turn = order[m.turnIndex];
}

export function completeEnd(m) {
  const r = scoreEnd(m.stones);
  const scorer = r.team; // may be null (blank)
  m.scores.RED.push(scorer === "RED" ? r.points : 0);
  m.scores.BLUE.push(scorer === "BLUE" ? r.points : 0);
  const stolen = scorer && scorer !== m.hammer;
  m.lastEndResult = { scorer, points: r.points, stolen: !!stolen, stones: stonesInPlay(m.stones) };
  if (scorer) m.hammer = scorer === "RED" ? "BLUE" : "RED";
  const t = totals(m);
  const isLast = m.end >= TOTAL_ENDS;
  if (isLast && t.RED === t.BLUE && !m.extraEnd) {
    m.toast = `TIED ${t.RED}–${t.BLUE} — EXTRA END`; m.toastT = 4;
    m.end = TOTAL_ENDS + 1; m.extraEnd = true; m.screen = "endSummary"; m.endTimer = 0;
    return;
  }
  if ((isLast || m.extraEnd) && t.RED !== t.BLUE) {
    m.winner = t.RED > t.BLUE ? "RED" : "BLUE";
    m.screen = "matchOver"; m.toastT = 0;
    return;
  }
  if (!m.extraEnd) m.end++;
  m.screen = "endSummary"; m.endTimer = 0;
  m.toast = scorer ? `${scorer} SCORES ${r.points}${stolen ? " — STEAL!" : ""}` : "BLANK END — HAMMER STAYS";
  m.toastT = 4;
}

export function nextAfterSummary(m) {
  const t = totals(m);
  if ((m.extraEnd || m.end > TOTAL_ENDS) && t.RED !== t.BLUE) { m.winner = t.RED > t.BLUE ? "RED" : "BLUE"; m.screen = "matchOver"; return; }
  if (m.end > TOTAL_ENDS && !m.extraEnd) { m.winner = t.RED > t.BLUE ? "RED" : t.BLUE > t.RED ? "BLUE" : null; m.screen = "matchOver"; return; }
  startEnd(m); m.screen = "play";
}

export function stonesRemaining(m, team) { return STONES_PER_TEAM - m.thrown[team]; }
export function isPlayerTurn(m) { return m.turn === "RED" && !m.delivering; }
