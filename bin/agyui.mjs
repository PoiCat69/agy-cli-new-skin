#!/usr/bin/env node
// Global CLI launcher untuk `agyui` (bekerja dari direktori proyek mana pun via `npm link`)
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entry = path.join(pkgRoot, "src", "cli.tsx");
const tsxLoader = path.join(pkgRoot, "node_modules", "tsx", "dist", "loader.mjs");
const tsxUrl = pathToFileURL(tsxLoader).href;

const result = spawnSync(
  process.execPath,
  ["--import", tsxUrl, entry, ...process.argv.slice(2)],
  { stdio: "inherit" },
);

process.exit(result.status ?? 0);
