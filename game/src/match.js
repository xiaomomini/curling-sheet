// match.js — match state: ends, order, hammer, scores, state machine, toast
import { RULES, SHEET, makeRng, clamp } from "./config.js";
import { makeStone, scoreEnd, liveStones } from "./stones.js";

export function createMatch(seed = 1) {
  const m = {
    seed,
    rng: makeRng(seed),
    screen: "title", // title | play | over
    paused: false,
    phase: "aim", // aim | sliding | summary | over
    end: 1,
    hammer: "BLUE", // RED throws first in end 1 -> BLUE has hammer
    hammerAtStart: "BLUE",
    endStarter: "RED",
    order: [],
    throwIndex: 0, // 0..7 within the end
    throwsInEnd: 0,
    scores: { RED: new Array(9).fill(0), BLUE: new Array(9).fill(0) },
    totals: { RED: 0, BLUE: 0 },
    stones: [],
    delivering: null, // { team, curlDir }
    sweepId: -1,
    lastShot: null,
    toast: null, // { text, kind, t, dur }
    endResult: null, // { team, points, steal, blank }
    timer: 0, // phase timer (summary pause, AI think)
    winner: null,
    extraNumber: 0,
    shotsTaken: 0,
  };
  m.order = buildOrder(m.endStarter);
  return m;
}

export function buildOrder(first) {
  const other = first === "RED" ? "BLUE" : "RED";
  return [first, other, first, other, first, other, first, other];
}

export function endColumn(end) {
  return end <= RULES.ends ? end - 1 : RULES.ends; // 0..7 regulation, 8 = E
}

export function displayEnd(m) {
  return m.end > RULES.ends ? `EXTRA END` : `END ${m.end} OF ${RULES.ends}`;
}

export function addScore(m, team, points) {
  const col = endColumn(m.end);
  m.scores[team][col] += points;
  m.totals[team] += points;
}

export function currentThrower(m) {
  return m.order[m.throwIndex % m.order.length];
}

export function nextThrower(m) {
  if (m.throwIndex >= RULES.stonesPerEnd) return null;
  return m.order[m.throwIndex];
}

export function isLastThrowOfEnd(m) {
  return m.throwIndex === RULES.stonesPerEnd - 1;
}

export function beginMatch(m) {
  m.screen = "play";
  m.paused = false;
  m.phase = "aim";
  m.end = 1;
  m.extraNumber = 0;
  m.hammer = "BLUE";
  m.hammerAtStart = "BLUE";
  m.endStarter = "RED";
  m.order = buildOrder(m.endStarter);
  m.throwIndex = 0;
  m.throwsInEnd = 0;
  m.scores.RED.fill(0);
  m.scores.BLUE.fill(0);
  m.totals.RED = 0;
  m.totals.BLUE = 0;
  m.stones = [];
  m.delivering = null;
  m.sweepId = -1;
  m.toast = null;
  m.endResult = null;
  m.winner = null;
  m.timer = 0;
  m.shotsTaken = 0;
}

export function startEnd(m) {
  m.hammerAtStart = m.hammer;
  m.endStarter = m.hammer === "RED" ? "BLUE" : "RED";
  m.order = buildOrder(m.endStarter);
  m.throwIndex = 0;
  m.throwsInEnd = 0;
  m.stones = [];
  m.delivering = null;
  m.sweepId = -1;
  m.phase = "aim";
  m.timer = 0;
}

// Prepare the delivering stone at the hack; returns { stone, team }.
export function prepareDelivery(m, team, curlDir) {
  const stone = makeStone(team, SHEET.cx, SHEET.hackY + 4, { curlDir });
  m.delivering = { team, curlDir, stone };
  return m.delivering;
}

export function commitDelivery(m, stone) {
  m.stones.push(stone);
  m.sweepId = -1;
  m.phase = "sliding";
  m.shotsTaken++;
}

// Called once all stones have stopped after a delivery.
export function afterThrowStops(m) {
  m.delivering = null;
  m.sweepId = -1;
  m.throwIndex++;
  m.throwsInEnd = m.throwIndex;
  if (m.throwIndex >= RULES.stonesPerEnd) {
    finishEnd(m);
    m.phase = "summary";
    m.timer = 2.2;
    return "summary";
  }
  m.phase = "aim";
  return "next";
}

export function finishEnd(m) {
  const live = liveStones(m.stones);
  const res = scoreEnd(live);
  const team = res.team;
  const points = res.points;
  const wasHammer = m.hammerAtStart;
  if (points > 0 && team) {
    addScore(m, team, points);
    const steal = team !== wasHammer;
    m.endResult = { team, points, steal, blank: false };
    m.toast = {
      text: `${team} SCORES ${points}${steal ? " — STEAL!" : ""}`,
      kind: team,
      t: 0,
      dur: 2.2,
    };
    m.hammer = team === "RED" ? "BLUE" : "RED";
  } else {
    addScore(m, "RED", 0);
    addScore(m, "BLUE", 0);
    m.endResult = { team: null, points: 0, steal: false, blank: true };
    m.toast = { text: "BLANK END", kind: "NEUTRAL", t: 0, dur: 2.2 };
    // blank end keeps the hammer
  }
  // update hammer at start of the next end
  m.hammerAtStart = m.hammer;
  return m.endResult;
}

// Advance from end summary to next end or match over.
export function advanceAfterEnd(m) {
  const tied = m.totals.RED === m.totals.BLUE;
  const regulationDone = m.end >= RULES.ends;
  if (regulationDone && !tied) {
    m.phase = "over";
    m.screen = "over";
    m.winner = m.totals.RED > m.totals.BLUE ? "RED" : "BLUE";
    return "over";
  }
  if (regulationDone && tied) {
    m.extraNumber++;
    if (m.end === RULES.ends) m.end = RULES.ends + 1;
    else m.end = m.end + 1;
  } else if (m.end < RULES.ends) {
    m.end++;
  } else {
    // extra end tied again -> another extra end
    m.extraNumber++;
    m.end++;
  }
  startEnd(m);
  return "next";
}

export function updateToast(m, dt) {
  if (!m.toast) return;
  m.toast.t += dt;
  if (m.toast.t > m.toast.dur && m.phase !== "summary") m.toast = null;
}

export function setToast(m, text, kind = "NEUTRAL", dur = 1.4) {
  m.toast = { text, kind, t: 0, dur };
}

// Per-frame timer update for summary / AI think phases (outside physics).
export function tickMatch(m, dt) {
  updateToast(m, dt);
  if (m.phase === "summary") {
    m.timer -= dt;
    if (m.timer <= 0) {
      if (m.toast) m.toast.t = Math.min(m.toast.t, m.toast.dur);
      return advanceAfterEnd(m);
    }
  }
  if (m.phase === "aim" && m.thinkTimer > 0) {
    m.thinkTimer -= dt;
    if (m.thinkTimer <= 0) {
      m.thinkTimer = 0;
      return "throw";
    }
  }
  return null;
}

// Build a plain snapshot for tests (window.__game).
export function snapshot(m) {
  return {
    screen: m.screen,
    paused: m.paused,
    phase: m.phase,
    end: m.end,
    extra: m.extraNumber > 0,
    hammer: m.hammer,
    hammerAtStart: m.hammerAtStart,
    scores: {
      RED: m.scores.RED.slice(),
      BLUE: m.scores.BLUE.slice(),
      totals: { RED: m.totals.RED, BLUE: m.totals.BLUE },
    },
    stones: m.stones.map((s) => ({
      id: s.id,
      team: s.team,
      x: s.x,
      y: s.y,
      moving: s.moving,
      inPlay: s.inPlay,
      swept: s.swept,
      trail: s.trail ? s.trail.length : 0,
      sweptLen: s.trail ? s.trail.length : 0,
    })),
    delivering: m.delivering
      ? {
          team: m.delivering.team,
          curlDir: m.delivering.curlDir,
          stone: { x: m.delivering.stone.x, y: m.delivering.stone.y, moving: m.delivering.stone.moving },
        }
      : null,
    sweepId: m.sweepId,
    toast: m.toast ? m.toast.text : null,
    winner: m.winner,
    totals: { RED: m.totals.RED, BLUE: m.totals.BLUE },
  };
}
