// -----------------------------------------------------------------------------
// Pinned certificates of the local panels (trust on first use).
//
// Stored under /data, the only writable volume of the container: the
// certificate survives restarts and updates, so a panel swapped for another
// one (or a man in the middle) is refused instead of silently trusted. The
// `forget_local_certificate` manifest action clears it after a legitimate
// change (panel replaced, firmware update that renewed the certificate).
// -----------------------------------------------------------------------------

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const FILE_NAME = 'local-certificates.json';

export function createCertificateStore(dataDir = process.env.ELMAX_DATA_DIR || '/data') {
  const file = join(dataDir, FILE_NAME);

  async function readAll() {
    try {
      return JSON.parse(await readFile(file, 'utf8'));
    } catch {
      return {};
    }
  }

  return {
    async get(key) {
      return (await readAll())[key];
    },
    async set(key, certificate) {
      const all = await readAll();
      all[key] = certificate;
      await mkdir(dataDir, { recursive: true });
      await writeFile(file, JSON.stringify(all, null, 2), { mode: 0o600 });
    },
    async clear() {
      await rm(file, { force: true });
    },
  };
}

/** In-memory store, for the tests and when /data is not writable. */
export function createMemoryCertificateStore(initial = {}) {
  const all = { ...initial };
  return {
    async get(key) {
      return all[key];
    },
    async set(key, certificate) {
      all[key] = certificate;
    },
    async clear() {
      for (const key of Object.keys(all)) {
        delete all[key];
      }
    },
  };
}
