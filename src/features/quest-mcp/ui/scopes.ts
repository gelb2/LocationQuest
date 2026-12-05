/** What each MCP permission lets an AI app do, in the participant's words. */
export const scopeNames: Record<string, string> = { 'quest:read': '진행 중인 미션의 장소·지시·촬영 지점 읽기' }
export const scopeName = (scope: string) => scope.split(' ').map(one => scopeNames[one] ?? one).join(', ')
