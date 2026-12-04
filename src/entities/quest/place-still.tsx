import { placeStills } from './place-stills'

/** The place as it looks in the 3D map. Places without a still show the river. */
export function PlaceStill({ place }: { place?: string }) {
  const file = (place && placeStills[place]) || 'gyeongan'
  return <img className="still" src={'/places/' + file + '.webp'} width={960} height={520} alt="" />
}
