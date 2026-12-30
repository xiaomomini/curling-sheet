// config.js — palette, geometry, physics constants, teams, weights

export const W = 1280;
export const H = 720;

export const PALETTE = {
  pine: "#16301f",
  pineDark: "#0c1d13",
  ice: "#dce9ee",
  iceDeep: "#b9d3dd",
  iceSheen: "#f4fbff",
  lineRed: "#b3272f",
  lineBlue: "#234b8f",
  hog: "#8f9aa3",
  centre: "#5d7480",
  red: "#d23b3b",
  redDark: "#8f1f1f",
  blue: "#2f6fd0",
  blueDark: "#173f86",
  stone: "#9aa3ad",
  stoneDark: "#5c646d",
  stoneLight: "#cfd6dc",
  gold: "#ffc95a",
  brush: "#b8f6ff",
  brushWarm: "#fff2c4",
  ink: "#0b1410",
  panel: "rgba(9,22,16,0.86)",
  panelEdge: "rgba(255,220,150,0.35)",
  text: "#f2f6f3",
  dim: "#9fb3aa",
};

// --- Sheet geometry (logical 1280x720, sheet vertical, house at TOP) ---
export const SHEET = {
  x0: 300,
  x1: 980,
  y0: 44,
  y1: 702,
  cx: 640,
  buttonY: 248,
  hogY: 500,
  backY: 142,
  hackY: 648,
  teeY: 248,
};

export const RINGS = [
  { r: 108, fill: "rgba(58,111,190,0.9)", stroke: "rgba(255,255,255,0.55)" },
  { r: 80, fill: "#eef3f6", stroke: "rgba(0,0,0,0.15)" },
  { r: 54, fill: "#c6393f", stroke: "rgba(255,255,255,0.5)" },
  { r: 30, fill: "#f1f5f7", stroke: "rgba(0,0,0,0.15)" },
  { r: 11, fill: "#2a5fb8", stroke: "rgba(255,255,255,0.6)" },
];

export const STONE_RADIUS = 26;

// --- Physics ---
export const PHYS = {
  // linear deceleration in px/s^2; tuned so a DRAW (~175 px/s) travels the
  // ~404 px from the hack (y=652) to the button (y=248): d = v^2 / (2a)
  friction: 37.5,
  sweepFrictionFactor: 0.6, // 40% less deceleration while sweeping
  curlAccel: 8.0, // lateral accel scale at low speed
  curlRefSpeed: 180, // speed at which curl is at reference strength
  sweepCurlFactor: 0.7, // 30% less curl while sweeping
  curlMin: 0.22,
  curlMax: 1.35,
  stopSpeed: 3,
  restitution: 0.9,
  maxSpeed: 340,
  hackBack: 42, // stone centre sits this far behind hackY (pulled back)
  aimLen: 250,
};

// Drag distance 0..220 px -> launch speed 110..300 px/s
export const CHARGE = {
  minDrag: 0,
  maxDrag: 220,
  minSpeed: 110,
  maxSpeed: 300,
};

export const WEIGHTS = [
  { name: "GUARD", speed: 118, drag: 22 },
  { name: "DRAW", speed: 175, drag: 106 },
  { name: "TAKEOUT", speed: 236, drag: 170 },
  { name: "PEEL", speed: 300, drag: 220 },
];

export const TEAMS = {
  RED: { key: "RED", name: "LAMPLIGHT CC", color: PALETTE.red, dark: PALETTE.redDark, ring: "#e8574f" },
  BLUE: { key: "BLUE", name: "NORTH BOARDS CC", color: PALETTE.blue, dark: PALETTE.blueDark, ring: "#4b8be6" },
};

export const RULES = {
  ends: 8,
  stonesPerTeam: 4,
  stonesPerEnd: 8,
  extraEnds: 8,
};

export const TITLE = "curling-sheet";
export const SUBTITLE = "a late-night league on ice";

// seeded RNG (mulberry32)
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function dragToSpeed(drag) {
  const t = clamp((drag - CHARGE.minDrag) / (CHARGE.maxDrag - CHARGE.minDrag), 0, 1);
  return lerp(CHARGE.minSpeed, CHARGE.maxSpeed, t);
}

export function speedToDrag(speed) {
  const t = clamp((speed - CHARGE.minSpeed) / (CHARGE.maxSpeed - CHARGE.minSpeed), 0, 1);
  return lerp(CHARGE.minDrag, CHARGE.maxDrag, t);
}
