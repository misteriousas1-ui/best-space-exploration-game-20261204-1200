// Starfall Survey — the hand-in program (Node 22, standard library
// only). It copies game/ and screenshots/ from beside this file into
// the output directory and writes /output/dossier.json with the
// vendored make.fun library, under the scorer's caps. Outside the
// grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps: only text_max_bytes shapes the bytes; the
// others refuse an entry the scorer would refuse (more than 4
// screenshots or one over 256 KiB; more than 993 files in game/ or
// 48 MiB of game files in all, or a path under game/ over 1000 bytes).
const caps = {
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
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal, so list every refusal
  // this entry has and exit 1. The grader keeps a run's output, so a
  // local run (above) is where these are read before submitting.
  for (const line of listRefusals(out, caps, err)) console.error(line);
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  const shots = existsSync(join(out, 'screenshots'))
    ? readdirSync(join(out, 'screenshots')).filter((n) => !n.startsWith('.'))
    : [];
  console.log(`wrote ${join(out, 'dossier.json')} with ${shots.length} screenshots`);
}

// Every refusal buildDossier would make of `dir` under `caps`, one
// line each: a cap with the path over it and what was measured, or
// another rule a file breaks. Reads only directory listings, file
// sizes and each screenshot's first 8 bytes.
function listRefusals(dir, caps, firstError) {
  const lines = [`dossier: ${firstError.message} (limit: ${firstError.limit ?? 'none'})`];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir)) {
    lines.push('dossier: no game/ directory');
    return lines;
  }
  let files = 0;
  let bytes = 0;
  const walk = (path, rel) => {
    for (const name of readdirSync(path)) {
      const child = join(path, name);
      const childRel = rel ? `${rel}/${name}` : name;
      const st = statSync(child);
      files += 1;
      if (st.isDirectory()) {
        walk(child, childRel);
      } else {
        bytes += st.size;
        if (Buffer.byteLength(childRel, 'utf8') > caps.game_path_max_bytes) {
          lines.push(`dossier cap: game path over ${caps.game_path_max_bytes} bytes: ${childRel}`);
        }
      }
    }
  };
  walk(gameDir, '');
  if (files > caps.game_max_files) {
    lines.push(`dossier cap: game has ${files} files and directories, over ${caps.game_max_files}`);
  }
  if (bytes > caps.game_max_bytes) {
    lines.push(`dossier cap: game is ${bytes} bytes, over ${caps.game_max_bytes}`);
  }
  const indexPath = join(gameDir, 'index.html');
  if (!existsSync(indexPath)) {
    lines.push('dossier: game/index.html is missing');
  } else if (statSync(indexPath).size > 1024 * 1024) {
    lines.push(`dossier cap: game/index.html is ${statSync(indexPath).size} bytes, over 1048576`);
  }
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    const shots = readdirSync(shotsDir).filter((n) => !n.startsWith('.'));
    if (shots.length > caps.screenshots.max) {
      lines.push(`dossier cap: ${shots.length} screenshots, over ${caps.screenshots.max}`);
    }
    for (const name of shots) {
      const size = statSync(join(shotsDir, name)).size;
      if (size > caps.screenshots.max_bytes) {
        lines.push(`dossier cap: screenshot ${name} is ${size} bytes, over ${caps.screenshots.max_bytes}`);
      }
    }
  }
  return lines;
}
