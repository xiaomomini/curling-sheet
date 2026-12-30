// stones.js — stone list, collisions, out-of-play, house scoring.
import { SHEET, HOUSE, STONE_R, PHYS } from "./config.js";
import { stepStone } from "./ice-physics.js";

let nextId = 1;
export function makeStone(team, x, y) {
  return { id: nextId++, team, x, y, vx: 0, vy: 0, v0: 0, curlDir: 1,
    moving: false, state: "rest", travelled: 0, inPlay: true, swept: 0 };
}
export function stonesInPlay(stones) { return stones.filter(s => s.inPlay); }

// Elastic-ish equal-mass collisions (immediate impulse, positional separation).
export function collide(stones, onHit) {
  const act = stones.filter(s => s.inPlay);
  for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
    const a = act[i], b = act[j];
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy), min = STONE_R * 2;
    if (d === 0 || d >= min) continue;
    const nx = dx / d, ny = dy / d, overlap = min - d;
    a.x -= nx * overlap / 2; a.y -= ny * overlap / 2;
    b.x += nx * overlap / 2; b.y += ny * overlap / 2;
    const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn >= 0) continue; // separating
    const imp = -(1 + PHYS.restitution) * vn / 2;
    a.vx -= imp * nx; a.vy -= imp * ny;
    b.vx += imp * nx; b.vy += imp * ny;
    if (!a.moving && (a.vx || a.vy)) { a.moving = true; a.state = "running"; a.v0 = Math.hypot(a.vx, a.vy); }
    if (!b.moving && (b.vx || b.vy)) { b.moving = true; b.state = "running"; b.v0 = Math.hypot(b.vx, b.vy); }
    // struck stones keep their curl tendency small
    if (onHit) onHit(Math.abs(vn), a, b);
  }
}

// Advance all stones one fixed step; sweeping applies only to the delivering stone.
// Returns true while anything still moves.
export function stepAll(stones, dt, deliveredId, sweeping, onHit) {
  for (const s of stones) {
    if (!s.inPlay || !s.moving) continue;
    stepStone(s, dt, sweeping && s.id === deliveredId);
  }
  collide(stones, onHit);
  let any = false;
  for (const s of stones) {
    if (!s.inPlay) continue;
    if (s.moving && (Math.abs(s.vx) > PHYS.stopSpeed || Math.abs(s.vy) > PHYS.stopSpeed)) any = true;
    if (!s.moving) { s.vx = 0; s.vy = 0; }
    // out of play: past back line, wide of boards, or fully past top / bottom
    if (s.y < SHEET.backY - STONE_R * 0.4 || s.x < SHEET.left + SHEET.sideMargin ||
        s.x > SHEET.right - SHEET.sideMargin || s.y > SHEET.bottom - 4 || s.y < SHEET.top + 6) {
      // only retire stones that travelled (delivered / knocked past the house)
      if (s.travelled > 10 || s.y < SHEET.backY) { s.inPlay = false; s.moving = false; s.out = true; }
    }
  }
  return any;
}

export function distToButton(s) { return Math.hypot(s.x - SHEET.cx, s.y - SHEET.buttonY); }
export function inHouse(s) { return s.inPlay && distToButton(s) <= HOUSE.outer; }

// Official-style count: only the team with the stone closest to button scores,
// 1 per stone closer than the rival's closest (and inside the outer ring).
export function scoreEnd(stones) {
  const counted = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  if (!counted.length) return { team: null, points: 0, counted: [] };
  const winner = counted[0].team;
  const rivalBest = counted.find(s => s.team !== winner);
  const rivalD = rivalBest ? distToButton(rivalBest) : Infinity;
  const mine = counted.filter(s => s.team === winner && distToButton(s) < rivalD);
  return { team: winner, points: mine.length, counted: mine, winnerDistance: distToButton(counted[0]) };
}

// 0 = neutral expected value for a hypothetical stone list (from `team` view).
export function expectedPoints(stones, team) {
  const r = scoreEnd(stones);
  if (!r.team) return 0;
  return r.team === team ? r.points : -r.points;
}
export function shotRock(stones) {
  const c = stones.filter(inHouse).sort((a, b) => distToButton(a) - distToButton(b));
  return c.length ? c[0] : null;
}
export function anyMoving(stones) { return stones.some(s => s.inPlay && s.moving); }
