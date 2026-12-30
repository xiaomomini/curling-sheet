// ai-skip.js — candidate simulation, chooseShot, sweep decision
import { SHEET, STONE_RADIUS, RINGS, clamp } from "./config.js";
import { launchStone } from "./ice-physics.js";
import { makeStone, stepAll, anyMoving, expectedPoints, isInHouse, liveStones } from "./stones.js";
import { rollout } from "./ice-physics.js";

export const AI_WEIGHTS = {
  GUARD: { speed: 120, drag: 24 },
  DRAW: { speed: 177, drag: 108 },
  TAKEOUT: { speed: 238, drag: 172 },
};

function cloneStones(stones) {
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

// Run a candidate shot headless from the hack and score the outcome.
export function simulateShot(stones, team, speed, angle, curlDir, opts = {}) {
  const list = cloneStones(stones);
  const st = makeStone(team, SHEET.cx, SHEET.hackY + 4, { curlDir });
  st.delivered = true;
  list.push(st);
  launchStone(st, speed, angle, curlDir);
  const dt = 1 / 60;
  const maxT = opts.maxT || 12;
  let t = 0;
  while (anyMoving(list) && t < maxT) {
    stepAll(list, dt, {});
    t += dt;
  }
  for (const s of list) if (s.moving) s.moving = false;
  const value = expectedPoints(list, team);
  const rest = { x: st.x, y: st.y, inPlay: st.inPlay, out: !!st.out, hogFault: !!st.hogFault };
  return { value, rest, stones: list, time: t };
}

// Build candidate aim/weight/curl combinations around the centre line and
// around stones currently in the house.
function buildCandidates(stones, team) {
  const cands = [];
  const offsets = [-60, -45, -30, -15, 0, 15, 30, 45, 60];
  const weights = [AI_WEIGHTS.GUARD, AI_WEIGHTS.DRAW, AI_WEIGHTS.TAKEOUT];
  const curls = [-1, 1];
  const base = SHEET.cx;
  // centre-line candidates
  for (const off of offsets) {
    for (const wt of weights) {
      for (const c of curls) {
        if (Math.abs(off) > 45 && wt === AI_WEIGHTS.GUARD) continue;
        cands.push({ tx: base + off, speed: wt.speed, wt, curlDir: c, kind: "centre" });
      }
    }
  }
  // target-stone candidates (aim at the stone, takeout weight)
  const targets = liveStones(stones).filter((s) => s.y < SHEET.hogY && s.y > SHEET.backY + 20);
  for (const tg of targets) {
    for (const dx of [-14, 0, 14]) {
      for (const sp of [AI_WEIGHTS.TAKEOUT.speed, AI_WEIGHTS.TAKEOUT.speed + 18]) {
        for (const c of curls) {
          cands.push({ tx: tg.x + dx, ty: tg.y, speed: sp, curlDir: c, kind: "hit" });
        }
      }
    }
  }
  return cands;
}

// Choose the best shot for `team`. Aim angle is computed from the hack to the
// target x at the target line (button, house front, or a target stone).
export function chooseShot(m, team) {
  const stones = m.stones.filter((s) => s.inPlay);
  const cands = buildCandidates(stones, team);
  const startX = SHEET.cx;
  const startY = SHEET.hackY + 4;
  let best = null;
  const rng = m.rng || Math.random;
  for (const c of cands) {
    const aimY = c.ty || (c.kind === "hit" ? SHEET.buttonY : SHEET.buttonY + 20);
    // offset is applied perpendicular to travel at the target line
    const tx = c.tx;
    // rough angle: aim offset scaled from the target line back to the hack
    const dx = tx - startX;
    const dy = startY - aimY;
    // point the stone so it passes near tx at the target line, less curl
    // correction is handled by simulation
    const angle = Math.atan2(dx * 0.86, dy);
    const res = simulateShot(stones, team, c.speed, angle, c.curlDir);
    // small preference for keeping stones in play and not giving up the house
    let val = res.value;
    if (res.rest.out) val -= 0.15;
    if (res.rest.hogFault) val -= 0.3;
    // slight preference for draws/guards with hammer so the AI does not
    // always peel; deterministic via weights
    if (c.kind === "centre" && c.wt === AI_WEIGHTS.DRAW) val += 0.05;
    if (!best || val > best.val) {
      best = { val, c, angle, rest: res.rest, aimY };
    }
  }
  // skill error: aim jitter ±2 px at the target line, weight ±1.5%
  const aimJitter = (rng() * 2 - 1) * 2;
  const weightJitter = 1 + (rng() * 2 - 1) * 0.015;
  const speed = clamp(best.c.speed * weightJitter, 80, 330);
  const dx = best.c.tx + aimJitter - startX;
  const dy = startY - best.aimY;
  const angle = Math.atan2(dx * 0.86, dy);
  return {
    speed,
    angle,
    curlDir: best.c.curlDir,
    tx: best.c.tx,
    ty: best.aimY,
    kind: best.c.kind,
    wt: best.c.wt,
    value: best.val,
    rest: best.rest,
    // target rest y used to decide when AI sweeping is needed
    sweepTargetY: best.rest.y,
  };
}

// Decide whether the AI should sweep its running stone. Sweep when a
// no-sweep rollout would stop short of the planned resting point.
export function aiSweepDecision(stone, shot) {
  if (!stone || !stone.moving || !shot) return false;
  const speed = Math.hypot(stone.vx, stone.vy);
  if (speed < 20) return false;
  const ang = Math.atan2(stone.vx, -stone.vy);
  // predict rest without sweeping
  const noSweep = rollout(stone.x, stone.y, speed, ang, 0, { team: stone.team, maxT: 6 });
  const targetY = shot.sweepTargetY;
  if (targetY === undefined) return false;
  // moving up the sheet: short means final y greater (closer to hack) than target
  return noSweep.y > targetY + 2.5;
}
