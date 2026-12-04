import { createHash, randomUUID } from 'node:crypto';
import { link, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export async function saveEvidencePreview(storage, objectKey, preview) {
  const hash = createHash('sha256').update(preview).digest('hex');
  const directory = join(storage, 'previews');
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const destination = join(directory, objectKey + '.' + hash);
  const staging = join(directory, '.preview-' + randomUUID());
  try {
    await writeFile(staging, preview, { flag: 'wx', mode: 0o600 });
    try {
      await link(staging, destination);
    } catch (error) {
      if (error.code !== 'EEXIST' || !(await readFile(destination)).equals(preview)) throw error;
    }
    return hash;
  } finally {
    await rm(staging, { force: true });
  }
}
