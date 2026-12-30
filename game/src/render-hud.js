// render-hud.js — scoreboard, status, toast, title/pause/match-over panels, controls strip
import { W, H, PALETTE, TEAMS, RULES, TITLE, SUBTITLE, RINGS, SHEET, clamp } from "./config.js";
import { roundRect } from "./render-sheet.js";
import { displayEnd, currentThrower } from "./match.js";

const FONT = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";

export function drawScoreboard(ctx, m) {
  const x = 664;
  const y = 6;
  const w = 606;
  const headH = 26;
  const rowH = 40;
  const h = headH + rowH * 2 + 12;
  // panel
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  const nameW = 148;
  const totalW = 84;
  const colW = (w - nameW - totalW - 8) / 9;
  const cx0 = x + nameW;

  // end header cells
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let i = 0; i < 9; i++) {
    const cxm = cx0 + colW * i + colW / 2;
    const label = i < 8 ? String(i + 1) : "E";
    const col = i;
    const curCol = m.end > RULES.ends ? 8 : Math.min(m.end - 1, 7);
    ctx.fillStyle = i === curCol ? PALETTE.gold : PALETTE.dim;
    ctx.fillText(label, cxm, y + 15);
  }
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText("TOTAL", x + w - totalW / 2 - 4, y + 15);

  const rows = [
    { team: "RED", yy: y + headH + 4 },
    { team: "BLUE", yy: y + headH + 4 + rowH + 4 },
  ];
  for (const r of rows) {
    const T = TEAMS[r.team];
    const ry = r.yy;
    // row strip
    ctx.fillStyle = r.team === "RED" ? "rgba(210,59,59,0.16)" : "rgba(47,111,208,0.16)";
    roundRect(ctx, x + 6, ry, w - 12, rowH, 6);
    ctx.fill();
    // team colour swatch
    ctx.fillStyle = T.color;
    roundRect(ctx, x + 10, ry + 6, 8, rowH - 12, 3);
    ctx.fill();

    // club name
    ctx.textAlign = "left";
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(T.name, x + 24, ry + rowH / 2 - (m.hammer === r.team ? 5 : 0));
    if (m.hammer === r.team) {
      // hammer marker: arrow + label
      ctx.fillStyle = PALETTE.gold;
      ctx.font = `bold 12px ${FONT}`;
      ctx.fillText("➤ HAMMER", x + 24, ry + rowH / 2 + 11);
    }

    // per-end cells
    ctx.textAlign = "center";
    ctx.font = `bold 20px ${FONT}`;
    const played = m.end > RULES.ends ? 8 : m.end - 1;
    for (let i = 0; i < 9; i++) {
      const cxm = cx0 + colW * i + colW / 2;
      const val = m.scores[r.team][i];
      let show = false;
      if (i < 8) show = i <= played || (i === m.end - 1);
      else show = m.end > RULES.ends || m.scores[r.team][8] > 0;
      if (show && (val > 0 || i < played)) {
        if (val === 0 && i < played) {
          ctx.fillStyle = PALETTE.dim;
          ctx.font = `18px ${FONT}`;
          ctx.fillText("–", cxm, ry + rowH / 2);
          ctx.font = `bold 20px ${FONT}`;
        } else if (val > 0) {
          ctx.fillStyle = r.team === "RED" ? "#ff8b84" : "#7fb2ff";
          ctx.fillText(String(val), cxm, ry + rowH / 2);
        }
      }
    }
    // total
    ctx.font = `bold 32px ${FONT}`;
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(m.totals[r.team]), x + w - totalW / 2 - 4, ry + rowH / 2 + 1);
  }
  ctx.restore();
}

export function drawStatus(ctx, m, time) {
  const x = 10;
  const y = 8;
  const w = 380;
  const h = 84;
  ctx.save();
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 26px ${FONT}`;
  ctx.fillText(displayEnd(m), x + 16, y + 27);

  let line;
  ctx.font = `bold 16px ${FONT}`;
  const n = m.throwsInEnd + 1;
  const team = currentThrower(m);
  if (m.phase === "summary") {
    line = m.endResult && m.endResult.points > 0 ? `${m.endResult.team} SCORES ${m.endResult.points}` : "BLANK END";
  } else if (m.phase === "over") {
    line = "MATCH OVER";
  } else if (team === "RED") {
    line = `RED TO THROW — STONE ${Math.min(n, 8)} OF 8`;
  } else {
    line = "BLUE TO THROW (AI)";
  }
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(line, x + 16, y + 60);
  ctx.restore();
}

export function drawToast(ctx, m) {
  if (!m.toast) return;
  const t = m.toast;
  const fadeIn = clamp(t.t / 0.18, 0, 1);
  const fadeOut = clamp((t.dur - t.t) / 0.3, 0, 1);
  const a = Math.min(fadeIn, fadeOut);
  if (a <= 0) return;
  const col = t.kind === "RED" ? "#ff8b84" : t.kind === "BLUE" ? "#8db8ff" : PALETTE.gold;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = `bold 40px ${FONT}`;
  const tw = ctx.measureText(t.text).width;
  const cw = Math.max(tw + 90, 360);
  const cx = W / 2;
  const cy = 596;
  const pop = 1 + 0.05 * Math.sin(clamp(t.t / 0.3, 0, 1) * Math.PI);
  ctx.translate(cx, cy);
  ctx.scale(pop, pop);
  ctx.fillStyle = "rgba(8,20,15,0.9)";
  roundRect(ctx, -cw / 2, -36, cw, 72, 16);
  ctx.fill();
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.stroke();
  // little lamp dots at the ends
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(-cw / 2 + 22, 0, 5, 0, Math.PI * 2);
  ctx.arc(cw / 2 - 22, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = col;
  ctx.shadowColor = col;
  ctx.shadowBlur = 18;
  ctx.fillText(t.text, 0, 2);
  ctx.restore();
}

export function drawControlsStrip(ctx) {
  ctx.save();
  const y = H - 26;
  ctx.fillStyle = "rgba(6,16,12,0.88)";
  ctx.fillRect(0, y, W, 26);
  ctx.strokeStyle = "rgba(255,210,140,0.25)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, y);
  ctx.lineTo(W, y);
  ctx.stroke();
  ctx.font = `bold 13px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.dim;
  ctx.fillText(
    "MOUSE move to aim · drag back to weight · hold to sweep · ←/→ curl · Enter next · P pause · M mute",
    W / 2,
    y + 14
  );
  ctx.restore();
}

export function drawTitle(ctx, t, mouse) {
  // darken the rink slightly
  ctx.save();
  ctx.fillStyle = "rgba(4,12,9,0.42)";
  ctx.fillRect(0, 0, W, H);

  // title plaque sits on the left so the lamplit sheet stays visible
  const cx = 356;
  const pw = 628;
  const ph = 520;
  const px = cx - pw / 2;
  const py = 96;
  const grd = ctx.createLinearGradient(0, py, 0, py + ph);
  grd.addColorStop(0, "rgba(10,26,19,0.93)");
  grd.addColorStop(1, "rgba(7,18,13,0.93)");
  ctx.fillStyle = grd;
  roundRect(ctx, px, py, pw, ph, 22);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,205,120,0.5)";
  ctx.lineWidth = 3;
  ctx.stroke();
  // inner border
  ctx.strokeStyle = "rgba(255,205,120,0.18)";
  ctx.lineWidth = 1;
  roundRect(ctx, px + 12, py + 12, pw - 24, ph - 24, 16);
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // warm glow title
  ctx.save();
  ctx.font = `bold 70px ${FONT}`;
  ctx.shadowColor = "rgba(255,170,80,0.75)";
  ctx.shadowBlur = 26;
  ctx.fillStyle = "#ffe7bd";
  ctx.fillText(TITLE, cx, py + 90);
  ctx.restore();
  ctx.font = `italic 23px ${FONT}`;
  ctx.fillStyle = PALETTE.gold;
  ctx.fillText(SUBTITLE, cx, py + 152);

  // start button
  const bx = cx - 150;
  const by = py + 196;
  const bw = 300;
  const bh = 62;
  const hover = mouse && mouse.x > bx && mouse.x < bx + bw && mouse.y > by && mouse.y < by + bh;
  const pul = 0.5 + 0.5 * Math.sin(t * 3);
  ctx.fillStyle = hover ? "#ffd985" : "#e8b95d";
  roundRect(ctx, bx, by, bw, bh, 14);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,240,200,${0.5 + 0.5 * pul})`;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#22160a";
  ctx.font = `bold 30px ${FONT}`;
  ctx.fillText("START MATCH", cx, by + bh / 2 + 2);
  ctx.font = `13px ${FONT}`;
  ctx.fillStyle = "rgba(34,22,10,0.7)";
  ctx.fillText("click or press Enter", cx, by + bh - 10);

  // controls list
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  const lines = [
    "RED (LAMPLIGHT CC) vs BLUE (NORTH BOARDS CC) · 8 ends · 4 stones each",
    "Move mouse to aim · press & drag DOWN to set weight · release to deliver",
    "Hold mouse or SPACE to sweep (carries further, runs straighter)",
    "← / → or A / D flip curl (in-turn / out-turn) · P pause · M mute",
  ];
  lines.forEach((ln, i) => {
    ctx.fillStyle = i === 0 ? PALETTE.gold : PALETTE.text;
    ctx.font = `${i === 0 ? "bold 13px" : "14px"} ${FONT}`;
    ctx.fillText(ln, cx, py + 300 + i * 30);
  });

  // little stone emblem bottom
  const sx = cx;
  const sy = py + ph - 42;
  ctx.fillStyle = "rgba(255,205,120,0.5)";
  ctx.font = `bold 13px ${FONT}`;
  ctx.fillText("LATE-NIGHT DRAW · ICE 12 FT · HACK TO BUTTON 28 M", sx, sy);
  ctx.restore();
}

export function drawPause(ctx) {
  ctx.save();
  ctx.fillStyle = "rgba(3,10,8,0.68)";
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H / 2;
  ctx.fillStyle = "rgba(9,24,17,0.95)";
  roundRect(ctx, cx - 250, cy - 140, 500, 280, 18);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,205,120,0.6)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `bold 54px ${FONT}`;
  ctx.fillText("PAUSED", cx, cy - 62);
  ctx.font = `17px ${FONT}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText("Press P or ESC to keep curling", cx, cy + 2);
  ctx.fillText("M toggles sound", cx, cy + 34);
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `14px ${FONT}`;
  ctx.fillText("RED LAMPLIGHT CC  ·  BLUE NORTH BOARDS CC", cx, cy + 86);
  ctx.restore();
}

export function drawMatchOver(ctx, m, t, mouse) {
  ctx.save();
  ctx.fillStyle = "rgba(3,10,8,0.72)";
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2;
  const pw = 700;
  const ph = 470;
  const px = cx - pw / 2;
  const py = 120;
  ctx.fillStyle = "rgba(9,24,17,0.95)";
  roundRect(ctx, px, py, pw, ph, 20);
  ctx.fill();
  const winnerName = m.winner || (m.totals.RED >= m.totals.BLUE ? "RED" : "BLUE");
  const col = winnerName === "RED" ? "#ff8b84" : "#8db8ff";
  ctx.strokeStyle = col;
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.save();
  ctx.shadowColor = col;
  ctx.shadowBlur = 24;
  ctx.fillStyle = col;
  ctx.font = `bold 58px ${FONT}`;
  const extra = m.end > RULES.ends ? " (EXTRA END)" : "";
  ctx.fillText(`${winnerName} WINS ${m.totals[winnerName]}–${m.totals[winnerName === "RED" ? "BLUE" : "RED"]}`, cx, py + 78);
  ctx.restore();
  ctx.fillStyle = PALETTE.dim;
  ctx.font = `italic 19px ${FONT}`;
  ctx.fillText(`${TEAMS[winnerName].name} takes the late-night league${extra}`, cx, py + 124);

  // final scoreboard rows
  const rows = ["RED", "BLUE"];
  rows.forEach((team, i) => {
    const ry = py + 168 + i * 58;
    const T = TEAMS[team];
    ctx.fillStyle = team === "RED" ? "rgba(210,59,59,0.16)" : "rgba(47,111,208,0.16)";
    roundRect(ctx, px + 96, ry, pw - 192, 46, 10);
    ctx.fill();
    ctx.fillStyle = T.color;
    ctx.beginPath();
    ctx.arc(px + 128, ry + 23, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = "left";
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(T.name, px + 148, ry + 24);
    // small end-by-end cells
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = "center";
    for (let e = 0; e < 9; e++) {
      if (m.scores[team][e] > 0) {
        ctx.fillStyle = team === "RED" ? "#ff8b84" : "#7fb2ff";
        ctx.fillText(String(m.scores[team][e]), px + 384 + e * 17, ry + 24);
      }
    }
    ctx.textAlign = "right";
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 32px ${FONT}`;
    ctx.fillText(String(m.totals[team]), px + pw - 118, ry + 24);
  });

  // PLAY AGAIN button
  const bx = cx - 150;
  const by = py + ph - 108;
  const bw = 300;
  const bh = 64;
  const hover = mouse && mouse.x > bx && mouse.x < bx + bw && mouse.y > by && mouse.y < by + bh;
  ctx.fillStyle = hover ? "#ffd985" : "#e8b95d";
  roundRect(ctx, bx, by, bw, bh, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,240,200,0.7)";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = "#22160a";
  ctx.font = `bold 28px ${FONT}`;
  ctx.textAlign = "center";
  ctx.fillText("PLAY AGAIN", cx, by + 26);
  ctx.font = `12px ${FONT}`;
  ctx.fillStyle = "rgba(34,22,10,0.75)";
  ctx.fillText("Enter or click", cx, by + 48);
  ctx.restore();
}

export function drawButtons(ctx, buttons, mouse) {
  // generic clickable buttons: [{id,label,x,y,w,h,hotkey}]
  for (const b of buttons) {
    const hover = mouse && mouse.x > b.x && mouse.x < b.x + b.w && mouse.y > b.y && mouse.y < b.y + b.h;
    ctx.save();
    ctx.fillStyle = hover ? "#ffd985" : "#e8b95d";
    roundRect(ctx, b.x, b.y, b.w, b.h, 12);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,240,200,0.7)";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = "#22160a";
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
    ctx.restore();
  }
}
