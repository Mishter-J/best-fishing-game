// main.ts — hands Lantern Tide in: copies game/ and screenshots/ to the output
// directory and writes dossier.json with the kit's buildDossier, byte for byte
// what the gate rebuilds. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output.

import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const repoRoot = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// Clear the output's contents, never the output root itself.
mkdirSync(outputDir, { recursive: true });
for (const name of ["game", "screenshots", "dossier.json"]) {
  rmSync(join(outputDir, name), { recursive: true, force: true });
}

cpSync(join(repoRoot, "game"), join(outputDir, "game"), { recursive: true });
cpSync(join(repoRoot, "screenshots"), join(outputDir, "screenshots"), { recursive: true });

const dossier = buildDossier(repoRoot, {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(outputDir, "dossier.json"), dossier);

console.log(`Lantern Tide handed in: game/, screenshots/, dossier.json (${dossier.length} bytes) -> ${outputDir}`);
