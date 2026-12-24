export type Lang = 'ko' | 'en' | 'ja' | 'de'
export type Genre = 'news' | 'unit' | 'place'
export type Status = 'pending' | 'approved'
export type Source = 'original' | 'generated'
export interface Said { channel?: string; text?: string; glitch?: string }
export type NumberField = 'atSec' | 'seconds' | 'weight' | 'priority' | 'gap'
export interface CopyItem {
  genre: Genre | null; situation: string | null; atSec: number | null; text: Partial<Record<Lang, Said>>
  seconds: number | null; weight: number | null; priority: number | null; gap: number | null; once: boolean | null
  countries: string[] | null; enabled: boolean; deleted: boolean; source: Source
}
export interface Fallback { id: string; situation: string; atSec?: number; genre?: Genre; source?: Source; countries?: string[]; text: Record<Lang, Said> }
export type Content = Record<string, unknown>
export interface Situation {
  key: string; label: string; mode: 'timed' | 'queue' | 'pool'; group: string; genre: Genre; once: boolean; addable: boolean; priority?: number; gap?: number; needsCountry?: boolean
}
export type UploadRow = Record<string, unknown>
export const languages: Lang[]
export const languageLabel: Record<Lang, string>
export const genreLabel: Record<Genre, string>
export const sourceLabel: Record<Source, string>
export const statusLabel: Record<Status, string>
export const countryLabel: Record<string, string>
export const situations: Situation[]
export function situationOf(key: string | null | undefined): Situation | undefined
export function lacksCountry(item: Pick<CopyItem, 'situation' | 'countries'>): boolean
export const fits: { ticker: Record<Lang, number>; log: Record<Lang, number>; title: Record<Lang, number>; name: number }
export function tooLong(text: string, most: number): string | undefined
export const limits: { channel: number; text: number; glitch: number; rows: number; uploadBytes: number; total: number }
export const numberFields: Record<NumberField, [number, number, boolean]>
export const numberLabel: Record<NumberField, string>
export const newItemId: RegExp
export const itemId: RegExp
export function fullItem(fallback: Fallback | undefined, content?: Content): CopyItem
export function applyRow(current: CopyItem, row: UploadRow, fallback: Fallback | undefined): { item: CopyItem; errors: string[] }
export function storedContent(item: CopyItem, fallback: Fallback | undefined): Content
export function switchedVersions(latest: { status: Status; content: Content } | undefined, approved: Content | undefined, enabled: boolean, fallback: Fallback | undefined): { status: Status; content: Content }[]
export function switchedVersions<Item extends { enabled: boolean }, Base>(latest: { status: Status; content: Content } | undefined, approved: Content | undefined, enabled: boolean, fallback: Base | undefined,
  form: { full(fallback: Base | undefined, content?: Content): Item; stored(item: Item, fallback: Base | undefined): Content }): { status: Status; content: Content }[]
export function publishedEntry(id: string, content: Content, fallback: Fallback | undefined): Record<string, unknown> | null
export function uploadRow(id: string, item: CopyItem, status: Status): UploadRow
export const csvColumns: string[]
export function toCsv(rows: UploadRow[]): string
export function parseUpload(source: string, format: string, fromCsv?: (text: string) => UploadRow[]): UploadRow[]
export function csvLines(columns: string[], lines: unknown[][]): string
export function csvRows(text: string, known: string[]): { columns: string[]; lines: string[][] }
export function isObject(value: unknown): value is Record<string, unknown>
export function boolean(value: unknown): boolean | undefined
