import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

export interface Config {
  elevenlabsApiKey: string | undefined;
  falKey: string | undefined;
  runSpendCapUsd: number;
}

/** Empty values and untouched `PASTE_..._HERE` placeholders from .env.example count as unset. */
function envValue(name: string): string | undefined {
  const value = process.env[name]?.trim();
  return value && !/^PASTE_.*_HERE$/.test(value) ? value : undefined;
}

/** Loads `.env` from `dir` (if present) into process.env, then reads settings from the environment. */
export function loadConfig(dir: string = process.cwd()): Config {
  const envFile = resolve(dir, '.env');
  if (existsSync(envFile)) process.loadEnvFile(envFile);

  const cap = Number(process.env.RUN_SPEND_CAP_USD ?? '5');
  if (!Number.isFinite(cap) || cap < 0) {
    throw new Error('RUN_SPEND_CAP_USD must be a non-negative number');
  }

  return {
    elevenlabsApiKey: envValue('ELEVENLABS_API_KEY'),
    falKey: envValue('FAL_KEY'),
    runSpendCapUsd: cap,
  };
}

/** Returns the value or throws a message naming the missing variable, without echoing any secret. */
export function requireKey(value: string | undefined, envName: string): string {
  if (!value) throw new Error(`${envName} is not set. Add it to .env (see .env.example).`);
  return value;
}
