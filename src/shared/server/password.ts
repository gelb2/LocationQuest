// 정본: [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정) · [최고관리자 계정](../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
// Participant nicknames and operator accounts store passwords the same way. scripts/set-operator-password.mjs writes the same format.
import 'server-only'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

/** Passwords stored before 2026-12-20 (`s1`). They are still checked, never written. */
const cost = { N: 32_768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 }
/** Cloudflare's Web Crypto refuses PBKDF2 above 100,000 rounds. */
const rounds = 100_000

async function stretch(format: string, password: string, salt: Buffer) {
  const normal = password.normalize('NFKC')
  if (format === 's1') {
    return new Promise<Buffer>((resolve, reject) => scrypt(normal, salt, 32, cost, (error, key) => error ? reject(error) : resolve(key)))
  }
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(normal), 'PBKDF2', false, ['deriveBits'])
  return Buffer.from(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new Uint8Array(salt), iterations: rounds }, key, 256))
}

/** `p1.<salt>.<key>` in base64url: PBKDF2-SHA256, 100,000 rounds, over the NFKC form. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return ['p1', salt.toString('base64url'), (await stretch('p1', password, salt)).toString('base64url')].join('.')
}

export async function passwordMatches(password: string, stored: string) {
  const [format, salt, key] = stored.split('.')
  if ((format !== 'p1' && format !== 's1') || !salt || !key) return false
  const expected = Buffer.from(key, 'base64url'), given = await stretch(format, password, Buffer.from(salt, 'base64url'))
  return expected.length === given.length && timingSafeEqual(given, expected)
}

/** Compared when there is no account, so a missing name takes as long as a wrong password. */
export const decoyHash = hashPassword(randomBytes(16).toString('hex'))
