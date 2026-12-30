// stones.js — makeStone, collide, stepAll, out-of-play, hog fault, scoreEnd, expectedPoints, shotRock
import { PHYS, SHEET, STONE_RADIUS, RINGS, clamp } from "./config.js";
import { stepStone } from "./ice-physics.js";

let NEXT_ID = 1;

export function resetIds() {
  NEXT_ID = 1;
}

export function makeStone(team, x, y, opts = {}) {
  return {
    id: NEXT_ID++,
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    curlDir: opts.curlDir || 1,
    moving: false,
    delivered: false,
    swept: false,
    knocked: false,
    inPlay: true,
    stopped: false,
    travel: 0,
    age: 0,
    trail: [],
  };
}

export function isInHouse(s, margin = 0) {
  const dx = s.x - SHEET.cx;
  const dy = s.y - SHEET.buttonY;
  return Math.hypot(dx, dy) <= RINGS[0].r + margin;
}

export function isInPlay(s) {
  if (s.y < SHEET.backY) return false;
  if (s.y > SHEET.y1 + 40) return false;
  if (s.x < SHEET.x0 || s.x > SHEET.x1) return false;
  if (s.y < SHEET.y0 - 10) return false;
  return true;
}

// Equal-mass circle collision: separate overlap, exchange normal velocity
// with restitution. Knocked stones lose their curl.
export function collide(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d2 = dx * dx + dy * dy;
  const minD = STONE_RADIUS * 2;
  if (d2 >= minD * minD || d2 === 0) return 0;
  const d = Math.sqrt(d2);
  const nx = dx / d;
  const ny = dy / d;
  const overlap = minD - d;
  a.x -= nx * overlap * 0.5;
  a.y -= ny * overlap * 0.5;
  b.x += nx * overlap * 0.5;
  b.y += ny * overlap * 0.5;
  const rvx = b.vx - a.vx;
  const rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn > 0) return 0;
  const j = -(1 + PHYS.restitution) * vn * 0.5;
  a.vx -= j * nx;
  a.vy -= j * ny;
  b.vx += j * nx;
  b.vy += j * ny;
  // resting stones that receive an impulse must start moving
  if (Math.hypot(a.vx, a.vy) > PHYS.stopSpeed) a.moving = true;
  if (Math.hypot(b.vx, b.vy) > PHYS.stopSpeed) b.moving = true;
  if (a.delivered) a.knocked = true;
  if (b.delivered) b.knocked = true;
  a.curlDir = 0;
  b.curlDir = 0;
  return Math.abs(vn);
}

// Advance all stones by dt. Returns list of collision events {x,y,strength}
// and removes stones that leave play. `sweepId` is the id of the stone
// currently being swept (or -1). `hog` marks delivered stones not yet past
// the hog line so they can be faulted on stop.
export function stepAll(stones, dt, opts = {}) {
  const sweepId = opts.sweepId ?? -1;
  const events = [];
  for (const s of stones) {
    if (!s.moving) continue;
    const sw = s.id === sweepId;
    s.swept = sw;
    stepStone(s, dt, sw);
    if (sw && s.moving) s.sweepTime = (s.sweepTime || 0) + dt;
  }
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      if (!a.moving && !b.moving) continue;
      const vn = collide(a, b);
      if (vn > 0) {
        events.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, strength: clamp(vn / 180, 0.08, 1) });
      }
    }
  }
  // out of play
  for (const s of stones) {
    if (!s.inPlay) continue;
    if (!isInPlay(s)) {
      s.inPlay = false;
      s.moving = false;
      s.out = true;
    }
  }
  // delivery hog fault: a delivered stone that comes to rest short of the hog line
  for (const s of stones) {
    if (s.delivered && !s.moving && s.inPlay && !s.stopped && !s.knocked) {
      s.stopped = true;
      if (s.y > SHEET.hogY + STONE_RADIUS * 0.2) {
        s.inPlay = false;
        s.out = true;
        s.hogFault = true;
      }
    }
  }
  return events;
}

export function anyMoving(stones) {
  for (const s of stones) if (s.moving) return true;
  return false;
}

export function liveStones(stones) {
  return stones.filter((s) => s.inPlay);
}

// Sort stones in the house by distance to the button.
export function rankedHouse(stones) {
  return liveStones(stones)
    .filter((s) => isInHouse(s, 0))
    .map((s) => ({ s, d: Math.hypot(s.x - SHEET.cx, s.y - SHEET.buttonY) }))
    .sort((a, b) => a.d - b.d);
}

// Standard curling scoring: the team with the closest stone scores 1 for each
// of its stones closer than the opponent's closest stone.
export function scoreEnd(stones) {
  const ranked = rankedHouse(stones);
  if (ranked.length === 0) return { team: null, points: 0, ranked };
  const firstTeam = ranked[0].s.team;
  // all of the ranked stones belong to one team? count until opponent stone
  let points = 0;
  for (const r of ranked) {
    if (r.s.team === firstTeam) points++;
    else break;
  }
  // If only one team has stones (possible after knockouts) the above loop
  // already handles it because ranked only contains in-house stones.
  return { team: points > 0 ? firstTeam : null, points, ranked };
}

// Score a house from `team`'s point of view plus small positional bonuses.
// Used by the AI skip to evaluate candidate shots.
export function expectedPoints(stones, team) {
  const res = scoreEnd(stones);
  let val = 0;
  if (res.team === team) val += res.points;
  else if (res.team) val -= res.points;
  // shot rock bonus (closest stone in house)
  if (res.ranked.length) {
    const shot = res.ranked[0].s;
    const d = res.ranked[0].d;
    const closeness = 1 - clamp(d / RINGS[0].r, 0, 1);
    if (shot.team === team) val += 0.35 + closeness * 0.5;
    else val -= 0.25 + closeness * 0.4;
  }
  // guard value: own stones sitting between hog and house
  for (const s of liveStones(stones)) {
    if (s.y > SHEET.buttonY + RINGS[0].r && s.y < SHEET.hogY) {
      const own = s.team === team;
      const centre = 1 - clamp(Math.abs(s.x - SHEET.cx) / 140, 0, 1);
      val += (own ? 0.1 : -0.05) * centre;
    }
  }
  return val;
}

export function shotRock(stones) {
  const ranked = rankedHouse(stones);
  return ranked.length ? ranked[0].s : null;
}
