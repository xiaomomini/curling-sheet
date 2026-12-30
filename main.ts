// Hand-in entry for the make.fun curling game. Copies the static game tree and screenshots
// beside this file into the output directory, validates them itself, then writes dossier.json.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

interface Entry {
  rel: string;
  abs: string;
  kind: 'file' | 'dir' | 'other';
  bytes: number;
}

interface Shot {
  rel: string;
  bytes: number;
}

const ROOT = fileURLToPath(new URL('.', import.meta.url));
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
const SCREENSHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

// Every filesystem entry under `dir`, described without following links so symlinks are caught.
function walkEntries(root: string): Entry[] {
  const entries: Entry[] = [];
  const stack = [''];
  while (stack.length > 0) {
    const relDir = stack.pop()!;
    const absDir = relDir === '' ? root : join(root, relDir);
    for (const name of readdirSync(absDir)) {
      const rel = relDir === '' ? name : `${relDir}/${name}`;
      const abs = join(root, rel);
      const st = lstatSync(abs);
      if (st.isDirectory()) {
        entries.push({ rel, abs, kind: 'dir', bytes: 0 });
        stack.push(rel);
      } else if (st.isFile()) {
        entries.push({ rel, abs, kind: 'file', bytes: st.size });
      } else {
        entries.push({ rel, abs, kind: 'other', bytes: 0 });
      }
    }
  }
  return entries;
}

// Validate the game tree against the same caps the dossier writer enforces, but report all problems.
function validateTree(gameDir: string, problems: string[]): { entries: Entry[]; bytes: number } {
  if (!existsSync(gameDir)) {
    problems.push('game/ directory is missing');
    return { entries: [], bytes: 0 };
  }
  if (!lstatSync(gameDir).isDirectory()) {
    problems.push('game/ is not a directory');
    return { entries: [], bytes: 0 };
  }
  if (!existsSync(join(gameDir, 'index.html')) || !lstatSync(join(gameDir, 'index.html')).isFile()) {
    problems.push('game/index.html is missing or not a regular file');
  }
  const entries = walkEntries(gameDir);
  let bytes = 0;
  for (const e of entries) {
    if (e.kind === 'other') {
      problems.push(`game/${e.rel} is not a regular file or directory`);
    } else if (e.kind === 'file') {
      bytes += e.bytes;
    }
  }
  if (entries.length > CAPS.game_max_files!) {
    problems.push(`game/ has ${entries.length} entries (max ${CAPS.game_max_files})`);
  }
  if (bytes > CAPS.game_max_bytes!) {
    problems.push(`game/ totals ${bytes} bytes (max ${CAPS.game_max_bytes})`);
  }
  return { entries, bytes };
}

// Screenshots: 3 to 4 plain files, each safely named and at most 256 KiB.
function validateShots(shotsDir: string, problems: string[]): { shots: Shot[]; bytes: number } {
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ directory is missing');
    return { shots: [], bytes: 0 };
  }
  if (!lstatSync(shotsDir).isDirectory()) {
    problems.push('screenshots/ is not a directory');
    return { shots: [], bytes: 0 };
  }
  const shots: Shot[] = [];
  let bytes = 0;
  for (const name of readdirSync(shotsDir)) {
    const abs = join(shotsDir, name);
    const st = lstatSync(abs);
    if (!st.isFile()) {
      problems.push(`screenshots/${name} is not a regular file`);
      continue;
    }
    if (!SCREENSHOT_NAME.test(name)) {
      problems.push(`screenshots/${name} has an invalid filename`);
    }
    if (st.size > CAPS.screenshots!.max_bytes!) {
      problems.push(`screenshots/${name} is ${st.size} bytes (max ${CAPS.screenshots!.max_bytes})`);
    }
    shots.push({ rel: name, bytes: st.size });
    bytes += st.size;
  }
  if (shots.length < 3 || shots.length > 4) {
    problems.push(`screenshots/ has ${shots.length} files (expected 3 to 4)`);
  }
  return { shots, bytes };
}

function handIn(root: string, out: string, checkOnly: boolean): void {
  const problems: string[] = [];
  for (const req of ['README.md', 'LICENSE']) {
    if (!existsSync(join(root, req))) problems.push(`${req} is missing at the repository root`);
  }
  const { entries, bytes: gameBytes } = validateTree(join(root, 'game'), problems);
  const { shots, bytes: shotBytes } = validateShots(join(root, 'screenshots'), problems);

  if (problems.length > 0) {
    for (const p of problems) console.error(`curling-sheet main.ts: ${p}`);
    process.exitCode = 1;
    return;
  }
  if (checkOnly) {
    console.log(`curling-sheet hand-in: ok (${entries.length} game files, ${shots.length} screenshots)`);
    return;
  }

  mkdirSync(out, { recursive: true });
  cpSync(join(root, 'game'), join(out, 'game'), { recursive: true });
  cpSync(join(root, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  try {
    const dossier = buildDossier(out, CAPS);
    writeFileSync(join(out, 'dossier.json'), dossier);
    console.log(
      `curling-sheet hand-in: ${entries.length} game files (${gameBytes} bytes), ` +
      `${shots.length} screenshots (${shotBytes} bytes) -> ${join(out, 'dossier.json')} (${dossier.length} bytes)`,
    );
  } catch (err) {
    if (!(err instanceof DossierError)) throw err;
    console.error(`curling-sheet main.ts: ${err.message}`);
    process.exitCode = 1;
  }
}

function main(): void {
  const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  const checkOnly = process.argv.includes('--check');
  handIn(ROOT, out, checkOnly);
}

main();
