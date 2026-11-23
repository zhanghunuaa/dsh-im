import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

import {
  DEFAULT_CONTINUOUS_INPUT_SETTINGS,
  normalizeContinuousInputSettings,
} from './continuous-input-policy.mjs';

const stores = new Map();

/**
 * Persists the ready/go collector caps next to the other dsh-im settings.
 * A missing file means "use the defaults"; a malformed file is an error so a
 * broken document never silently replaces an operator's configuration.
 */
export class ContinuousInputSettingsStore {
  #path;
  #settings = DEFAULT_CONTINUOUS_INPUT_SETTINGS;
  #current = DEFAULT_CONTINUOUS_INPUT_SETTINGS;
  #ready;
  #writes = Promise.resolve();

  constructor(path) { this.#path = path; }

  /**
   * Snapshot for synchronous readers (the bridge reads its caps from the
   * non-async inbound path). Seeded by load()/set().
   */
  get current() { return this.#current; }

  async get() {
    this.#ready ??= this.#load().catch((error) => { this.#ready = null; throw error; });
    await this.#ready;
    return { ...this.#settings };
  }

  async #load() {
    let raw;
    try { raw = await readFile(this.#path, 'utf8'); }
    catch (error) { if (error.code === 'ENOENT') return; throw error; }
    const document = JSON.parse(raw);
    const settings = document.version === 1 && normalizeContinuousInputSettings(document.continuousInput);
    if (!settings) throw new Error('Invalid continuous input settings document');
    this.#settings = settings;
    this.#current = settings;
  }

  async set(value) {
    const settings = normalizeContinuousInputSettings(value);
    if (!settings) throw new TypeError('Invalid continuous input settings');
    const operation = this.#writes.catch(() => {}).then(async () => {
      await this.get();
      await mkdir(dirname(this.#path), { recursive: true, mode: 0o700 });
      const temporary = `${this.#path}.${randomUUID()}.tmp`;
      try {
        await writeFile(temporary,
          `${JSON.stringify({ version: 1, continuousInput: settings }, null, 2)}\n`,
          { mode: 0o600, flag: 'wx' });
        await rename(temporary, this.#path);
        this.#settings = settings;
        this.#current = settings;
      } finally { await rm(temporary, { force: true }); }
      return { ...settings };
    });
    this.#writes = operation;
    return operation;
  }
}

/** One settings owner per DSH home, shared by the UI and every channel Harness client. */
export function getContinuousInputSettingsStore(config = {}) {
  const root = resolve(config.dshHome ?? process.env.DSH_HOME ?? join(homedir(), '.dsh'));
  const path = join(root, 'integrations', 'dsh-im', 'continuous-input-settings.json');
  if (!stores.has(path)) stores.set(path, new ContinuousInputSettingsStore(path));
  return stores.get(path);
}
