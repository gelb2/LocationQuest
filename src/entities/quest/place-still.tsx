import { placeStills } from './place-stills'

/** The place as it looks in the 3D map. Places without a still show the river. */
export function PlaceStill({ place }: { place?: string }) {
  const file = (place && placeStills[place]) || 'gyeongan'
  return <img className="still" src={'/places/' + file + '.webp'} width={960} height={520} alt="" />
}

/** The participant's own photo once it has been checked, otherwise the still. */
export function FoundPhoto({ place, photoId }: { place: string; photoId: string | null }) {
  return photoId ? <img className="still" src={'/api/evidence/' + photoId + '/preview'} alt={place + '에서 찍은 사진'} loading="lazy" /> : <PlaceStill place={place} />
}
