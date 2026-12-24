import type { BuildingSettings } from './contract.mjs';

export interface BuildingDb { query(sql: string, params?: unknown[]): Promise<{ rows: any[] }> }
export interface BuildingFiles {
  create(path: string, bytes: Buffer, type: string): Promise<boolean>;
  read(path: string): Promise<Buffer | undefined>;
  replace(path: string, bytes: Buffer, type: string): Promise<void>;
}
export interface PublishResult { revision: number; attempt: number; changed: Record<string, { hash: string | null; overrides: number; buildings: number }> }

export const MAX_TILE_BYTES: number;
export const MAX_CURRENT_BYTES: number;
export function packJson(value: unknown): { raw: Buffer; hash: string; gz: Buffer };
export function writeAutoTile(input: { store: BuildingFiles; city: string; tile: string; buildings: Record<string, BuildingSettings>; inputs?: Record<string, unknown> }): Promise<string>;
export function writeModel(input: { store: BuildingFiles; city: string; model: unknown }): Promise<string>;
export function publishBuildings(input: { db: BuildingDb; store: BuildingFiles; city: string; actor: string; origin?: 'pipeline' | 'operator'; tiles: string[] | Record<string, string | null> }): Promise<PublishResult>;
export function rollbackBuildings(input: { db: BuildingDb; store: BuildingFiles; city: string; actor: string; revision: number }): Promise<{ revision: number; attempt: number }>;
export function editsOf(city: string, current?: { revision: number; edits?: Record<string, string> }): { v: 1; city: string; revision: number; edits: Record<string, string> };
