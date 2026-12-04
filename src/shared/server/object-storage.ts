import 'server-only'
import { createHash } from 'node:crypto'
import { HttpError, requireUuid } from '@/shared/http/response'
import { evidenceStore } from './evidence-store.mjs'

export const maxEvidenceBytes = 4 * 1024 * 1024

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

function storage() {
  const store = evidenceStore()
  if (!store) throw new HttpError(503, 'STORAGE_UNAVAILABLE')
  return store
}

export async function putEvidence(key: string, bytes: Buffer) {
  const type = sniff(bytes)
  if (!await storage().create(requireUuid(key), bytes, type)) throw new HttpError(409, 'OBJECT_ALREADY_UPLOADED')
}

export async function removeEvidence(key: string) {
  await storage().remove(requireUuid(key))
}

export async function readEvidence(key: string) {
  const bytes = await storage().read(requireUuid(key))
  if (!bytes) return undefined
  const digest = createHash('sha256').update(bytes).digest()
  return { version: digest.toString('hex'), digest, size: bytes.length, type: sniff(bytes) }
}

function previewPath(key: string, digest: string) {
  if (!/^[a-f0-9]{64}$/u.test(digest)) throw new HttpError(404, 'NOT_FOUND')
  return 'previews/' + requireUuid(key) + '.' + digest
}

export async function removePreview(key: string, digest: string) {
  await storage().remove(previewPath(key, digest))
}

export async function readPreview(key: string, digest: string) {
  const bytes = await storage().read(previewPath(key, digest))
  if (!bytes) throw new HttpError(404, 'NOT_FOUND')
  return bytes
}
