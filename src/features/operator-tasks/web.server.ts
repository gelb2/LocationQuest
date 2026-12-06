// 정본: [운영 첫 화면](../../../OPERATOR-SECURITY-CANON.md#운영-첫-화면)
import 'server-only'
import type { OperatorRole } from '@/shared/operator-roles'
import { db } from '@/shared/server/postgres'

export interface OperatorTask { label: string; count: number; unit: string; href: string; detail?: string }

function waited(since: Date) {
  const minutes = Math.max(0, Math.floor((Date.now() - since.getTime()) / 60_000))
  if (minutes < 1) return '1분 미만'
  if (minutes < 60) return `${minutes}분`
  if (minutes < 1440) return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`
  return `${Math.floor(minutes / 1440)}일 ${Math.floor(minutes % 1440 / 60)}시간`
}

/**
 * The work waiting for each of the operator's roles, waiting work first. Each task opens the screen where it is done.
 * Counts for roles the operator does not hold are not run.
 * The counts that other slices own come from the page: skipped and missing places, and courses that cannot be finished.
 */
export async function operatorTasks(roles: OperatorRole[], counted: { skipped: number; missing: number; outdated: number }) {
  const place = roles.includes('place_admin'), publisher = roles.includes('quest_publisher')
  const editor = roles.includes('quest_editor'), reviewer = roles.includes('quest_reviewer')
  if (!place && !publisher && !editor && !reviewer) return []
  const { rows: [count] } = await db().query<{
    photos: number; aiPhotos: number; oldest: Date | null; reports: number; candidates: number; snapshots: string[]; drafts: number; failures: number; features: number
  }>(
    `SELECT
       CASE WHEN $1 THEN (SELECT count(*) FROM quest_submissions submission JOIN quest_issues issue USING (issue_id)
        WHERE submission.status = 'pending' AND issue.state = 'in_review')::integer END AS photos,
       CASE WHEN $1 THEN (SELECT count(*) FROM quest_submissions submission JOIN quest_issues issue USING (issue_id)
        WHERE submission.status = 'pending' AND issue.state = 'in_review' AND (submission.submitted_via <> 'game' OR issue.accepted_without_location))::integer END AS "aiPhotos",
       CASE WHEN $1 THEN (SELECT min(submission.accepted_at) FROM quest_submissions submission JOIN quest_issues issue USING (issue_id)
        WHERE submission.status = 'pending' AND issue.state = 'in_review') END AS oldest,
       CASE WHEN $2 THEN (SELECT count(*) FROM place_submissions WHERE state = 'submitted')::integer END AS reports,
       CASE WHEN $2 THEN (SELECT count(*) FROM place_candidates candidate WHERE candidate.state = 'pending' AND NOT EXISTS (
          SELECT 1 FROM source_snapshots newer WHERE newer.previous_snapshot_id = candidate.snapshot_id))::integer END AS candidates,
       CASE WHEN $2 THEN ARRAY(SELECT DISTINCT candidate.snapshot_id FROM place_candidates candidate WHERE candidate.state = 'pending'
          AND NOT EXISTS (SELECT 1 FROM source_snapshots newer WHERE newer.previous_snapshot_id = candidate.snapshot_id) LIMIT 2)
        ELSE '{}' END AS snapshots,
       CASE WHEN $2 THEN (SELECT coalesce(sum(times), 0) FROM screen_failures
        WHERE day = (statement_timestamp() AT TIME ZONE 'Asia/Seoul')::date)::integer END AS failures,
       CASE WHEN $2 THEN (SELECT count(*) FROM place_features feature JOIN places place USING (place_id)
        WHERE place.status IN ('active', 'paused') AND feature.status IN ('unverified', 'location_matched', 'second_source'))::integer END AS features,
       CASE WHEN $3 THEN (SELECT count(*) FROM quest_course_drafts WHERE state = 'draft')::integer END AS drafts`,
    [reviewer, place, publisher || editor])
  const tasks: (OperatorTask | false)[] = [
    reviewer && { label: '심사할 사진', count: count.photos, unit: '장', href: '/admin/submissions',
      detail: count.oldest ? `가장 오래 기다린 사진 ${waited(count.oldest)}` : undefined },
    // An AI app's photos never pass automatically. [AI 앱 수락·제출](../../../USER-LLM-CANON.md#ai-앱-수락제출)
    reviewer && { label: 'AI 앱 제출·위치 미확인 수락 사진', count: count.aiPhotos, unit: '장', href: '/admin/submissions?from=ai' },
    place && { label: '검수할 장소 제보', count: count.reports, unit: '건', href: '/admin/place-submissions' },
    place && { label: '승인을 기다리는 장소 후보', count: count.candidates, unit: '곳',
      href: count.snapshots.length === 1 ? '/admin/sources/' + count.snapshots[0] : '/admin/sources' },
    place && { label: '현장 확인을 기다리는 장소 특징', count: count.features, unit: '개', href: '/admin/places/checks' },
    publisher && { label: '게시를 기다리는 코스 초안', count: count.drafts, unit: '개', href: '/admin/quests' },
    !publisher && editor && { label: '편집 중인 코스 초안', count: count.drafts, unit: '개', href: '/admin/quests' },
    publisher && { label: '완주할 수 없는 코스', count: counted.outdated, unit: '개', href: '/admin/quests' },
    place && { label: '최근 30일 참가자가 건너뛴 장소', count: counted.skipped, unit: '곳', href: '/admin/outcomes' },
    place && { label: '새 판본에 없는 공개 장소', count: counted.missing, unit: '곳', href: '/admin/sources' },
    place && { label: '오늘 참가자 화면 오류', count: count.failures, unit: '건', href: '/admin/failures' },
  ]
  const open = tasks.filter((task): task is OperatorTask => Boolean(task))
  return [...open.filter(task => task.count > 0), ...open.filter(task => task.count === 0)]
}

export interface OperatorFigure { label: string; today: number; week: number }

/** Midnight in Korea today, and six days before it. */
function seoulDays(now = Date.now()) {
  const seoul = new Date(now + 9 * 3_600_000)
  const today = Date.UTC(seoul.getUTCFullYear(), seoul.getUTCMonth(), seoul.getUTCDate()) - 9 * 3_600_000
  return [new Date(today), new Date(today - 6 * 86_400_000)]
}

/** Today and the last seven days, both from midnight in Korea. Automatic approvals count as approvals. A course counts once
 * for each participant when its last place is found, with one skipped place allowed as on the participant's record. */
export async function operatorFigures() {
  const [today, week] = seoulDays()
  const { rows } = await db().query<OperatorFigure>(
    `WITH recent AS (
       SELECT DISTINCT issue.participation_id FROM quest_issues issue
       JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.status = 'approved'
       WHERE issue.state = 'approved' AND photo.accepted_at >= $2
     ), finished AS (
       SELECT issue.participation_id, issue.quest_identity_id, max(photo.accepted_at) AS at
       FROM quest_issues issue JOIN quest_submissions photo ON photo.issue_id = issue.issue_id AND photo.status = 'approved'
       WHERE issue.state = 'approved' AND issue.participation_id IN (SELECT participation_id FROM recent) GROUP BY 1, 2
     ), passed AS (
       SELECT DISTINCT participation_id, quest_identity_id FROM quest_issues
       WHERE state = 'skipped' AND participation_id IN (SELECT participation_id FROM recent)
     ), courses AS (
       SELECT max(finished.at) AS at, count(finished.at) + least(count(passed.quest_identity_id), 1) AS done, count(*) AS missions
       FROM recent JOIN program_participations participant USING (participation_id)
       JOIN course_runs run USING (program_id) JOIN course_slots slot USING (run_id) JOIN quest_definitions listed USING (definition_id)
       LEFT JOIN finished ON finished.participation_id = recent.participation_id AND finished.quest_identity_id = listed.quest_identity_id
       LEFT JOIN passed ON passed.participation_id = recent.participation_id AND passed.quest_identity_id = listed.quest_identity_id
       GROUP BY recent.participation_id, run.run_id
     ), events (rank, at) AS (
       SELECT 1, started_at FROM quest_issues WHERE started_at >= $2
       UNION ALL SELECT 2, accepted_at FROM quest_submissions WHERE accepted_at >= $2
       UNION ALL SELECT 3, reviewed_at FROM quest_reviews WHERE decision = 'approved' AND reviewed_at >= $2
       UNION ALL SELECT 4, reviewed_at FROM quest_reviews WHERE decision = 'needs_resubmission' AND reviewed_at >= $2
       UNION ALL SELECT 5, deadline_at FROM quest_issues WHERE state = 'expired' AND deadline_at >= $2 AND deadline_at <= statement_timestamp()
       UNION ALL SELECT 6, at FROM courses WHERE done >= missions AND at >= $2
       UNION ALL SELECT 7, accepted_at FROM quest_submissions WHERE submitted_via <> 'game' AND accepted_at >= $2
       UNION ALL SELECT 8, accepted_at FROM quest_submissions WHERE submitted_via <> 'game' AND status = 'pending' AND accepted_at >= $2
     )
     SELECT listed.label, count(events.at) FILTER (WHERE events.at >= $1)::integer AS today, count(events.at)::integer AS week
     FROM (VALUES (1, '미션 발급'), (2, '사진 접수'), (3, '승인'), (4, '재촬영 요청'), (5, '시간 초과'), (6, '코스 완주'), (7, 'AI 앱 사진 접수'), (8, 'AI 앱 제출 심사 대기')) AS listed (rank, label)
     LEFT JOIN events USING (rank) GROUP BY listed.rank, listed.label ORDER BY listed.rank`, [today, week])
  return rows
}
