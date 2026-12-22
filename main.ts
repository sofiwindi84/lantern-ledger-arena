// Lantern Ledger Arena — entry program (Node 22, standard library only).
// Copies the static app (game/) and its screenshots into the output folder
// and writes dossier.json with make.fun's buildDossier, unchanged, under the
// caps this competition's gate applies. Locally, MAKEFUN_OUTPUT_DIR stands in
// for /output so the same program can be run and inspected before submitting.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const gateCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
const shotsDir = join(repoRoot, 'screenshots');
if (existsSync(shotsDir)) {
  cpSync(shotsDir, join(outputDir, 'screenshots'), { recursive: true });
}

const dossier = buildDossier(outputDir, gateCaps);
writeFileSync(join(outputDir, 'dossier.json'), dossier);
console.log(`Lantern Ledger Arena: wrote game/, screenshots/ and dossier.json (${dossier.length} bytes) to ${outputDir}`);
