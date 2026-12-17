#!/usr/bin/env node
// Guard for destructive root scripts (infra:nuke, db:reset, db:restore).
// Usage: node scripts/guard-local.mjs "<what is about to happen>"
// Exits 0 only when APP_ENV is local and a person typed "yes" at the prompt.

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const action = process.argv[2] || 'run a destructive command';

function appEnvFromFile() {
  const file = join(root, '.env.local');
  if (!existsSync(file)) return undefined;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const match = line.match(/^\s*(?:export\s+)?APP_ENV\s*=\s*["']?([^"'\s#]*)/);
    if (match) return match[1];
  }
  return undefined;
}

function refuse(reason) {
  console.error(`Refused: ${reason}`);
  process.exit(1);
}

// An exported APP_ENV wins over the file, so `APP_ENV=prod` in the shell always refuses.
const appEnv = process.env.APP_ENV ?? appEnvFromFile();
if (appEnv !== 'local') {
  refuse(`APP_ENV is "${appEnv ?? 'unset'}"; this command only runs when APP_ENV=local.`);
}

if (!process.stdin.isTTY) {
  refuse('no terminal to confirm in; run it by hand from an interactive shell.');
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const answer = await rl.question(`This will ${action}. Type "yes" to continue: `);
rl.close();

if (answer.trim() !== 'yes') refuse('not confirmed.');
