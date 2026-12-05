import { programReport, recordReportDownload, reportCsv, reportPeriod } from '@/features/manage-operations/web.server'
import { errorResponse, HttpError, json } from '@/shared/http/response'
import { readOperatorRoles, requireOperatorActor } from '@/shared/server/auth'

export const runtime = 'nodejs'

/** The program report as JSON, or as CSV with `format=csv`. [프로그램 운영 보고서](../../../../../../OPERATOR-SECURITY-CANON.md#프로그램-운영-보고서) */
export async function GET(request: Request) {
  try {
    const actor = await requireOperatorActor()
    const roles = await readOperatorRoles(actor.accountId)
    if (!roles.includes('quest_publisher') && !roles.includes('super_admin')) throw new HttpError(403, 'REPORT_OPERATOR_REQUIRED')
    const query = new URL(request.url).searchParams
    const report = await programReport(reportPeriod({ program: query.get('programId'), from: query.get('from'), to: query.get('to') }))
    if (query.get('format') !== 'csv') return json(report)
    await recordReportDownload(actor.accountId, request, report)
    return new Response(reportCsv(report, new Date()), { headers: {
      'Content-Type': 'text/csv; charset=utf-8', 'Cache-Control': 'private, no-store',
      'Content-Disposition': `attachment; filename="program-report-${report.from}-${report.to}.csv"`,
    } })
  } catch (error) {
    return errorResponse(error)
  }
}
