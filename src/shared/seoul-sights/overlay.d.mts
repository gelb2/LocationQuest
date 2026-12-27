export type SightGroup = 'events' | 'places'
export type Words = Partial<Record<string, string>>
/** 지도가 읽는 항목 하나. 칸은 /seoul-events/map.json과 같다. */
export interface SightEntry {
  id: string; kind?: string; at: [number, number]; link?: string | Words; hours?: string | Words
  title?: Words; place?: Words; start?: string; end?: string; fee?: number[] | null
  name?: Words; closed?: Words
}
export interface SightBook { received?: string; events: SightEntry[]; places: SightEntry[]; old?: boolean }
export const shapes: Record<SightGroup, Record<string, (value: unknown) => boolean>>
export const nameField: Record<SightGroup, 'title' | 'name'>
export function wordsOf(said: unknown): Words
export function laidOver(group: SightGroup, entry: Partial<SightEntry>, set?: Record<string, unknown>): SightEntry | undefined
export function withOverlay<Book extends SightBook>(book: Book, content: unknown): Book
