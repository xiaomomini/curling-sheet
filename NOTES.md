# curling-sheet — notes

Static browser curling game. No build, no network, no libraries: `game/index.html` + ES modules in `game/src/`.
Run `node serve.ts --port 8080` and open `http://localhost:8080/`.

## Files

| file | job |
| --- | --- |
| `game/index.html` | canvas (1280×720 logical, CSS-scaled to the window), loads `src/main.js` |
| `game/src/config.js` | palette, sheet geometry, physics/weight constants, teams, seeded RNG helpers |
| `game/src/ice-physics.js` | stone motion: `launchStone`, `stepStone` (friction/curl/sweep), `rollout`, `remainingTravel` |
| `game/src/stones.js` | `makeStone`, `collide`, `stepAll`, out-of-play + hog fault, `scoreEnd`, `expectedPoints`, `shotRock` |
| `game/src/match.js` | match state machine: ends, throw order, hammer, per-end scores, toast, summary/extra-end/over logic |
| `game/src/ai-skip.js` | candidate shot simulation (`simulateShot`), `chooseShot` with skill jitter, `aiSweepDecision` |
| `game/src/sweep.js` | brush-trail recording/fading + sweeper broom pose animation |
| `game/src/render-sheet.js` | lamplit rink, ice, rings/lines, stones, shadows, brush trails, brooms, aim/curl line, weight meter |
| `game/src/render-hud.js` | scoreboard, status line, toast, title/pause/match-over panels, controls strip |
| `game/src/sound.js` | original WebAudio synth: slide, clack, sweep pulse, chime, horn, click; lazy + mute |
| `game/src/input.js` | pointer + keyboard mapping to logical canvas coordinates, one-frame edge flags |
| `game/src/shots.js` | deterministic staged scenes for `?shot=start\|sweep\|end\|steal&seed=N` |
| `game/src/main.js` | boot, URL params, fixed-step loop, input→state wiring, render order, `window.__game` |

## Controls

- Move mouse: aim (predicted path, curl hint, ghost rest position).
- Press and drag DOWN, release: set weight via drag distance and deliver (RED).
- Hold mouse button or SPACE while a stone runs: sweep (also reveal brush trail + brooms).
- ← / → or A / D: flip curl direction (in-turn / out-turn).
- P or Esc: pause. M: mute. Enter: start match / play again (also click the START button or anywhere on the title screen).
- RED = LAMPLIGHT CC (player), BLUE = NORTH BOARDS CC (AI skip). 8 ends, 4 stones each; RED throws first in end 1, so BLUE has hammer first.

## Rules implemented

- Throw order per end: `[non-hammer, hammer]` repeated 4 times; last stone of the end is the hammer team's.
- Scoring: team with stone closest to the button scores 1 per stone closer than the opponent's closest; only stones inside the 108 px outer ring count.
- Hammer: scoring team hands it to the other; blank end keeps it. Tied after 8 ends → extra end(s) shown in scoreboard column E and "EXTRA END".
- Steal toast when the non-hammer team scores. Toast on summary: `RED SCORES 2`, `RED SCORES 1 — STEAL!`, `BLANK END`.
- Out of play: back line `y < 142`, side boards `x < 300` / `x > 980`, top edge; delivered stone stopping short of hog line `y > 500` is a hog fault. All removed.
- Collisions: equal mass, overlap separation + impulse, restitution 0.9; knocked stones lose curl. Stops below 3 px/s.

## Tuning numbers (`config.js`)

- Sheet: x 300..980 (cx 640), y 44..702; button (640, 248); back line y=142; hog line y=500; hack y=648; rings r = 108 / 80 / 54 / 30 / 11; stone r = 26.
- HUD polish: 4 dim side lamps at x 150/1130, y 250/520 (r≈90, alpha≈0.25); scoreboard x 640, w 632, headH 30, rowH 46 (names 17px, hammer 15px, header 15px, end cells 24px, totals 38px); controls strip 32px tall, 16px bold near-white text; weight meter panel opaque dark with gold border and shown in aim + RED/staged sliding; brooms 68×16 head (7px handle, 8px bristle spacing); title plaque centred at cx 300, y 300, 470×300, START button 240×54 at (180, 420), 2-line 12px control summary; 4 decorative stones in title house.
- Launch speed from drag 0..220 px maps linearly to 110..300 px/s. Weight presets: GUARD 118, DRAW 175, TAKEOUT 236, PEEL 300 px/s.
- Friction 37.5 px/s² (linear) → DRAW 175 px/s travels 175²/(2·37.5) ≈ 408 px, from hack (652) to button (248).
- Sweeping: friction × 0.6 (−40%), curl × 0.7 (−30%); trail point every 0.08 s, stays bright while swept, fades from 1.2 s after sweeping stops, 0.16 alpha/s.
- Curl: lateral accel = 8.0 · curlFactor(speed) · clamp(speed/180, 0, 1.25), perpendicular to travel, sign = curlDir; curlFactor ranges 1.35 (slow) → 0.22 (fast) so draws curl more than takeouts.
- AI: candidates centre offsets −60..60 (9) × {GUARD, DRAW, TAKEOUT} × curl ±1 plus takeout hits on stones (offsets −14/0/+14, two weights, curl ±1); scored with `expectedPoints` (points, shot-rock and guard bonuses); jitter ±2 px aim, ±1.5% weight from the seeded match RNG; 0.6 s think beat; AI sweeps when a no-sweep rollout stops > 2.5 px short of the simulated rest point.

## Screenshot scenes (`?shot=`)

`start`, `sweep` (end 3, RED 2 – BLUE 1, hammer RED, RED's 6th stone mid-flight swept with trail/brooms), `end` (end 3 finished, RED scores 2 — steal, totals RED 4 – BLUE 1, hammer BLUE), `steal` (BLUE lying 2, RED's last stone sweeping in). All staged states are produced by running the real match/physics modules forward with scripted deliveries (solved placement via `solvePlacement`), then rendering one frozen frame; `window.__shotReady = true` after the paint frames.

## Test surface

`window.__game` exposes `match`, `shot`, and live getters `screen`, `phase`, `paused`, `end`, `hammer`, `scores` (RED/BLUE arrays + totals), `totals`, `stones` (id, team, x, y, moving, inPlay, swept, trail), `delivering`, `toast`, `winner`, `thinking`.
