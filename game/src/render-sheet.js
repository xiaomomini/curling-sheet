// render-sheet.js — rink, ice, rings, lines, stones, shadows, brush trail, brooms, aim line, weight meter
import {
  W,
  H,
  PALETTE,
  SHEET,
  RINGS,
  STONE_RADIUS,
  PHYS,
  WEIGHTS,
  TEAMS,
  TITLE,
  makeRng,
  clamp,
  dragToSpeed,
} from "./config.js";
import { rollout } from "./ice-physics.js";
import { sweeperPose } from "./sweep.js";

// deterministic pebble speckle + lamp positions
const rng = makeRng(20260611);
const PEBBLE = [];
for (let i = 0; i < 420; i++) {
  PEBBLE.push({
    x: SHEET.x0 + rng() * (SHEET.x1 - SHEET.x0),
    y: SHEET.y0 + rng() * (SHEET.y1 - SHEET.y0),
    r: 0.6 + rng() * 1.5,
    a: 0.05 + rng() * 0.12,
  });
}
const LAMPS = [
  { x: 150, y: 250 },
  { x: 150, y: 520 },
  { x: 1130, y: 250 },
  { x: 1130, y: 520 },
];

export function drawRink(ctx, t = 0) {
  // pine carpet
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, PALETTE.pineDark);
  g.addColorStop(0.5, PALETTE.pine);
  g.addColorStop(1, PALETTE.pineDark);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // carpet weave lines
  ctx.save();
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = "#4d7a5e";
  ctx.lineWidth = 1;
  for (let x = 0; x < W; x += 14) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  ctx.restore();

  // warm lamp glow pools along the sides
  for (const l of LAMPS) {
    const flicker = 0.92 + 0.08 * Math.sin(t * 2.1 + l.x * 0.01 + l.y * 0.02);
    const rg = ctx.createRadialGradient(l.x, l.y, 3, l.x, l.y, 90);
    rg.addColorStop(0, `rgba(255,206,120,${0.25 * flicker})`);
    rg.addColorStop(0.35, `rgba(255,170,80,${0.1 * flicker})`);
    rg.addColorStop(1, "rgba(255,170,80,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(l.x - 90, l.y - 90, 180, 180);
    // lamp fixture
    ctx.fillStyle = "#2b1a0e";
    ctx.beginPath();
    ctx.arc(l.x, l.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(255,224,160,${0.6 * flicker})`;
    ctx.beginPath();
    ctx.arc(l.x, l.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffe9b8";
    ctx.beginPath();
    ctx.arc(l.x, l.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // boards around the sheet
  ctx.fillStyle = "#3a2a1a";
  roundRect(ctx, SHEET.x0 - 20, SHEET.y0 - 20, SHEET.x1 - SHEET.x0 + 40, SHEET.y1 - SHEET.y0 + 40, 10);
  ctx.fill();
  ctx.strokeStyle = "#c99a55";
  ctx.lineWidth = 2;
  ctx.stroke();
  // side boards signage
  drawBoardSign(ctx, "LAMPLIGHT CC", SHEET.x0 - 11, 470, -Math.PI / 2, PALETTE.red);
  drawBoardSign(ctx, "NORTH BOARDS CC", SHEET.x1 + 11, 470, Math.PI / 2, PALETTE.blue);
  drawBoardSign(ctx, "LATE NIGHT LEAGUE", SHEET.cx, 33, 0, PALETTE.gold);

  // ice
  ctx.save();
  ctx.beginPath();
  ctx.rect(SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0);
  ctx.clip();
  const ig = ctx.createLinearGradient(SHEET.x0, SHEET.y0, SHEET.x1, SHEET.y1);
  ig.addColorStop(0, "#e9f4f8");
  ig.addColorStop(0.45, PALETTE.ice);
  ig.addColorStop(1, "#c2d8e0");
  ctx.fillStyle = ig;
  ctx.fillRect(SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0);

  // faint sheen bands
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.fillStyle = "#ffffff";
  for (let i = 0; i < 5; i++) {
    const y = SHEET.y0 + 70 + i * 130;
    ctx.beginPath();
    ctx.moveTo(SHEET.x0, y);
    ctx.lineTo(SHEET.x1, y - 70);
    ctx.lineTo(SHEET.x1, y - 40);
    ctx.lineTo(SHEET.x0, y + 30);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // pebble speckle
  for (const p of PEBBLE) {
    ctx.fillStyle = `rgba(255,255,255,${p.a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // warm lamp reflections on ice
  for (const lx of [430, 850]) {
    const rg = ctx.createRadialGradient(lx, 220, 10, lx, 220, 240);
    rg.addColorStop(0, "rgba(255,210,140,0.22)");
    rg.addColorStop(1, "rgba(255,210,140,0)");
    ctx.fillStyle = rg;
    ctx.fillRect(SHEET.x0, SHEET.y0, SHEET.x1 - SHEET.x0, SHEET.y1 - SHEET.y0);
  }
  ctx.restore();

  // ice markings
  drawLines(ctx);

  // rings
  drawRings(ctx);

  // delivery hack at bottom
  ctx.fillStyle = "#3a2a1a";
  ctx.fillRect(SHEET.cx - 46, SHEET.hackY + 24, 92, 14);
  ctx.fillStyle = "#6b5136";
  ctx.fillRect(SHEET.cx - 46, SHEET.hackY + 24, 92, 5);
  ctx.fillStyle = "#20150c";
  ctx.fillRect(SHEET.cx - 20, SHEET.hackY + 28, 14, 6);
  ctx.fillRect(SHEET.cx + 6, SHEET.hackY + 28, 14, 6);

  // vignette over the whole scene
  const vg = ctx.createRadialGradient(W / 2, H / 2, 280, W / 2, H / 2, 760);
  vg.addColorStop(0, "rgba(0,0,0,0)");
  vg.addColorStop(1, "rgba(0,0,0,0.42)");
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);
}

function drawBoardSign(ctx, text, x, y, rot, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.font = "bold 15px 'Trebuchet MS', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.9;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

function drawLines(ctx) {
  const { x0, x1, y0, y1, cx, hogY, backY, hackY, buttonY, teeY } = SHEET;
  // centre line
  ctx.strokeStyle = "rgba(40,84,104,0.7)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, y0);
  ctx.lineTo(cx, y1);
  ctx.stroke();
  // tee line
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, teeY);
  ctx.lineTo(x1, teeY);
  ctx.stroke();
  // back line
  ctx.strokeStyle = "rgba(60,90,105,0.75)";
  ctx.beginPath();
  ctx.moveTo(x0, backY);
  ctx.lineTo(x1, backY);
  ctx.stroke();
  // hog lines
  ctx.strokeStyle = "rgba(200,80,60,0.85)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x0, hogY);
  ctx.lineTo(x1, hogY);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x0, backY + 2);
  ctx.lineTo(x1, backY + 2);
  ctx.strokeStyle = "rgba(60,90,105,0.85)";
  ctx.lineWidth = 4;
  ctx.stroke();
  // hack line
  ctx.strokeStyle = "rgba(60,90,105,0.5)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0, hackY);
  ctx.lineTo(x1, hackY);
  ctx.stroke();
}

export function drawRings(ctx) {
  const { cx, buttonY } = SHEET;
  // subtle ice shading under rings
  const sg = ctx.createRadialGradient(cx, buttonY, 10, cx, buttonY, 120);
  sg.addColorStop(0, "rgba(0,0,0,0)");
  sg.addColorStop(1, "rgba(20,50,70,0.12)");
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(cx, buttonY, 122, 0, Math.PI * 2);
  ctx.fill();
  for (const ring of RINGS) {
    ctx.beginPath();
    ctx.arc(cx, buttonY, ring.r, 0, Math.PI * 2);
    ctx.fillStyle = ring.fill;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = ring.stroke;
    ctx.stroke();
  }
}

// --- Stones ---
export function drawStone(ctx, s, opts = {}) {
  const r = STONE_RADIUS;
  const team = TEAMS[s.team];
  const alpha = s.inPlay === false ? 0.3 : 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  // shadow (offset down-right, light from upper left)
  ctx.fillStyle = "rgba(8,20,18,0.45)";
  ctx.beginPath();
  ctx.ellipse(s.x + 6, s.y + 8, r + 2, r * 0.92, 0, 0, Math.PI * 2);
  ctx.fill();

  // granite body
  const g = ctx.createRadialGradient(s.x - 9, s.y - 10, 3, s.x, s.y, r);
  g.addColorStop(0, PALETTE.stoneLight);
  g.addColorStop(0.55, PALETTE.stone);
  g.addColorStop(0.82, PALETTE.stoneLight);
  g.addColorStop(1, PALETTE.stoneLight);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(24,32,38,0.9)";
  ctx.stroke();

  // coloured top ring
  const gg = ctx.createRadialGradient(s.x - 5, s.y - 6, 2, s.x, s.y, r * 0.8);
  gg.addColorStop(0, team.ring);
  gg.addColorStop(1, team.dark);
  ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.stroke();

  // handle / emblem in the middle
  ctx.fillStyle = "#e9eef1";
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(s.x, s.y, r * 0.3, 0, Math.PI * 2);
  ctx.stroke();
  // little club glyph: lamp flame for RED, board chevron for BLUE
  ctx.strokeStyle = team.dark;
  ctx.lineWidth = 2;
  ctx.beginPath();
  if (s.team === "RED") {
    ctx.arc(s.x, s.y - 1, 4, Math.PI * 0.15, Math.PI * 0.85, true);
    ctx.moveTo(s.x - 3, s.y + 3);
    ctx.lineTo(s.x + 3, s.y + 3);
  } else {
    ctx.moveTo(s.x - 4, s.y + 2);
    ctx.lineTo(s.x, s.y - 3);
    ctx.lineTo(s.x + 4, s.y + 2);
  }
  ctx.stroke();

  // specular highlight
  ctx.fillStyle = "rgba(255,255,255,0.45)";
  ctx.beginPath();
  ctx.ellipse(s.x - 9, s.y - 11, 5, 3, -0.6, 0, Math.PI * 2);
  ctx.fill();

  // sweep glow
  if (opts.sweeping) {
    ctx.globalAlpha = 0.55 + 0.25 * Math.sin(opts.t * 20);
    ctx.strokeStyle = PALETTE.brush;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(s.x, s.y, r + 6, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

// --- Brush trails ---
export function drawTrail(ctx, stone) {
  const tr = stone.trail;
  if (!tr || tr.length === 0) return;
  ctx.save();
  // continuous pale-cyan centre line connecting consecutive trail points
  ctx.strokeStyle = "rgba(184,246,255,0.35)";
  ctx.lineWidth = 3;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  for (let i = 0; i < tr.length; i++) {
    const p = tr[i];
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  // warm glow pass
  for (let i = 0; i < tr.length; i++) {
    const p = tr[i];
    const a = clamp(p.alpha, 0, 1);
    const len = 20;
    const dx = Math.cos(p.angle) * len;
    const dy = Math.sin(p.angle) * len;
    // glow
    ctx.strokeStyle = `rgba(255,190,90,${0.28 * a})`;
    ctx.lineWidth = 12;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.x - dx, p.y - dy);
    ctx.lineTo(p.x + dx, p.y + dy);
    ctx.stroke();
    // bright stroke
    ctx.strokeStyle = i % 2 === 0 ? `rgba(184,246,255,${1.0 * a})` : `rgba(255,246,214,${1.0 * a})`;
    ctx.lineWidth = i % 2 === 0 ? 5 : 4;
    ctx.beginPath();
    ctx.moveTo(p.x - dx, p.y - dy);
    ctx.lineTo(p.x + dx, p.y + dy);
    ctx.stroke();
    // chevron head every third stroke pointing along travel
    if (i % 3 === 0) {
      const dir = p.travel ?? p.angle;
      const hx = Math.cos(dir);
      const hy = Math.sin(dir);
      const w = 13;
      ctx.strokeStyle = `rgba(255,255,255,${0.85 * a})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(p.x - hx * 12 + hy * w, p.y - hy * 12 - hx * w);
      ctx.lineTo(p.x + hx * 6, p.y + hy * 6);
      ctx.lineTo(p.x - hx * 12 - hy * w, p.y - hy * 12 + hx * w);
      ctx.stroke();
    }
  }
  ctx.restore();
}

// --- Brooms ---
export function drawBrooms(ctx, stone, phase) {
  const poses = sweeperPose(stone, phase);
  for (const p of poses) {
    ctx.save();
    // handle
    ctx.strokeStyle = "#c98a45";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.hx, p.hy);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,220,170,0.35)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.hx, p.hy);
    ctx.stroke();

    // sideways head: push broom angled across the ice
    ctx.translate(p.x, p.y);
    ctx.rotate(p.sweepAngle + Math.PI / 2);
    const wob = p.stroke * 6;
    const glow = ctx.createRadialGradient(0, wob + 2, 2, 0, wob + 2, 42);
    glow.addColorStop(0, "rgba(255,255,255,0.5)");
    glow.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(0, wob + 2, 42, 18, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#d9c69a";
    roundRect(ctx, -34, -8 + wob, 68, 16, 5);
    ctx.fill();
    ctx.strokeStyle = "#6a4a22";
    ctx.lineWidth = 2;
    ctx.stroke();
    // bristle lines
    ctx.strokeStyle = "rgba(110,80,40,0.65)";
    ctx.lineWidth = 1.5;
    for (let i = -26; i <= 26; i += 8) {
      ctx.beginPath();
      ctx.moveTo(i, -8 + wob);
      ctx.lineTo(i, 8 + wob);
      ctx.stroke();
    }
    // scrub sparks/ice dust
    ctx.fillStyle = "rgba(220,250,255,0.75)";
    for (let k = 0; k < 4; k++) {
      const sx = (k - 1.5) * 11 + Math.sin(phase * 17 + k) * 5;
      const sy = -18 - ((phase * 60 + k * 9) % 22);
      ctx.beginPath();
      ctx.arc(sx, sy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

// --- Aim line + curl arrow ---
export function drawAimLine(ctx, stone, angle, curlDir, speed, t) {
  if (!stone) return;
  // forecast with the real physics, recording the path
  const path = [];
  const res = rollout(stone.x, stone.y, speed, angle, curlDir, { path });
  // rollout() only fills path if caller supplies a hook; simulate here instead
  const pts = predictPath(stone.x, stone.y, speed, angle, curlDir);
  ctx.save();
  ctx.setLineDash([10, 9]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.stroke();
  ctx.setLineDash([]);
  // ghost of final rest position
  const end = pts[pts.length - 1];
  if (end) {
    ctx.strokeStyle = "rgba(255,220,120,0.9)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(end.x, end.y, STONE_RADIUS, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "rgba(255,220,120,0.16)";
    ctx.fill();
  }
  // forward arrow near the start
  const ix = stone.x + Math.sin(angle) * 62;
  const iy = stone.y - Math.cos(angle) * 62;
  ctx.fillStyle = "#ffe08a";
  ctx.beginPath();
  ctx.moveTo(ix + Math.sin(angle) * 14, iy - Math.cos(angle) * 14);
  ctx.lineTo(ix + Math.cos(angle) * 7, iy + Math.sin(angle) * 7);
  ctx.lineTo(ix - Math.cos(angle) * 7, iy - Math.sin(angle) * 7);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // curl arrow near the delivering stone
  drawCurlArrow(ctx, stone, curlDir, t);
  return res;
}

function predictPath(x, y, speed, angle, curlDir) {
  // step a lightweight copy through the same physics, sampling points
  const st = { x, y, vx: 0, vy: 0, curlDir, team: "RED", moving: false, trail: [] };
  // local import-free step to avoid circular deps
  const sin = Math.sin(angle);
  const cos = Math.cos(angle);
  st.vx = sin * speed;
  st.vy = -cos * speed;
  const dt = 1 / 30;
  const pts = [{ x, y }];
  if (speed <= 0) return pts;
  let curlScale = PHYS.curlAccel;
  for (let i = 0; i < 900; i++) {
    let sp = Math.hypot(st.vx, st.vy);
    if (sp < PHYS.stopSpeed) break;
    sp = Math.max(0, sp - PHYS.friction * dt);
    let ux = st.vx / Math.hypot(st.vx, st.vy);
    let uy = st.vy / Math.hypot(st.vx, st.vy);
    const cf = clamp(PHYS.curlMax - (PHYS.curlMax - PHYS.curlMin) * clamp(sp / PHYS.curlRefSpeed, 0, 1.6) / 1.6, PHYS.curlMin, PHYS.curlMax);
    const aLat = curlScale * cf * clamp(sp / PHYS.curlRefSpeed, 0, 1.25);
    const mx = -uy * curlDir;
    const my = ux * curlDir;
    ux += (mx * aLat / Math.max(sp, 20)) * dt;
    uy += (my * aLat / Math.max(sp, 20)) * dt;
    const n = Math.hypot(ux, uy) || 1;
    st.vx = (ux / n) * sp;
    st.vy = (uy / n) * sp;
    st.x += st.vx * dt;
    st.y += st.vy * dt;
    if (i % 3 === 0) pts.push({ x: st.x, y: st.y });
    if (st.y < SHEET.backY || st.x < SHEET.x0 || st.x > SHEET.x1 || st.y > SHEET.y1 + 30) {
      pts.push({ x: st.x, y: st.y });
      break;
    }
  }
  return pts;
}

function drawCurlArrow(ctx, stone, curlDir, t) {
  ctx.save();
  const cx = stone.x;
  const cy = stone.y;
  ctx.translate(cx, cy);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = curlDir > 0 ? "#ffe08a" : "#9fe8ff";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  const dir = curlDir >= 0 ? 1 : -1;
  const r = 44;
  ctx.beginPath();
  ctx.arc(0, 0, r, dir > 0 ? 0.15 : Math.PI - 0.15, dir > 0 ? -1.25 : Math.PI + 1.25, dir > 0);
  ctx.stroke();
  // arrow head at the end of the arc
  const a = dir > 0 ? -1.25 : Math.PI + 1.25;
  const hx = Math.cos(a) * r;
  const hy = Math.sin(a) * r;
  const tx = -Math.sin(a) * dir;
  const ty = Math.cos(a) * dir;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.beginPath();
  ctx.moveTo(hx + tx * 13, hy + ty * 13);
  ctx.lineTo(hx + ty * 8, hy - tx * 8);
  ctx.lineTo(hx - ty * 8, hy + tx * 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// --- Weight meter (left side during RED delivery) ---
export function drawWeightMeter(ctx, drag, speed) {
  const x = 150;
  const top = 200;
  const h = 380;
  const w = 34;
  const x0 = x;
  const y0 = top;
  const v = clamp(drag / 220, 0, 1);
  ctx.save();
  // panel
  ctx.fillStyle = "rgba(8,20,15,0.96)";
  roundRect(ctx, x0 - 26, y0 - 44, 112, h + 92, 12);
  ctx.fill();
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = PALETTE.gold;
  ctx.font = "bold 15px 'Trebuchet MS', system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("WEIGHT", x0 + 30, y0 - 20);

  // bar background
  ctx.fillStyle = "rgba(255,255,255,0.12)";
  roundRect(ctx, x0 + 4, y0, w, h, 8);
  ctx.fill();
  // filled part from bottom
  const fh = h * v;
  const grd = ctx.createLinearGradient(0, y0 + h, 0, y0);
  grd.addColorStop(0, "#63c7ff");
  grd.addColorStop(0.45, "#ffe27a");
  grd.addColorStop(1, "#ff6a4d");
  ctx.fillStyle = grd;
  roundRect(ctx, x0 + 4, y0 + h - fh, w, fh, 8);
  ctx.fill();

  // ticks and labels (speed-based mapping)
  ctx.font = "bold 13px 'Trebuchet MS', system-ui, sans-serif";
  ctx.textAlign = "left";
  for (const wt of WEIGHTS) {
    const frac = clamp((wt.speed - 110) / 190, 0, 1);
    const ty = y0 + h - h * frac;
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x0 + 4, ty);
    ctx.lineTo(x0 + w + 10, ty);
    ctx.stroke();
    ctx.fillStyle = "#f2f6f3";
    ctx.fillText(wt.name, x0 + w + 16, ty + 4);
  }

  // marker for current weight
  const my = y0 + h - h * clamp((speed - 110) / 190, 0, 1);
  ctx.fillStyle = "#ffd66b";
  ctx.beginPath();
  ctx.moveTo(x0 + 4, my);
  ctx.lineTo(x0 - 10, my - 8);
  ctx.lineTo(x0 - 10, my + 8);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x0 + 2, my);
  ctx.lineTo(x0 + w + 6, my);
  ctx.stroke();
  ctx.restore();
}

export function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}
