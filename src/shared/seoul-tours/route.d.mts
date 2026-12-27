import type { Spot, Stop, TourError, TourList, Walk } from './contract.mjs'

export interface TourPlaces { id: string; stops: Spot[] }
export function routeOf(id: string, names: string[]): Stop[]
export function builtWalk(from: Spot, to: Spot): Walk | undefined
export function tourPlaces(): TourPlaces[]
export function savedErrors(list: unknown): TourError[]
export function savedTours(list: TourList): TourList
export function publicTours(list: TourList): TourList
