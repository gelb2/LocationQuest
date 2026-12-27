import type { Content, Lang, Status, UploadRow } from './contract.mjs'
export type Kind = 'line' | 'own' | 'talk' | 'user' | 'sys' | 'self' | 'other' | 'radio'
export type Shape = 'record' | 'chat' | 'lines' | 'line' | 'sentence' | 'radio' | 'call' | 'name'
export type Words = Partial<Record<Lang, string>>
export interface Block { kind: Kind; text: Words; label?: Words }
export interface TalkItem { slot: string | null; blocks: Block[]; order: number | null; enabled: boolean; deleted: boolean }
export interface TalkFallback { id: string; slot: string; order?: number; blocks: Block[] }
/** `mode` 가 'one' 이 아닌 자리에 새 문구를 더한다. `situation` 은 함께 나오는 티커의 상황이다. */
export interface Slot {
  key: string; label: string; group: string; when: string; where: 'bubble' | 'log' | 'radio' | 'panel' | 'name'; shape: Shape
  mode: 'one' | 'any' | 'order' | 'pool' | 'list'; fixed?: boolean; whole?: boolean; situation?: string; tokens: string[]; required: string[]
}
export interface Page { title: string; who: string; rows: { text: string; own: boolean; who?: string }[] }
export const slots: Slot[]
/** 문구 번호마다 함께 나오는 티커의 상황. 자리 전체의 짝은 Slot 의 situation 이다. */
export const pairs: Record<string, string>
export const names: Record<'user' | 'sys' | 'log', Record<Lang, string>>
export function slotOf(key: string | null | undefined): Slot | undefined
export function replaceSlots(before: Slot[], after: Slot[]): void
export const kindLabel: Record<Kind, string>
export const shapes: Record<Shape, Kind[]>
export function single(shape: Shape): boolean
export const labelled: Partial<Record<Kind, string>>
export const talkLimits: { text: number; label: number; blocks: number; pages: number; rows: number; bytes: number; order: number }
export const newTalkId: RegExp
export function lineRoom(slot: Slot, kind: Kind, text: string, lang: Lang): number | undefined
export function fullTalk(fallback: TalkFallback | undefined, content?: Content): TalkItem
export function applyTalk(current: TalkItem, row: UploadRow, fallback: TalkFallback | undefined): { item: TalkItem; errors: string[] }
export function storedTalk(item: TalkItem, fallback: TalkFallback | undefined): Content
export function publishedTalk(id: string, content: Content, fallback: TalkFallback | undefined): Record<string, unknown> | null
export function talkRow(id: string, item: TalkItem, status: Status): UploadRow
export const talkColumns: string[]
export function talkCsv(rows: UploadRow[]): string
export function talksFromCsv(text: string): UploadRow[]
export function talkPages(blocks: Block[], lang: Lang, options?: { whole?: boolean; phone?: boolean; alone?: boolean; bare?: boolean }): Page[]
export const tickerRows: number
export function tickerPages(text: string, lineOf: (index: number) => number): string[]
