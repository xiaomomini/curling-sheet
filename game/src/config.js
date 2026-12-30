// config.js — palette, sheet geometry (1280x720 logical), physics constants.
export const W = 1280;
export const H = 720;

export const COLORS = {
  surround: "#0e241e", surroundEdge: "#0a1a16",
  apron: "#14352b", lamp: "#ffb86b", lampGlow: "rgba(255,184,107,0.16)",
  ice: "#eaf4fb", iceEdge: "#cfe6f4", iceShadow: "#d7ecf8",
  lineBlue: "#305f9e", lineRed: "#c53a3a",
  ringBlue: "#2f6ab8", ringRed: "#d23b3b", ringWhite: "#f7fcff", ringButton: "#2f6ab8",
  redStone: "#d63a32", redDark: "#a8231f", redLight: "#ff7a6e",
  blueStone: "#2f6ab8", blueDark: "#1e4a82", blueLight: "#6fa8e8",
  handle: "#f2d38a", wood: "#8a5a33",
  panel: "rgba(10,24,32,0.92)", panelLight: "#17384a", ink: "#eef6fb",
  gold: "#ffc766", faint: "#9fc3d8",
};

export const SHEET = {
  left: 352, right: 928, top: 44, bottom: 702, // ice surface
  cx: 640,
  hackY: 648,          // delivery hack line (bottom)
  hogY: 500,           // hog line
  backY: 142,          // back line (beyond = out)
  buttonY: 248,        // centre of house
  teeY: 248,
  sideMargin: 16,
};
export const HOUSE = { outer: 108, red: 80, white2: 54, red2: 30, button: 11 };
export const STONE_R = 26;
export const TOTAL_ENDS = 8, STONES_PER_TEAM = 4;

export const PHYS = {
  friction: 36,          // px/s^2 linear decel at rest weight
  sweepFrictionMul: 0.58,
  curlAccel: 5.2,        // px/s^2, scaled by speed ratio (see ice-physics)
  sweepCurlMul: 0.68,
  restitution: 0.92,     // collision energy kept
  stoneFrictionMul: 0.98,
  stopSpeed: 3,
};
export const WEIGHTS = {
  guard:   { label: "GUARD",   speed: 118 },
  draw:    { label: "DRAW",    speed: 172 },
  takeout: { label: "TAKEOUT", speed: 212 },
  peel:    { label: "PEEL",    speed: 248 },
};
export const TEAMS = {
  RED:  { name: "RED", club: "LAMPLIGHT CC", color: COLORS.redStone },
  BLUE: { name: "BLUE", club: "NORTH BOARDS CC", color: COLORS.blueStone },
};
export function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
export function lerp(a, b, t) { return a + (b - a) * t; }
export function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
// Deterministic RNG for staged / AI shots.
export function makeRng(seed) {
  let s = (seed >>> 0) || 1;
  return function () {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
