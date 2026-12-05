// 정본: [프로그램과 참가자](../../../OPERATOR-SECURITY-CANON.md#프로그램과-참가자)
import 'server-only'
import { db } from '@/shared/server/postgres'
import type { ProgramOption } from './contract'

export async function listPrograms() {
  const { rows } = await db().query<ProgramOption>(
    `SELECT program.program_id AS id, program.name,
       (SELECT count(*)::int FROM program_participations WHERE program_id = program.program_id) AS "participantCount"
     FROM programs program ORDER BY created_at DESC NULLS LAST, program_id LIMIT 50`,
  )
  return rows
}
