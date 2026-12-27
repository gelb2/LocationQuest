import type { OwnPlace } from '../argos-course/own.mjs'

export type CopyPlace = Pick<OwnPlace, 'id' | 'name' | 'tier'>
export function knowPlaces(places: CopyPlace[]): void
