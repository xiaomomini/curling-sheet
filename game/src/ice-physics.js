// ice-physics.js — single stone motion: friction, curl, sweeping. Pure, headless-testable.
import { PHYS, clamp } from "./config.js";

export function speedOf(s) { return Math.hypot(s.vx, s.vy); }

export function launch(stone, speed, aimX, fromX, fromY, curlDir) {
  // Aim at aimX at the button's height; launch straight towards that line.
  const dy = fromY - 248; // distance hack->button height (approx, config-independent here use dy below)
  const dx = aimX - fromX;
  const d = Math.hypot(dx, dy) || 1;
  const ux = dx / d, uy = -dy / d;
  stone.x = fromX; stone.y = fromY;
  stone.vx = ux * speed; stone.vy = uy * speed;
  stone.v0 = speed; stone.curlDir = curlDir || 1;
  stone.moving = true; stone.travelled = 0; stone.state = "running";
  return stone;
}

// Advance one stone by dt. sweeping: friction + curl reduced.
// Curl acceleration grows slightly as the stone slows (real curl), but is
// proportional to speed so fast takeouts curl far less than slow draws.
export function stepStone(s, dt, sweeping) {
  if (!s.moving) return;
  let sp = speedOf(s);
  if (sp < PHYS.stopSpeed) { s.vx = 0; s.vy = 0; s.moving = false; s.state = "rest"; return; }
  const ux = s.vx / sp, uy = s.vy / sp;
  const ratio = clamp(sp / Math.max(40, s.v0 || sp), 0, 1);
  // perpendicular (lateral) curl
  const curlBase = PHYS.curlAccel * (0.35 + 0.85 * (1 - ratio) + 0.45 * ratio);
  const curlAcc = (s.curlDir || 1) * curlBase * (sweeping ? PHYS.sweepCurlMul : 1) * Math.min(1, sp / 90);
  // lateral direction: perpendicular to velocity, biased to +x for upward stones
  const px = -uy, py = ux;
  const sign = px >= 0 ? 1 : -1;
  s.vx += sign * Math.abs(px) * curlAcc * dt + px * (curlAcc * 0.15) * dt;
  s.vy += py * dt * 0; // curl kept purely lateral (x) for readable top-down play
  s.vx = clamp(s.vx, -260, 260);
  // friction along velocity
  sp = speedOf(s);
  const fric = PHYS.friction * (sweeping ? PHYS.sweepFrictionMul : 1);
  let nsp = sp - fric * dt;
  if (nsp <= 0) {
    const f = nsp; // cross zero this step: place at rest
    s.x += (s.vx / sp) * (sp * sp) / (2 * fric || 1) * (sp > 0 ? 1 : 0);
    s.y += (s.vy / sp) * (sp * sp) / (2 * fric || 1) * (sp > 0 ? 1 : 0);
    s.vx = 0; s.vy = 0; s.moving = false; s.state = "rest"; return;
  }
  const k = nsp / sp;
  s.vx *= k; s.vy *= k;
  s.x += s.vx * dt; s.y += s.vy * dt;
  s.travelled = (s.travelled || 0) + sp * dt;
}

// Headless rollout of a launched stone (no other stones) — used by AI + tests.
export function rollout(x, y, speed, aimX, curlDir, sweeping, dt = 1 / 60, maxT = 14) {
  const s = { x, y, vx: 0, vy: 0, v0: speed, curlDir, moving: true, travelled: 0 };
  launch(s, speed, aimX, x, y, curlDir);
  let t = 0;
  while (s.moving && t < maxT) { stepStone(s, dt, sweeping); t += dt; }
  return { x: s.x, y: s.y, travelled: s.travelled, time: t };
}
