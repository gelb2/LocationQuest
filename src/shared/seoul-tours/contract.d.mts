export type Tongue = 'en' | 'ja' | 'de'
export interface Walk { path: number[][]; metres: number }
/** `at` is [latitude, longitude]. */
export interface Spot { name: string; at: number[] }
export interface Stop extends Spot, Partial<Walk> { words?: Partial<Record<Tongue, string>> }
export type TourWords = Partial<Record<Tongue, { title?: string; intro?: string }>>
/** `stops` holds names while a course of the repository uses only its own places. */
export interface Tour { id: string; title: string; intro: string; words?: TourWords; shown: boolean; from: string; until: string; by?: string; stops: string[] | Stop[] }
export interface TourList { tours: Tour[]; removed?: string[] }
export interface TourError { field: string; message: string }
export type BuiltWalk = (from: Stop, to: Stop) => unknown

export const tours: { id: string; title: string; by: string; stops: string[] }[]
export const limits: Record<'title' | 'intro' | 'name' | 'by' | 'stops' | 'tours' | 'bytes', number>
export const tongues: Tongue[]
export const defaults: TourList
export function isOwn(id: unknown): boolean
export function blankTour(id: string): Tour
export function inOrder(tour: { id: string; stops: string[] | Stop[] }): boolean
export function storedBytes(content: unknown): number
export function tourErrors(content: unknown, built?: BuiltWalk): TourError[]
export function storedTours(content: TourList, built?: BuiltWalk): TourList
export function toursFrom(content: unknown): TourList
export function openOn(tour: { shown: boolean; from: string; until: string }, day: string): boolean
