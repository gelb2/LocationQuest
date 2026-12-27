import type { Spot } from './distance'
import { spotStills } from './spot-stills'
import { spotStillsBefore } from './spot-stills-before'
import { placeMaps } from './place-maps'
import { placeStills } from './place-stills'

function picture(place = '', spot?: Spot) {
  const key = spot && spot.latitude.toFixed(6) + ',' + spot.longitude.toFixed(6) + '/' + place
  return (key && (spotStills[key] ?? spotStillsBefore[key])) || placeStills[place]
}

export function stillFile(place = '', spot?: Spot) {
  const file = picture(place, spot)
  return (file ? '/places/' + file : placeMaps[place] ? '/maps/' + placeMaps[place][0] : '/places/gyeongan') + '.webp'
}

export const hasStill = (place: string, spot?: Spot) => Boolean(picture(place, spot))

/** The place as it looks in the 3D map, or on the street map where the 3D map does not reach. */
export function PlaceStill({ place, spot }: { place?: string; spot?: Spot }) {
  return <img className={picture(place, spot) ? 'still' : 'still pixels'} src={stillFile(place, spot)} width={960} height={520} alt="" />
}

/** The participant's own photo once it has been checked, otherwise the still. */
export function FoundPhoto({ place, photoId, small, spot }: { place: string; spot?: Spot; photoId: string | null; small?: boolean }) {
  // The small one is a thumbnail inside a link named by the place.
  return photoId ? <img className="still" src={'/api/evidence/' + photoId + '/preview' + (small ? '?size=small' : '')} alt={small ? '' : place + '에서 찍은 사진'} loading="lazy" /> : <PlaceStill place={place} spot={spot} />
}
