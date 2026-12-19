export interface FacadePreset { readonly index: number; readonly name: string; readonly finish: string; readonly window: string; readonly color: string; readonly trim: string; readonly frame: string }
export const FINISHES: readonly string[];
export const WINDOWS: readonly string[];
export const ENTRANCE_TYPES: readonly string[];
export const ROOF_SHAPES: readonly string[];
export const ROOF_MATERIALS: readonly string[];
export const ROOF_PROPS: readonly string[];
export const SIGN_FACES: readonly string[];
export const TRIM_LEVELS: readonly string[];
export const FACADE_PRESETS: readonly FacadePreset[];
export const FACADE_PRESET_NAMES: readonly string[];
export function facadePreset(name: string): FacadePreset | null;
