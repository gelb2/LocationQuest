import type { defaults as repository } from './contract.mjs'

export type Tongue = 'en' | 'ja' | 'de'
export type Tier = 'CORE' | 'PASS_THROUGH' | 'TRANSIT'
export type Words = Partial<Record<Tongue, string>>
export interface OwnPlace { id: string; name: string; words?: Words; tier: Tier; coords?: { lat: number; lng: number }; radiusM: number; scanSec?: number; roadM?: number }
export interface OwnCourse { id: string; name: string; words?: Words; shown: boolean; stops: string[] }
export type PlanId = 'short' | 'middle' | 'long'
export interface ArgosCourse extends Omit<typeof repository, 'plans'> {
  plans: Record<PlanId, string[]>; places: OwnPlace[]; courses: OwnCourse[]; hidden: string[]
  /** 새 장소를 지나는 코스마다 을지로3가에서 차례로 이은 구간의 미터. */
  legs: Record<string, number[]>
}
export interface OpenCourse { id: string; name: string; words?: Words; stops: string[] }
export interface CourseError { field: string; message: string }

export const limits: { seconds: number[]; stops: number[]; kinds: number[]; slots: number[]; health: number[]; waves: number; name: number; courses: number; places: number; radiusM: number[]; scanSec: number[]; roadGap: number; legM: number; bytes: number }
export const tongues: Tongue[]
export const tiers: Tier[]
export const scanSec: number
export const planLabel: Record<PlanId, string>
export const placeNames: Record<string, string>
export const defaults: ArgosCourse
export const fixed: { start: string; scan: string; next: string; final: string }
export const placeIds: string[]
export const planIds: PlanId[]

export function isOwn(id: unknown): id is string
export function ownIn(stops: string[]): boolean
export function blankCourse(id: string): OwnCourse
export function blankPlace(id: string): OwnPlace
export function roadError(place: { radiusM: number; roadM?: number }): string | undefined
export function stopsError(stops: unknown, known?: string[]): string | undefined
export function legsError(stops: string[], legs: unknown, places?: OwnPlace[]): string | undefined
export function openCourses(course: Pick<ArgosCourse, 'plans' | 'hidden' | 'courses'>): OpenCourse[]
export function everyCourse(course: Pick<ArgosCourse, 'plans' | 'courses'>): OpenCourse[]
export function courseErrors(course: unknown): CourseError[]
export function storedCourse(course: ArgosCourse): object
export function courseFrom(content?: unknown): ArgosCourse
export function withoutCourses(course: ArgosCourse, ids: string[]): ArgosCourse
export function placeSlot(id: string): string
export function placeSituation(id: string): string
