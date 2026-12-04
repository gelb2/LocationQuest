import { placeMaps } from './place-maps'
import { placeStills } from './place-stills'

/** The place as it looks in the 3D map, or on the street map where the 3D map does not reach. */
export function PlaceStill({ place = '' }: { place?: string }) {
  const file = placeStills[place] ? '/places/' + placeStills[place] : placeMaps[place] ? '/maps/' + placeMaps[place] : '/places/gyeongan'
  return <img className="still" src={file + '.webp'} width={960} height={520} alt="" />
}

/** The participant's own photo once it has been checked, otherwise the still. */
export function FoundPhoto({ place, photoId }: { place: string; photoId: string | null }) {
  return photoId ? <img className="still" src={'/api/evidence/' + photoId + '/preview'} alt={place + '에서 찍은 사진'} loading="lazy" /> : <PlaceStill place={place} />
}
