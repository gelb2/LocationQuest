import { randomUUID } from 'node:crypto';
import { link, mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join } from 'node:path';

/**
 * Objects are written once. `create` returns false when other bytes already use the path.
 * @typedef {{
 *   create(path: string, bytes: Buffer, type: string): Promise<boolean>,
 *   read(path: string): Promise<Buffer | undefined>,
 *   replace(path: string, bytes: Buffer, type: string): Promise<void>,
 *   remove(path: string): Promise<void>,
 * }} EvidenceStore
 */

/** @param {string} root @returns {EvidenceStore} */
export function localStore(root) {
  return {
    async create(path, bytes) {
      const target = join(/* turbopackIgnore: true */ root, path);
      const staging = join(/* turbopackIgnore: true */ dirname(target), '.' + randomUUID());
      await mkdir(dirname(target), { recursive: true, mode: 0o700 });
      try {
        await writeFile(staging, bytes, { flag: 'wx', mode: 0o600 });
        await link(staging, target);
        return true;
      } catch (error) {
        if (error.code !== 'EEXIST') throw error;
        return (await readFile(target)).equals(bytes);
      } finally {
        await rm(staging, { force: true });
      }
    },
    // Same path, new bytes, in one step: the file is written beside the target and renamed over it. Only the building release pointer uses it.
    async replace(path, bytes) {
      const target = join(/* turbopackIgnore: true */ root, path);
      const staging = join(/* turbopackIgnore: true */ dirname(target), '.' + randomUUID());
      await mkdir(dirname(target), { recursive: true, mode: 0o700 });
      try {
        await writeFile(staging, bytes, { flag: 'wx', mode: 0o600 });
        await rename(staging, target);
      } finally {
        await rm(staging, { force: true });
      }
    },
    async read(path) {
      try {
        return await readFile(join(/* turbopackIgnore: true */ root, path));
      } catch (error) {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      }
    },
    async remove(path) {
      await rm(join(/* turbopackIgnore: true */ root, path), { force: true });
    },
  };
}

/** @returns {EvidenceStore} */
function blobStore() {
  const name = path => 'evidence/' + path;
  const blob = () => import('@vercel/blob');
  /** @type {EvidenceStore} */
  const store = {
    async create(path, bytes, type) {
      const { put } = await blob();
      try {
        await put(name(path), bytes, { access: 'private', addRandomSuffix: false, allowOverwrite: false, contentType: type });
        return true;
      } catch (error) {
        const existing = await store.read(path);
        if (!existing) throw error;
        return existing.equals(bytes);
      }
    },
    async read(path) {
      const { get } = await blob();
      const found = await get(name(path), { access: 'private', useCache: false });
      return found?.stream ? Buffer.from(await new Response(found.stream).arrayBuffer()) : undefined;
    },
    async replace(path, bytes, type) {
      const { put } = await blob();
      await put(name(path), bytes, { access: 'private', addRandomSuffix: false, allowOverwrite: true, contentType: type });
    },
    async remove(path) {
      const { del } = await blob();
      await del(name(path));
    },
  };
  return store;
}

/** @returns {EvidenceStore | undefined} */
export function evidenceStore() {
  const { LOCATIONQUEST_LOCAL_FILES: root, VERCEL, BLOB_READ_WRITE_TOKEN, BLOB_STORE_ID } = process.env;
  if (root && isAbsolute(root) && !VERCEL) return localStore(root);
  return BLOB_READ_WRITE_TOKEN || BLOB_STORE_ID ? blobStore() : undefined;
}
