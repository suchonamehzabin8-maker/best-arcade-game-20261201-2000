// Starparcel Run — hand-in program for the best-arcade-game-20261201-2000 bounty.
// Node 22, standard library only. It copies this repository's game/ and screenshots/
// folders to /output (or $MAKEFUN_OUTPUT_DIR outside the grader) and writes
// /output/dossier.json with buildDossier from the vendored make.fun library.
// The output directory itself is never removed (it may be a bind mount); only its
// contents are emptied, so two runs always leave the same bytes behind.

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Empty a directory's contents without removing the directory itself. */
function emptyDirectory(dir: string): void {
  for (const entry of readdirSync(dir)) {
    rmSync(join(dir, entry), { recursive: true, force: true });
  }
}

/** Copy one repository folder into the output, replacing whatever was there. */
function copyFolder(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outputDir, name);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(outputDir, { recursive: true });
emptyDirectory(outputDir);
copyFolder('game');
copyFolder('screenshots');

// The scorer's caps: only text_max_bytes shapes the dossier bytes; the rest refuse
// an entry the scorer would refuse anyway, so a local run fails the same way.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/**
 * Plain-language hints for the refusals a maker is likeliest to hit locally, so a
 * failed run says what to fix instead of only naming the cap it crossed. The
 * grader keeps a run's output from you; this report is for the local run.
 */
function refusalHints(): string[] {
  const hints: string[] = [];
  if (!existsSync(join(outputDir, 'game', 'index.html'))) {
    hints.push('game/index.html is missing: the playable page belongs at the root of game/');
  }
  const shotsDir = join(outputDir, 'screenshots');
  const shots = existsSync(shotsDir) ? readdirSync(shotsDir).filter((name) => !name.startsWith('.')) : [];
  if (shots.length < 3 || shots.length > 4) {
    hints.push(`screenshots/ holds ${shots.length} image(s): the entry needs 3 or 4`);
  }
  return hints;
}

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  for (const hint of refusalHints()) console.error(`  hint: ${hint}`);
  process.exitCode = 1;
}
