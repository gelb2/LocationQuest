export interface BuildingFacts { floors?: number | null; heightM?: number | null; outline?: Array<[number, number]> | null; roofRiseM?: number | null }
export interface BuildingFacadeBase { finish?: string | null; heightM?: number | null; color?: string | null }
export interface BuildingFacadeLevel { from: number; to: number; preset?: string | null; finish?: string | null; window?: string | null; color?: string | null }
export interface BuildingFacade {
  preset?: string | null; finish?: string | null; color?: string | null; trim?: string | null; frame?: string | null;
  window?: string | null; bay?: number | null; tone?: number | null; wear?: number | null; dirt?: number | null;
  front?: number | null; rear?: 'same' | 'blank' | null; base?: BuildingFacadeBase | null; levels?: BuildingFacadeLevel[] | null;
}
export interface BuildingDoor { type?: string | null; wall?: number | null; at?: number | null; steps?: number | null }
export interface BuildingEntrance extends BuildingDoor { canopy?: boolean | null; more?: BuildingDoor[] | null }
export interface BuildingRoof {
  shape?: string | null; material?: string | null; color?: string | null; axis?: number | null; parapetM?: number | null; props?: string[] | null;
}
export interface BuildingTrims {
  sill?: 'auto' | number | null; hood?: 'auto' | number | null; guard?: 'auto' | number | null; rail?: 'auto' | number | null;
  unit?: 'auto' | number | null; pipe?: 'auto' | number | null; band?: 'auto' | number | null; fin?: 'auto' | number | null;
  cornice?: boolean | null; balcony?: boolean | null; columns?: number | null;
}
export interface BuildingSign {
  text: string; face: 'front' | 'left' | 'right' | 'rear'; along: number; y: number; size: [number, number];
  ink: string; board: string | null; vertical: boolean;
}
export interface BuildingSettings {
  v: 1;
  facts?: BuildingFacts; facade?: BuildingFacade; entrance?: BuildingEntrance; roof?: BuildingRoof; trims?: BuildingTrims;
  signs?: BuildingSign[] | null; civic?: 'auto' | 'none' | null; model?: { id: string } | null;
}
export interface SettingsError { path: string; code: 'type' | 'unknown' | 'range' | 'point' | 'open' | 'order' | 'overlap' | 'size' | 'version' }
export interface SettingsCheck { ok: boolean; errors: SettingsError[] }
export interface BuildingKeyParts { source: string; id: string }

export const SETTINGS_VERSION: 1;
export const MAX_SETTINGS_BYTES: number;
export const MAX_FLOORS: number;
export const MAX_HEIGHT_M: number;
export function isBuildingKey(value: unknown): value is string;
export function parseBuildingKey(value: unknown): BuildingKeyParts | null;
export function checkSettings(settings: unknown): SettingsCheck;
export function assertSettings(settings: unknown): BuildingSettings;
export function normalizeSettings(settings: BuildingSettings): BuildingSettings;
export function canonicalJson(value: unknown): string;
export function mergeSettings(auto: BuildingSettings | undefined, override?: Partial<BuildingSettings> | null): BuildingSettings;
