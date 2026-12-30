// sweep.js — brush trail recording + sweeper animation phase
import { PALETTE, clamp } from "./config.js";

export const TRAIL_INTERVAL = 0.08;
export const TRAIL_FADE_DELAY = 1.2; // seconds after stopping before fading
export const TRAIL_FADE_RATE = 0.16; // alpha per second

// Record a brush stroke if the stone has been swept long enough since the
// last one. Points are laid down along the stone's path with a slanted
// angle (perpendicular to travel, alternating like broom strokes).
export function recordTrail(stone, dt) {
  if (!stone.trail) stone.trail = [];
  stone.trailClock = (stone.trailClock || 0) + dt;
  if (stone.trailClock < TRAIL_INTERVAL) return;
  stone.trailClock = 0;
  const speed = Math.hypot(stone.vx, stone.vy);
  const travel = Math.atan2(stone.vx, -stone.vy); // 0 = straight up the sheet
  const n = stone.trail.length;
  // alternate slant side so strokes look like back-and-forth brushwork
  const side = n % 2 === 0 ? 1 : -1;
  const slant = 0.95 * side; // radians from travel direction
  stone.trail.push({
    x: stone.x,
    y: stone.y,
    angle: travel + slant,
    travel,
    side,
    alpha: 1,
    age: 0,
    sweep: true,
  });
  if (stone.trail.length > 90) stone.trail.shift();
}

// Slow fade of the recorded trail. Called every physics frame for all stones.
export function fadeTrail(stone, dt, sweepingNow) {
  if (!stone.trail || stone.trail.length === 0) return;
  // while the stone is being swept the trail stays at full brightness
  if (sweepingNow) return;
  for (const p of stone.trail) {
    p.age += dt;
    if (p.fade) {
      p.alpha -= TRAIL_FADE_RATE * dt;
    } else if (p.age > TRAIL_FADE_DELAY) {
      p.fade = true;
    }
  }
  stone.trail = stone.trail.filter((p) => p.alpha > 0.02);
}

// Called when a stone stops: give the trail a short grace period so the last
// strokes remain readable on screen, then it fades.
export function markTrailSettled(stone) {
  if (!stone.trail) return;
  for (const p of stone.trail) {
    p.age = Math.max(p.age, TRAIL_FADE_DELAY * 0.55);
  }
}

// Sweeper animation: returns two broom positions/strokes flanking a stone.
// `phase` advances with real time; calls alternate forward/back strokes.
export function sweeperPose(stone, phase) {
  const speed = Math.hypot(stone.vx, stone.vy);
  const dirAng = speed > 1 ? Math.atan2(stone.vx, -stone.vy) : 0;
  const nx = Math.cos(dirAng); // perpendicular right vector
  const ny = Math.sin(dirAng);
  // brooms work just ahead of the stone nose
  const aheadX = stone.x + Math.sin(dirAng) * 30;
  const aheadY = stone.y - Math.cos(dirAng) * 30;
  const pose = [];
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const stroke = Math.sin(phase * 11 + i * Math.PI);
    const across = side * 27 + stroke * 9 * side;
    const along = Math.cos(phase * 11 + i * Math.PI) * 13;
    const bx = aheadX + nx * across + Math.sin(dirAng) * along;
    const by = aheadY + ny * across - Math.cos(dirAng) * along;
    // handle points away from the stone, toward the delivery end
    const hx = bx + nx * side * 54 + Math.sin(dirAng) * 34;
    const hy = by + ny * side * 54 - Math.cos(dirAng) * 34;
    pose.push({ x: bx, y: by, hx, hy, side, stroke, sweepAngle: Math.atan2(by - hy, bx - hx) });
  }
  return pose;
}

export function clearTrails(stones) {
  for (const s of stones) {
    if (s.trail) s.trail.length = 0;
  }
}

export { PALETTE, clamp };
