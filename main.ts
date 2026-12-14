// Ashen Banner — make.fun entry point (Node 22, standard library only).
//
// The game itself is the game/ folder beside this file: plain static files a
// desktop browser loads offline (game/index.html plus its ES modules, no
// library, no network request). This program hands the entry in: it copies
// game/ and screenshots/ to the output directory and writes dossier.json,
// the summary the judge reads, using the vendored make.fun library.
//
// Run it the way the grader does:   node main.ts
// Outside the grader's container, point MAKEFUN_OUTPUT_DIR at a folder:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// To just play the game locally:    node serve.ts   (then open the URL it prints)

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: at most 4 screenshots of 256 KiB each, a bounded game/
// tree, and a text budget for the dossier itself. Staying inside them here
// means the entry is never refused for size on the grader's side.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  const dossier = buildDossier(out, caps);
  writeFileSync(join(out, 'dossier.json'), dossier);
  console.log(`Ashen Banner: game/ and screenshots/ copied to ${out}, dossier.json written (${dossier.length} bytes).`);
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`Ashen Banner: the dossier was refused — ${err.message}`);
    console.error('Fix the named file (screenshot count/size and game/ size are the usual culprits) and run again.');
    process.exitCode = 1;
  } else {
    throw err;
  }
}
