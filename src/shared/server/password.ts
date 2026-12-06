// 정본: [익명 계정](../../../WEB-ARCHITECTURE-CANON.md#익명-계정) · [최고관리자 계정](../../../OPERATOR-SECURITY-CANON.md#최고관리자-계정)
// Participant nicknames and operator accounts store passwords the same way. scripts/set-operator-password.mjs writes the same format.
import 'server-only'
import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'

const cost = { N: 32_768, r: 8, p: 2, maxmem: 64 * 1024 * 1024 }

function stretch(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => scrypt(password.normalize('NFKC'), salt, 32, cost,
    (error, key) => error ? reject(error) : resolve(key)))
}

/** `s1.<salt>.<key>` in base64url. */
export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return ['s1', salt.toString('base64url'), (await stretch(password, salt)).toString('base64url')].join('.')
}

export async function passwordMatches(password: string, stored: string) {
  const [, salt, key] = stored.split('.')
  if (!salt || !key) return false
  const expected = Buffer.from(key, 'base64url'), given = await stretch(password, Buffer.from(salt, 'base64url'))
  return expected.length === given.length && timingSafeEqual(given, expected)
}

/** Compared when there is no account, so a missing name takes as long as a wrong password. */
export const decoyHash = hashPassword(randomBytes(16).toString('hex'))
