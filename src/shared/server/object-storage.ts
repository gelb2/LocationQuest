import 'server-only'
import { createHash, randomUUID } from 'node:crypto'
import { link, mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { HttpError, requireUuid } from '@/shared/http/response'

export const maxEvidenceBytes = 5 * 1024 * 1024

function sniff(bytes: Buffer) {
  if (bytes.length >= 3 && bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg'
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png'
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp'
  throw new HttpError(415, 'UNSUPPORTED_MEDIA')
}

export async function readBoundedBody(request: Request, max: number) {
  const declared = request.headers.get('content-length')
  if (declared && Number(declared) > max) throw new HttpError(413, 'BODY_TOO_LARGE')
  if (!request.body) throw new HttpError(400, 'BODY_REQUIRED')
  const reader = request.body.getReader()
  let size = 0
  const buffers = []
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      size += value.length
      if (size > max) {
        await reader.cancel()
        throw new HttpError(413, 'BODY_TOO_LARGE')
      }
      buffers.push(value)
    }
  } finally {
    reader.releaseLock()
  }
  if (!size) throw new HttpError(400, 'BODY_REQUIRED')
  return Buffer.concat(buffers, size)
}

function privatePath(key: string) {
  const root = process.env.LOCATIONQUEST_LOCAL_FILES
  if (!root || !isAbsolute(root) || process.env.VERCEL) throw new HttpError(503, 'STORAGE_UNAVAILABLE')
  return { root, path: join(root, requireUuid(key)) }
}

function isFileError(error: unknown, code: string) {
  return error instanceof Error && 'code' in error && error.code === code
}

export async function putEvidence(key: string, bytes: Buffer) {
  sniff(bytes)
  const { root, path } = privatePath(key)
  await mkdir(root, { recursive: true, mode: 0o700 })
  const temporary = join(root, '.' + randomUUID())
  try {
    await writeFile(temporary, bytes, { flag: 'wx', mode: 0o600 })
    try {
      await link(temporary, path)
    } catch (error) {
      if (!isFileError(error, 'EEXIST')) throw error
      if (!(await readFile(path)).equals(bytes)) throw new HttpError(409, 'OBJECT_ALREADY_UPLOADED')
    }
  } finally {
    await unlink(temporary).catch(error => {
      if (!isFileError(error, 'ENOENT')) throw error
    })
  }
}

export async function removeEvidence(key: string) {
  const { path } = privatePath(key)
  await unlink(path).catch(error => {
    if (!isFileError(error, 'ENOENT')) throw error
  })
}

export async function readEvidence(key: string) {
  const { path } = privatePath(key)
  try {
    const bytes = await readFile(path)
    const digest = createHash('sha256').update(bytes).digest()
    return { version: digest.toString('hex'), digest, size: bytes.length, type: sniff(bytes) }
  } catch (error) {
    if (isFileError(error, 'ENOENT')) return undefined
    throw error
  }
}

export async function readPreview(key: string, digest: string) {
  if (!/^[a-f0-9]{64}$/u.test(digest)) throw new HttpError(404, 'NOT_FOUND')
  const { root } = privatePath(key)
  try {
    return await readFile(join(root, 'previews', requireUuid(key) + '.' + digest))
  } catch (error) {
    if (isFileError(error, 'ENOENT')) throw new HttpError(404, 'NOT_FOUND')
    throw error
  }
}
