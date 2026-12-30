// ice-physics.js — stone motion: launch, stepStone friction/curl/sweep, rollout
import { PHYS, SHEET, STONE_RADIUS, clamp } from "./config.js";

export function launchStone(stone, speed, angleRad, curlDir) {
  stone.vx = Math.sin(angleRad) * speed;
  stone.vy = -Math.cos(angleRad) * speed;
  stone.curlDir = curlDir || 1;
  stone.moving = true;
  stone.swept = false;
  stone.travel = 0;
  stone.age = 0;
}

// Curl strength: slow stones curl more, fast stones nearly straight.
export function curlFactor(speed) {
  const t = clamp(speed / PHYS.curlRefSpeed, 0, 2.2);
  // at low speed -> near curlMax, at high speed -> near curlMin
  const k = PHYS.curlMax - (PHYS.curlMax - PHYS.curlMin) * clamp(t, 0, 1.6) / 1.6;
  return k;
}

// One fixed-step update of a single stone. `sweeping` reduces friction & curl.
export function stepStone(stone, dt, sweeping) {
  if (!stone.moving) return;
  let speed = Math.hypot(stone.vx, stone.vy);
  if (speed < PHYS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return;
  }
  const fr = sweeping ? PHYS.friction * PHYS.sweepFrictionFactor : PHYS.friction;
  const newSpeed = Math.max(0, speed - fr * dt);
  let ux = stone.vx / speed;
  let uy = stone.vy / speed;

  // lateral acceleration perpendicular to velocity, scaled by remaining speed
  if (stone.curlDir) {
    const cf = curlFactor(speed) * (sweeping ? PHYS.sweepCurlFactor : 1);
    const aLat = PHYS.curlAccel * cf * clamp(speed / PHYS.curlRefSpeed, 0, 1.25);
    // perpendicular (right of travel for +1)
    const px = -uy;
    const py = ux;
    const sign = stone.curlDir >= 0 ? 1 : -1;
    ux += px * sign * (aLat / Math.max(speed, 20)) * dt;
    uy += py * sign * (aLat / Math.max(speed, 20)) * dt;
    const n = Math.hypot(ux, uy) || 1;
    ux /= n;
    uy /= n;
  }

  stone.vx = ux * newSpeed;
  stone.vy = uy * newSpeed;
  const dx = stone.vx * dt;
  const dy = stone.vy * dt;
  stone.x += dx;
  stone.y += dy;
  stone.travel = (stone.travel || 0) + Math.hypot(dx, dy);
  stone.age = (stone.age || 0) + dt;

  if (newSpeed < PHYS.stopSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
  }
}

// Predict where a stone launched at (speed, angle, curlDir) comes to rest.
// Headless rollout used for the aim-line hint and AI short-check.
export function rollout(startX, startY, speed, angleRad, curlDir, opts = {}) {
  const st = { x: startX, y: startY, vx: 0, vy: 0, curlDir, team: opts.team };
  launchStone(st, speed, angleRad, curlDir);
  const dt = opts.dt || 1 / 60;
  const maxT = opts.maxT || 14;
  let t = 0;
  let swept = opts.sweep || false;
  while (st.moving && t < maxT) {
    stepStone(st, dt, swept);
    t += dt;
    if (st.y < SHEET.backY || st.x < SHEET.x0 || st.x > SHEET.x1) break;
  }
  return { x: st.x, y: st.y, travel: st.travel, path: opts.path, stopped: !st.moving };
}

// Estimate remaining travel distance for a moving stone under current conditions.
export function remainingTravel(stone, sweeping) {
  const speed = Math.hypot(stone.vx, stone.vy);
  const fr = sweeping ? PHYS.friction * PHYS.sweepFrictionFactor : PHYS.friction;
  return (speed * speed) / (2 * fr);
}

export { STONE_RADIUS };
