// shots.js — staged deterministic scenes for ?shot=start|sweep|end|steal
// Every frame is a real computed state: scripted deliveries are launched with
// the real physics, stepped (including collisions, sweeping and trails) and
// scored by the real match/stones modules.
import { SHEET, PHYS, clamp, speedToDrag } from "./config.js";
import { launchStone } from "./ice-physics.js";
import { makeStone, stepAll, anyMoving } from "./stones.js";
import {
  createMatch,
  beginMatch,
  prepareDelivery,
  commitDelivery,
  afterThrowStops,
  currentThrower,
  advanceAfterEnd,
} from "./match.js";
import { recordTrail, fadeTrail, markTrailSettled } from "./sweep.js";

const DT = 1 / 60;
const START_X = SHEET.cx;
const START_Y = SHEET.hackY + 4;

function cloneForSim(stones) {
  return stones
    .filter((s) => s.inPlay)
    .map((s) => ({
      id: s.id,
      team: s.team,
      x: s.x,
      y: s.y,
      vx: 0,
      vy: 0,
      curlDir: 0,
      moving: false,
      delivered: false,
      inPlay: true,
      stopped: true,
      knocked: false,
      trail: [],
    }));
}

// Headless single-stone rollout in the presence of the current stones.
function simOnce(stones, team, speed, angle, curlDir, sweep) {
  const list = cloneForSim(stones);
  const st = makeStone(team, START_X, START_Y, { curlDir });
  st.delivered = true;
  list.push(st);
  launchStone(st, speed, angle, curlDir);
  const sweepId = sweep ? st.id : -1;
  let t = 0;
  while (anyMoving(list) && t < 14) {
    stepAll(list, DT, { sweepId });
    t += DT;
  }
  for (const s of list) {
    s.moving = false;
    s.vx = 0;
    s.vy = 0;
  }
  stepAll(list, DT, { sweepId: -1 });
  return { x: st.x, y: st.y, out: !st.inPlay };
}

// Iteratively solve launch speed + aim so a stone rests at (tx, ty).
function solvePlacement(stones, team, tx, ty, curlDir, sweep) {
  let dist = Math.hypot(tx - START_X, START_Y - ty);
  let speed = Math.sqrt(2 * PHYS.friction * (sweep ? PHYS.sweepFrictionFactor : 1) * Math.max(dist, 20));
  speed = clamp(speed, 112, 300);
  let aimX = tx;
  let best = null;
  for (let it = 0; it < 60; it++) {
    const angle = Math.atan2(aimX - START_X, START_Y - ty);
    const r = simOnce(stones, team, speed, angle, curlDir, sweep);
    const err = Math.hypot(r.x - tx, r.y - ty);
    if (!best || err < best.err) best = { speed, angle, err, rest: r };
    if (err < 0.8) break;
    aimX -= (r.x - tx) * 0.75;
    aimX = clamp(aimX, SHEET.x0 - 120, SHEET.x1 + 120);
    // d(rest.y)/d(speed) is roughly -4.5 px per px/s (steeper while sweeping)
    speed = clamp(speed + (r.y - ty) * (sweep ? 0.16 : 0.22), 108, 300);
  }
  return best;
}

// Run one real delivery on the match state.
// opts: { sweep, stopY } -> if stopY is hit, the stone is left mid-flight.
function runThrow(m, team, curlDir, speed, angle, opts = {}) {
  const del = prepareDelivery(m, team, curlDir);
  const stone = del.stone;
  stone.x = START_X;
  stone.y = START_Y;
  launchStone(stone, speed, angle, curlDir);
  stone.delivered = true;
  commitDelivery(m, stone);
  const sweep = !!opts.sweep;
  m.sweepId = sweep ? stone.id : -1;
  let t = 0;
  let mid = false;
  while (anyMoving(m.stones) && t < 14) {
    stepAll(m.stones, DT, { sweepId: sweep ? stone.id : -1 });
    if (sweep && stone.moving) {
      recordTrail(stone, DT);
      fadeTrail(stone, DT, true);
      markTrailSettled(stone);
    }
    t += DT;
    if (opts.stopY !== undefined && stone.moving && stone.y <= opts.stopY) {
      mid = true;
      break;
    }
  }
  if (mid) {
    // leave the stone running; the frame is captured mid-delivery
    m.phase = "sliding";
    m.sweepId = stone.id;
    return { mid: true, t, stone, res: null };
  }
  m.sweepId = -1;
  for (const s of m.stones) {
    if (s.moving) {
      s.moving = false;
      s.vx = 0;
      s.vy = 0;
    }
  }
  // one more step so stop-state hog faults / out-of-play are resolved
  stepAll(m.stones, DT, { sweepId: -1 });
  for (const s of m.stones) {
    if (s.trail && s.trail.length) markTrailSettled(s);
  }
  const res = afterThrowStops(m);
  // drop stones that left play (out the back / sides / hog fault)
  m.stones = m.stones.filter((s) => s.inPlay !== false);
  return { mid: false, t, stone, res };
}

// Play a scripted list of throws. Entry: {tx,ty,curl} | {angle,speed,curl}
function playScript(m, entries, opts = {}) {
  let last = null;
  for (const e of entries) {
    const team = currentThrower(m);
    const curlDir = e.curl ?? 1;
    let speed;
    let angle;
    if (e.angle !== undefined) {
      speed = e.speed;
      angle = e.angle;
    } else {
      const sol = solvePlacement(m.stones, team, e.tx, e.ty, curlDir, false);
      speed = sol.speed;
      angle = sol.angle;
    }
    last = runThrow(m, team, curlDir, speed, angle, { sweep: false });
    if (last.res === "summary") {
      if (opts.finishEnd) advanceAfterEnd(m);
      else break;
    }
  }
  return last;
}

const OUT_R = { angle: 0.5, speed: 250, curl: 1 };
const OUT_L = { angle: -0.5, speed: 250, curl: -1 };

// Base for the sweep/steal scenes: end 1 RED steals 2, end 2 BLUE scores 1
// -> totals RED 2, BLUE 1, hammer RED entering end 3.
function playBaseHammerRed(m) {
  // end 1: BLUE hammer, RED steals 2 (two red counters, all blue out)
  playScript(
    m,
    [
      { tx: 608, ty: 250, curl: 1 }, // R1 counter
      OUT_R, // B1 out
      { tx: 668, ty: 246, curl: -1 }, // R2 counter
      OUT_L, // B2 out
      { tx: 744, ty: 330, curl: 1 }, // R3 outside house
      OUT_R, // B3 out
      { tx: 640, ty: 420, curl: -1 }, // R4 guard
      OUT_L, // B4 out
    ],
    { finishEnd: true }
  );
  // end 2: BLUE still has hammer, scores 1 (B1 button, R2 closer than other blue)
  playScript(
    m,
    [
      OUT_L, // R1 out
      { tx: 636, ty: 240, curl: 1 }, // B1 button
      { tx: 596, ty: 300, curl: -1 }, // R2 in house
      { tx: 740, ty: 340, curl: 1 }, // B2 outside house
      OUT_L, // R3 out
      { tx: 628, ty: 420, curl: 1 }, // B3 guard
      OUT_R, // R4 out
      OUT_L, // B4 out
    ],
    { finishEnd: true }
  );
}

// Base for the end scene: end 1 BLUE scores 1 (hammer BLUE), end 2 RED
// scores 2 (hammer goes to BLUE) -> totals RED 2 BLUE 1, hammer BLUE.
function playBaseHammerBlue(m) {
  // end 1: BLUE hammer, BLUE scores 1 (B1 button, R2 closer than other blue)
  playScript(
    m,
    [
      OUT_L, // R1 out
      { tx: 636, ty: 240, curl: 1 }, // B1 button
      { tx: 596, ty: 300, curl: -1 }, // R2 in house
      { tx: 740, ty: 340, curl: 1 }, // B2 outside
      OUT_R, // R3 out
      { tx: 628, ty: 420, curl: 1 }, // B3 guard
      OUT_L, // R4 out
      OUT_R, // B4 out
    ],
    { finishEnd: true }
  );
  // end 2: RED hammer, RED scores 2 -> hammer goes to BLUE
  playScript(
    m,
    [
      OUT_R, // B1 out
      { tx: 608, ty: 250, curl: -1 }, // R1 counter
      OUT_L, // B2 out
      { tx: 668, ty: 246, curl: 1 }, // R2 counter
      OUT_R, // B3 out
      { tx: 744, ty: 330, curl: -1 }, // R3 outside
      OUT_L, // B4 out
      { tx: 640, ty: 420, curl: 1 }, // R4 guard
    ],
    { finishEnd: true }
  );
}

function stageSweep(m, seed) {
  playBaseHammerRed(m);
  m.end = 3;
  m.throwIndex = 0;
  m.throwsInEnd = 0;
  m.hammerAtStart = "RED";
  m.order = ["BLUE", "RED", "BLUE", "RED", "BLUE", "RED", "BLUE", "RED"];
  m.stones = [];
  m.toast = null;
  m.endResult = null;
  m.phase = "aim";
  // five settled stones around the house (centre lane left open)
  playScript(m, [
    { tx: 716, ty: 300, curl: -1 }, // B1 in house
    { tx: 578, ty: 228, curl: 1 }, // R1 in house
    { tx: 640, ty: 174, curl: 1 }, // B2 in house behind the button
    { tx: 562, ty: 292, curl: -1 }, // R2 in house
    { tx: 552, ty: 404, curl: 1 }, // B3 guard
  ]);
  // featured: RED's 6th stone, sweeping up the centre
  const team = currentThrower(m);
  const sol = solvePlacement(m.stones, team, 642, 238, -1, true);
  const out = runThrow(m, team, -1, sol.speed, sol.angle, { sweep: true, stopY: 350 });
  if (out.mid) m.chargeDrag = speedToDrag(sol.speed);
  return {
    kind: "sweep",
    sweepPhase: out.t,
    featuredId: out.stone.id,
    sweepActive: true,
    aim: { x: sol.speed, y: sol.angle },
    solution: sol.err,
  };
}

function stageSteal(m, seed) {
  playBaseHammerRed(m);
  m.end = 3;
  m.throwIndex = 0;
  m.throwsInEnd = 0;
  m.hammerAtStart = "RED";
  m.order = ["BLUE", "RED", "BLUE", "RED", "BLUE", "RED", "BLUE", "RED"];
  m.stones = [];
  m.toast = null;
  m.endResult = null;
  m.phase = "aim";
  // seven settled stones: BLUE lying 2 (B1, B2 inside any red), centre lane open
  playScript(m, [
    { tx: 696, ty: 230, curl: 1 }, // B1 (d ~59)
    { tx: 706, ty: 336, curl: -1 }, // R1
    { tx: 568, ty: 244, curl: -1 }, // B2 (d ~72)
    { tx: 570, ty: 338, curl: 1 }, // R2
    { tx: 548, ty: 412, curl: 1 }, // B3 guard
    { tx: 820, ty: 250, curl: -1 }, // R3
    { tx: 750, ty: 424, curl: 1 }, // B4
  ]);
  const team = currentThrower(m);
  const sol = solvePlacement(m.stones, team, 632, 200, 1, true);
  const out = runThrow(m, team, 1, sol.speed, sol.angle, { sweep: true, stopY: 385 });
  if (out.mid) m.chargeDrag = speedToDrag(sol.speed);
  return {
    kind: "steal",
    sweepPhase: out.t,
    featuredId: out.stone.id,
    sweepActive: true,
    aim: { x: sol.speed, y: sol.angle },
    solution: sol.err,
  };
}

function stageEnd(m, seed) {
  playBaseHammerBlue(m);
  m.end = 3;
  m.throwIndex = 0;
  m.throwsInEnd = 0;
  m.hammerAtStart = "BLUE";
  m.order = ["RED", "BLUE", "RED", "BLUE", "RED", "BLUE", "RED", "BLUE"];
  m.stones = [];
  m.toast = null;
  m.endResult = null;
  m.phase = "aim";
  // end 3: RED steals 2 from BLUE -> toast + hammer stays with BLUE
  const last = playScript(
    m,
    [
      { tx: 626, ty: 240, curl: 1 }, // R1
      { tx: 722, ty: 300, curl: -1 }, // B1
      { tx: 664, ty: 280, curl: -1 }, // R2
      { tx: 572, ty: 326, curl: 1 }, // B2
      OUT_R, // R3 peel miss out
      { tx: 600, ty: 410, curl: 1 }, // B3 guard
      OUT_L, // R4 out
      OUT_R, // B4 last-stone miss out the back
    ],
    { finishEnd: false }
  );
  // hold the summary frame mid-toast
  if (m.toast) m.toast.t = 0.65;
  m.timer = 1.5;
  m.phase = "summary";
  return { kind: "end", sweepPhase: 0, featuredId: -1, sweepActive: false, lastRes: last && last.res };
}

export function runStagedShot(kind, seed = 7) {
  const m = createMatch(seed);
  beginMatch(m);
  if (kind === "start") {
    m.screen = "title";
    m.phase = "aim";
    return { match: m, scene: { kind: "start", sweepPhase: 0, featuredId: -1, sweepActive: false }, clock: 0.4 };
  }
  let scene;
  if (kind === "sweep") scene = stageSweep(m, seed);
  else if (kind === "steal") scene = stageSteal(m, seed);
  else scene = stageEnd(m, seed);
  m.screen = "play";
  return { match: m, scene, clock: 1.3 };
}
