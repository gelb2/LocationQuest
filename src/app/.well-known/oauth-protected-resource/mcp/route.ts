import { labForRequest, questReadScope } from '@/features/quest-mcp/web.server'
import { errorResponse, json } from '@/shared/http/response'

export const runtime = 'nodejs'

export function GET(request: Request) {
  try {
    const config = labForRequest(request)
    return json({
      resource: config.resource, authorization_servers: [config.issuer],
      scopes_supported: [questReadScope], bearer_methods_supported: ['header'],
      resource_name: 'LocationQuest',
    })
  } catch (error) {
    return errorResponse(error)
  }
}
