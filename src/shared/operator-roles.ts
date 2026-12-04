export const operatorRoles = ['quest_editor', 'quest_publisher', 'place_admin', 'quest_reviewer', 'super_admin'] as const

export type OperatorRole = typeof operatorRoles[number]

export const operatorRoleLabel: Record<OperatorRole, string> = {
  quest_editor: '퀘스트 편집자',
  quest_publisher: '퀘스트 게시자',
  place_admin: '장소 관리자',
  quest_reviewer: '사진 심사자',
  super_admin: '최고관리자',
}

export function isOperatorRole(value: unknown): value is OperatorRole {
  return operatorRoles.some(role => role === value)
}
