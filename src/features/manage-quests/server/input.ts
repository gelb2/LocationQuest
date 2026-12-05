import 'server-only'
import { HttpError } from '@/shared/http/response'
import { z } from 'zod'

const id = z.string().regex(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu).toLowerCase()
const title = z.string().trim().min(1).max(120)
const area = z.string().trim().min(1).max(80)
const version = z.number().int().min(1).max(2_147_483_646)
const fields = { placeId: id, placeVersionId: id, entranceId: id, durationSeconds: z.number().int().min(1).max(86400),
  origin: z.literal('rule').optional() }
const mission = z.discriminatedUnion('kind', [
  z.strictObject({ ...fields, kind: z.literal('entrance-sign') }),
  z.strictObject({ ...fields, kind: z.literal('product-price'), itemId: id, observationId: id }),
  z.strictObject({ ...fields, kind: z.literal('feature'), templateId: z.string().regex(/^[a-z]+\/[a-z-]+$/u).max(60),
    templateVersion: z.number().int().min(1).max(1000), featureId: id }),
])

export const createInput = z.strictObject({ id, title, programId: id, areaCode: area })
export const editInput = z.strictObject({ title, revision: version, missions: z.array(mission).max(50) })
export const archiveInput = z.strictObject({ revision: version })
export const publishInput = z.strictObject({ revision: version, digest: z.string().regex(/^[0-9a-f]{64}$/u) })
export const availabilityInput = z.strictObject({ version, paused: z.boolean(), reason: z.string().trim().min(1).max(300) })

export function readInput<T>(schema: z.ZodType<T>, input: unknown) {
  const result = schema.safeParse(input)
  if (!result.success) throw new HttpError(400, 'INVALID_DRAFT_INPUT')
  return result.data
}
