export { BuildingsHome } from './ui/BuildingsHome'
export { BuildingEditor } from './ui/BuildingEditor'

/** The building key of a tile's `sourceId`: gis_buildings/<14 digits>, osm/way/<n>, osm/relation/<n>. */
export const buildingKey = /^(?:gis_buildings\/\d{14}|osm\/(?:way|relation)\/\d{1,15})$/u
