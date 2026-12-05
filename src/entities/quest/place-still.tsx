import { placeMaps } from './place-maps'
import { placeStills } from './place-stills'

export function stillFile(place = '') {
  return (placeStills[place] ? '/places/' + placeStills[place] : placeMaps[place] ? '/maps/' + placeMaps[place][0] : '/places/gyeongan') + '.webp'
}

export const hasStill = (place: string) => place in placeStills

/** The place as it looks in the 3D map, or on the street map where the 3D map does not reach. */
export function PlaceStill({ place }: { place?: string }) {
  return <img className={placeStills[place ?? ''] ? 'still' : 'still pixels'} src={stillFile(place)} width={960} height={520} alt="" />
}

/** The participant's own photo once it has been checked, otherwise the still. */
export function FoundPhoto({ place, photoId, small }: { place: string; photoId: string | null; small?: boolean }) {
  // The small one is a thumbnail inside a link named by the place.
  return photoId ? <img className="still" src={'/api/evidence/' + photoId + '/preview' + (small ? '?size=small' : '')} alt={small ? '' : place + '에서 찍은 사진'} loading="lazy" /> : <PlaceStill place={place} />
}
