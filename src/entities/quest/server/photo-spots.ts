import 'server-only'
import { rowsFor } from '@/shared/server/visitor-query'
import type { Spot } from '../distance'

/** Every photo point of the open courses. */
export const photoSpots = () => rowsFor<Spot & { name: string }>(null,
  `SELECT DISTINCT place.name, entry.latitude, entry.longitude
   FROM programs program JOIN course_runs course USING (program_id) JOIN course_slots slot USING (run_id)
   JOIN quest_definitions definition USING (definition_id) JOIN place_versions place USING (place_version_id)
   JOIN place_entrance_versions entry USING (place_version_id, entrance_id)
   WHERE program.open_join AND course.paused_at IS NULL`, [])
