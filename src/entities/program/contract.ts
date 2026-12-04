export interface ProgramOption {
  id: string
  name: string | null
  participantCount: number
}

export function programLabel(program: ProgramOption) {
  return program.name ?? '프로그램 ' + program.id.slice(0, 8)
}
