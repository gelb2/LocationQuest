import type { Stop } from './contract.mjs'

export function far(from: number[], to: number[]): number
export function isPoint(value: unknown): boolean
export function walkError(from: Stop, to: Stop): string | undefined
