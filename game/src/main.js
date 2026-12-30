// main.js — boot, fixed-step loop, input -> match state, screen wiring, render
import { SHEET, CHARGE, dragToSpeed, speedToDrag, clamp } from "./config.js";
import { launchStone } from "./ice-physics.js";
import { stepAll, anyMoving } from "./stones.js";
import {
  createMatch,
  beginMatch,
  currentThrower,
  prepareDelivery,
  commitDelivery,
  afterThrowStops,
  tickMatch,
  snapshot,
  setToast,
} from "./match.js";
import { chooseShot, aiSweepDecision } from "./ai-skip.js";
import { recordTrail, fadeTrail, markTrailSettled } from "./sweep.js";
import {
  drawRink,
  drawStone,
  drawTrail,
  drawBrooms,
  drawAimLine,
  drawWeightMeter,
} from "./render-sheet.js";
import {
  drawScoreboard,
  drawStatus,
  drawToast,
  drawControlsStrip,
  drawTitle,
  drawPause,
  drawMatchOver,
  drawButtons,
} from "./render-hud.js";
import * as sound from "./sound.js";
import { createInput, endFrame } from "./input.js";
import { runStagedShot } from "./shots.js";

const STEP = 1 / 60;
const params = new URLSearchParams(location.search);
const shotParam = params.get("shot");
const seedParam = parseInt(params.get("seed") || "7", 10) || 7;

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const input = createInput(canvas);

let m = createMatch(seedParam);
let staged = null;
let clock = 0;
let visualTime = 0;
let acc = 0;
let lastTs = 0;
let running = true;

// buttons for title / match-over clicks
const START_BTN = { id: "start", label: "START MATCH", x: 180, y: 420, w: 240, h: 54 };
const AGAIN_BTN = { id: "again", label: "PLAY AGAIN", x: 490, y: 482, w: 300, h: 64 };

function resetToTitle() {
  const seed = shotParam ? seedParam : Math.floor(Math.random() * 1e9) + 1;
  m = createMatch(seed);
  m.screen = "title";
  m.phase = "aim";
  m.paused = false;
  clock = 0;
}

if (shotParam) {
  const res = runStagedShot(shotParam, seedParam);
  m = res.match;
  staged = res.scene;
  clock = res.clock || 1;
} else {
  resetToTitle();
}

function startPlay() {
  sound.unlock();
  sound.click();
  beginMatch(m);
  acc = 0;
}

// ---------- delivery ----------
function computeAim() {
  const stone = m.delivering && m.delivering.stone;
  if (!stone) return 0;
  const tx = input.mouse.x;
  // aim at mouse X on the button line
  const ang = Math.atan2(tx - stone.x, Math.max(60, stone.y - SHEET.buttonY));
  return clamp(ang, -0.42, 0.42);
}

function launchPlayer() {
  const del = m.delivering;
  if (!del) return;
  const speed = dragToSpeed(m.chargeDrag || 0);
  const ang = computeAim();
  del.stone.x = SHEET.cx;
  del.stone.y = SHEET.hackY + 4;
  launchStone(del.stone, speed, ang, del.curlDir);
  del.stone.delivered = true;
  commitDelivery(m, del.stone);
  m.runningId = del.stone.id;
  m.lastShotSpeed = speed;
  m.chargeDrag = 0;
  sound.slide();
}

function launchAI() {
  const shot = m.aiShot;
  if (!shot || !m.delivering) return;
  const del = m.delivering;
  del.stone.x = SHEET.cx;
  del.stone.y = SHEET.hackY + 4;
  launchStone(del.stone, shot.speed, shot.angle, shot.curlDir);
  del.stone.delivered = true;
  commitDelivery(m, del.stone);
  m.runningId = del.stone.id;
  m.aiShot = shot;
  sound.slide();
}

function startAIShot() {
  const team = currentThrower(m);
  const shot = chooseShot(m, team);
  m.aiShot = shot;
  m.thinking = true;
  m.thinkTimer = 0.6;
  m.delivering = prepareDelivery(m, team, shot.curlDir);
}

function runningStone() {
  if (m.runningId === undefined || m.runningId === null) return null;
  for (const s of m.stones) if (s.id === m.runningId) return s;
  return null;
}

// ---------- fixed step ----------
function step(dt) {
  visualTime += dt;
  if (m.screen === "title") {
    handleTitleInput();
    endFrame(input);
    return;
  }
  if (m.screen === "over") {
    handleOverInput();
    endFrame(input);
    return;
  }
  // playing
  if (input.press.pause) {
    m.paused = !m.paused;
    sound.click();
  }
  if (m.paused) {
    endFrame(input);
    return;
  }
  if (m.phase !== "summary") updateToastLocal(dt);
  if (m.phase === "aim") {
    for (const s of m.stones) fadeTrail(s, dt, false);
  }
  // AI think beat
  if (m.phase === "aim" && currentThrower(m) === "BLUE" && !m.thinking) {
    startAIShot();
  }
  if (m.thinking) {
    m.thinkTimer -= dt;
    if (m.thinkTimer <= 0) {
      m.thinking = false;
      launchAI();
    }
  }

  if (m.phase === "aim" && currentThrower(m) === "RED") {
    stepAim(dt);
  } else if (m.phase === "sliding") {
    stepSliding(dt);
  } else if (m.phase === "summary") {
    // let trails fade slowly during the end summary
    for (const s of m.stones) fadeTrail(s, dt, false);
    const r = tickMatch(m, dt);
    if (r === "over") {
      m.screen = "over";
      m.thinking = false;
      sound.horn();
    } else if (r === "next") {
      m.thinking = false;
      m.aiShot = null;
      m.dragging = false;
      m.chargeDrag = 0;
      m.runningId = null;
    }
  }
  endFrame(input);
}

function updateToastLocal(dt) {
  if (m.toast) {
    m.toast.t += dt;
    if (m.toast.t > m.toast.dur && m.phase !== "summary") m.toast = null;
  }
}

function handleTitleInput() {
  const click = input.mouse.pressed;
  if (click || input.press.enter) startPlay();
}

function handleOverInput() {
  m.toast = null;
  if ((input.mouse.pressed && hit(input.mouse, AGAIN_BTN)) || input.press.enter) {
    sound.click();
    const seed = shotParam ? seedParam : Math.floor(Math.random() * 1e9) + 1;
    m = createMatch(seed);
    m.screen = "play";
    beginMatch(m);
    m.runningId = null;
    m.thinking = false;
    m.dragging = false;
    m.chargeDrag = 0;
    acc = 0;
  }
}

function hit(mouse, b) {
  return mouse.x > b.x && mouse.x < b.x + b.w && mouse.y > b.y && mouse.y < b.y + b.h;
}

function stepAim(dt) {
  if (currentThrower(m) !== "RED") return;
  if (input.press.left) {
    if (m.delivering) m.delivering.curlDir *= -1;
    sound.click();
  }
  if (input.press.right) {
    if (m.delivering) m.delivering.curlDir *= -1;
    sound.click();
  }
  if (!m.delivering) {
    prepareDelivery(m, "RED", 1);
  }
  const stone = m.delivering.stone;
  if (!stone) {
    prepareDelivery(m, "RED", m.curlDir || 1);
  }
  if (m.delivering.team !== "RED") {
    m.delivering = null;
    prepareDelivery(m, "RED", 1);
  }
  if (m.toast && m.toast.t > m.toast.dur) m.toast = null;
  // drag-back charge
  if (input.mouse.pressed) {
    m.dragging = true;
    m.chargeDrag = 0;
    m.dragStartY = input.mouse.y;
  }
  if (m.dragging && input.mouse.down) {
    m.chargeDrag = clamp(input.mouse.y - m.dragStartY, CHARGE.minDrag, CHARGE.maxDrag);
    // dragging also steers the aim horizontally
    m.aimAngle = computeAim();
  }
  if (m.dragging && input.mouse.released) {
    m.dragging = false;
    const drag = clamp(input.mouse.y - m.dragStartY, 0, CHARGE.maxDrag);
    m.chargeDrag = drag;
    if (drag >= 8) {
      launchPlayer();
    } else {
      m.chargeDrag = 0;
    }
  }
}

function stepSliding(dt) {
  const stone = runningStone();
  let sweepId = -1;
  let sweptStone = null;
  if (stone && stone.moving && stone.team === "RED") {
    const want = input.mouse.down || input.keys.space;
    if (want) {
      sweepId = stone.id;
      sweptStone = stone;
    }
  } else if (stone && stone.moving && stone.team === "BLUE") {
    if (aiSweepDecision(stone, m.aiShot)) {
      sweepId = stone.id;
      sweptStone = stone;
    }
  }
  m.sweepId = sweepId;
  m.sweepActive = sweepId >= 0;

  if (sweptStone) {
    recordTrail(sweptStone, dt);
    markTrailSettled(sweptStone);
    m.sweptTotal = (m.sweptTotal || 0) + dt;
  }
  // fade trails that are no longer being swept
  for (const s of m.stones) {
    const isSwept = s.id === sweepId && s.moving;
    s.swept = isSwept;
    if (s.trail && s.trail.length && !isSwept) fadeTrail(s, dt, false);
  }

  const events = stepAll(m.stones, dt, { sweepId });
  for (const ev of events) sound.clack(ev.strength);
  sound.sweepPulse(dt, !!sweptStone);

  // remove stones that went out of play (stepAll flags them, we drop them
  // after a short moment so tests see only live stones)
  m.stones = m.stones.filter((s) => s.inPlay !== false || s.moving);

  if (!anyMoving(m.stones)) {
    m.sweepId = -1;
    m.sweepActive = false;
    sound.stopSweep();
    const res = afterThrowStops(m);
    m.runningId = null;
    if (res === "summary") {
      sound.chime();
      sound.horn();
      m.timer = 2.2;
    } else {
      // keep trails fading during the next aim
      m.thinking = false;
      m.aiShot = null;
    }
  }
}

// ---------- render ----------
function render() {
  const t = visualTime;
  drawRink(ctx, t);

  if (m.screen === "title") {
    drawTitleScene(t);
    return;
  }
  if (m.screen === "over") {
    drawPlayScene(t);
    drawScoreboard(ctx, m);
    drawMatchOver(ctx, m, t, input.mouse);
    drawControlsStrip(ctx);
    return;
  }

  drawPlayScene(t);
  drawScoreboard(ctx, m);
  drawStatus(ctx, m, t);
  if (m.thinking && m.phase === "aim") {
    const pul = 0.78 + 0.22 * Math.sin(t * 6);
    const stone = m.delivering && m.delivering.stone;
    const bx = 640;
    const by = 588;
    ctx.save();
    ctx.globalAlpha = pul;
    ctx.fillStyle = "rgba(8,20,15,0.85)";
    ctx.strokeStyle = "rgba(140,190,255,0.7)";
    ctx.lineWidth = 2;
    roundRectLocal(ctx, bx - 168, by - 22, 336, 44, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#a9ccff";
    ctx.font = "bold 18px 'Trebuchet MS', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("BLUE SKIP IS THINKING…", bx, by);
    ctx.restore();
  }
  drawToast(ctx, m);
  drawControlsStrip(ctx);
  if (m.paused) drawPause(ctx);
}

function roundRectLocal(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

function drawPlayScene(t) {
  // trails under the stones
  for (const s of m.stones) drawTrail(ctx, s);
  if (m.delivering && m.delivering.stone && m.phase === "aim") {
    drawTrail(ctx, m.delivering.stone);
  }

  const sweepStone = m.sweepActive && m.sweepId >= 0 ? m.stones.find((s) => s.id === m.sweepId) : null;

  // stones
  for (const s of m.stones) {
    drawStone(ctx, s, { sweeping: sweepStone && s.id === sweepStone.id, t: visualTime });
  }

  // delivering stone at the hack + aim line
  if (m.phase === "aim" && m.delivering && m.delivering.stone) {
    const stone = m.delivering.stone;
    drawStone(ctx, stone, { t: visualTime });
    const isRed = m.delivering.team === "RED";
    let ang;
    let speed;
    let curlDir;
    if (isRed) {
      ang = m.dragging ? computeAim() : computeAim();
      m.aimAngle = ang;
      speed = dragToSpeed(m.dragging ? m.chargeDrag : m.chargeDrag || 0);
      curlDir = m.delivering.curlDir;
    } else if (m.aiShot) {
      ang = m.aiShot.angle;
      speed = m.aiShot.speed;
      curlDir = m.aiShot.curlDir;
    } else {
      ang = 0;
      speed = 175;
      curlDir = m.delivering.curlDir;
    }
    ctx.save();
    if (isRed) drawAimLine(ctx, stone, ang, curlDir, speed, visualTime);
    else if (m.thinking) {
      ctx.globalAlpha = 0.55 + 0.3 * Math.sin(visualTime * 7);
      drawAimLine(ctx, stone, ang, curlDir, speed, visualTime);
    }
    ctx.restore();
  }

  // sweepers' brooms at the nose of the swept stone
  if (sweepStone && sweepStone.moving) {
    drawBrooms(ctx, sweepStone, visualTime);
  }
  // staged scenes may carry their own mid-flight sweeper
  if (staged && staged.sweepActive && staged.featuredId >= 0) {
    const fs = m.stones.find((s) => s.id === staged.featuredId);
    if (fs) drawBrooms(ctx, fs, staged.sweepPhase + visualTime);
  }
  // sweep hint during RED deliveries
  if (m.phase === "sliding" && sweepStone && sweepStone.team === "RED" && !sweepStone.swept) {
    ctx.save();
    ctx.globalAlpha = 0.6 + 0.4 * Math.sin(visualTime * 8);
    ctx.fillStyle = "#bff6ff";
    ctx.font = "bold 18px 'Trebuchet MS', system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("HOLD MOUSE OR SPACE TO SWEEP", 640, 672);
    ctx.restore();
  }

  // weight meter stays visible in aim and during RED/staged sliding frames
  if (m.phase === "aim" && currentThrower(m) === "RED") {
    const drag = m.dragging ? m.chargeDrag : m.chargeDrag || 0;
    drawWeightMeter(ctx, drag, dragToSpeed(drag));
  } else if (m.phase === "sliding" && m.chargeDrag != null && m.chargeDrag > 0) {
    drawWeightMeter(ctx, m.chargeDrag, dragToSpeed(m.chargeDrag));
  } else if (m.phase === "sliding" && m.lastShotSpeed != null && runningStone() && runningStone().team === "RED") {
    const drag = speedToDrag(m.lastShotSpeed);
    drawWeightMeter(ctx, drag, m.lastShotSpeed);
  }
}

function drawTitleScene(t) {
  const deco = [
    { team: "RED", x: 606, y: 236 },
    { team: "BLUE", x: 660, y: 214 },
    { team: "BLUE", x: 612, y: 286 },
    { team: "RED", x: 676, y: 268 },
  ];
  for (const s of deco) drawStone(ctx, { ...s, inPlay: true }, { t });
  drawTitle(ctx, t, input.mouse);
}

// ---------- loop ----------
function frame(ts) {
  requestAnimationFrame(frame);
  if (!lastTs) lastTs = ts;
  let dt = (ts - lastTs) / 1000;
  lastTs = ts;
  if (dt > 0.25) dt = 0.25;
  if (!running) return;
  if (staged) {
    // frozen staged frame: just animate lamp flicker
    visualTime += dt;
    render();
    return;
  }
  acc += dt;
  let guard = 0;
  while (acc >= STEP && guard < 15) {
    step(STEP);
    acc -= STEP;
    guard++;
  }
  if (guard >= 15) acc = 0;
  render();
  updateExposed();
}

// ---------- test surface ----------
const exposed = { match: m, shot: shotParam || null };
Object.defineProperties(exposed, {
  screen: { get: () => m.screen, enumerable: true },
  phase: { get: () => m.phase, enumerable: true },
  paused: { get: () => m.paused, enumerable: true },
  end: { get: () => m.end, enumerable: true },
  hammer: { get: () => m.hammer, enumerable: true },
  scores: {
    get: () => ({
      RED: m.scores.RED.slice(),
      BLUE: m.scores.BLUE.slice(),
      totals: { RED: m.totals.RED, BLUE: m.totals.BLUE },
    }),
    enumerable: true,
  },
  totals: { get: () => ({ RED: m.totals.RED, BLUE: m.totals.BLUE }), enumerable: true },
  stones: { get: () => snapshot(m).stones, enumerable: true },
  delivering: { get: () => snapshot(m).delivering, enumerable: true },
  toast: { get: () => (m.toast ? m.toast.text : null), enumerable: true },
  winner: { get: () => m.winner, enumerable: true },
  thinking: { get: () => !!m.thinking, enumerable: true },
});
function updateExposed() {
  exposed.match = m;
}
window.__game = exposed;

window.addEventListener("pointerdown", () => sound.unlock());

window.addEventListener("keydown", (ev) => {
  if (ev.key === "m" || ev.key === "M") {
    sound.unlock();
    sound.toggleMute();
    setToast(m, sound.isMuted() ? "SOUND OFF" : "SOUND ON", "NEUTRAL", 1.0);
  }
  if (ev.key === "Enter") sound.unlock();
  sound.unlock();
});

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    running = false;
  } else {
    running = true;
    lastTs = 0;
    acc = 0;
  }
});

// boot
if (staged) {
  // two painted frames then mark ready
  render();
  requestAnimationFrame(() => {
    visualTime += 0.016;
    render();
    requestAnimationFrame(() => {
      render();
      window.__shotReady = true;
    });
  });
} else {
  requestAnimationFrame(frame);
}
