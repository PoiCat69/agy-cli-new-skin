#!/usr/bin/env node
// Global CLI launcher untuk `agyui` (bekerja dari direktori proyek mana pun via `npm install -g` atau `npm link`)
import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pkgRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entry = path.join(pkgRoot, "src", "cli.tsx");
const tsxUrl = import.meta.resolve("tsx");

const child = spawn(
  process.execPath,
  ["--import", tsxUrl, entry, ...process.argv.slice(2)],
  { stdio: "inherit" },
);

const forwardSignal = (signal) => {
  if (child.exitCode === null && child.signalCode === null) {
    try {
      child.kill(signal);
    } catch {
      // Ignore if child already exited
    }
  }
};

// On Windows, `child.kill("SIGINT")` invokes TerminateProcess (hard-killing the child before terminal restoration).
// Wait for the child to handle console Ctrl+C cleanly on Windows; forward SIGINT explicitly on POSIX.
const onSigInt = () => {
  if (process.platform !== "win32") {
    forwardSignal("SIGINT");
  }
};
const onSigTerm = () => {
  forwardSignal("SIGTERM");
};

process.on("SIGINT", onSigInt);
process.on("SIGTERM", onSigTerm);

const detachSignals = () => {
  process.off("SIGINT", onSigInt);
  process.off("SIGTERM", onSigTerm);
};

child.on("error", (err) => {
  detachSignals();
  process.stderr.write(`Failed to start agyui: ${err.message}\n`);
  process.exitCode = 1;
});

child.on("exit", (code, signal) => {
  detachSignals();
  if (signal) {
    const sigNum = os.constants.signals[signal];
    process.exitCode = typeof sigNum === "number" ? 128 + sigNum : 1;
    return;
  }
  process.exitCode = code ?? 0;
});
