import type { SightEntry, SightGroup } from './overlay.mjs'

export type Tongue = 'ko' | 'en' | 'ja' | 'de'
export interface SightRow { id: string; own?: true; hidden?: true; set: Record<string, unknown> }
export type SightList = Record<SightGroup, SightRow[]>
export interface SightError { field: string; message: string }
export const tongues: Tongue[]
export const groups: SightGroup[]
export const kinds: Record<SightGroup, string[]>
export const limits: Record<'name' | 'place' | 'hours' | 'guide' | 'link' | 'bytes', number>
export const seoul: [number, number][]
export const ownId: RegExp
export function rowErrors(group: SightGroup, row: SightRow, entry?: SightEntry): SightError[]
export function storedBytes(content: unknown): number
export function sightErrors(content: unknown): SightError[]
export function sightsFrom(content: unknown): SightList
export function tidy<Value>(value: Value): Value
