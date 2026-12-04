import 'server-only'
import { createCipheriv, createDecipheriv, createHmac, randomBytes } from 'node:crypto'

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

function sealingKey() {
  const key = process.env.LOCATIONQUEST_OPERATOR_KEY
  if (!key || !/^[A-Za-z0-9_-]{43}$/u.test(key)) throw new Error('Operator verification is unavailable')
  return Buffer.from(key, 'base64url')
}

export function sealOperatorSecret(accountId: string, secret: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', sealingKey(), iv)
  cipher.setAAD(Buffer.from(accountId))
  const body = Buffer.concat([cipher.update(secret), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

export function openOperatorSecret(accountId: string, sealed: string) {
  const bytes = Buffer.from(sealed, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', sealingKey(), bytes.subarray(0, 12))
  decipher.setAAD(Buffer.from(accountId))
  decipher.setAuthTag(bytes.subarray(12, 28))
  return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString()
}

/** Returns the RFC 6238 time step that produced the code. */
export function matchingStep(secret: string, code: string, now = Date.now()) {
  if (!/^[A-Z2-7]{32}$/u.test(secret) || !/^\d{6}$/u.test(code)) return undefined
  const bits = [...secret].map(letter => alphabet.indexOf(letter).toString(2).padStart(5, '0')).join('')
  const key = Buffer.from(bits.match(/.{8}/gu)!.map(byte => parseInt(byte, 2)))
  const current = Math.floor(now / 30_000)
  return [current, current - 1, current + 1].find(step => {
    const counter = Buffer.alloc(8)
    counter.writeBigUInt64BE(BigInt(step))
    const hash = createHmac('sha1', key).update(counter).digest()
    const value = hash.readUInt32BE(hash[19] & 15) & 0x7fffffff
    return String(value % 1_000_000).padStart(6, '0') === code
  })
}
