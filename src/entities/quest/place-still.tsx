const stills: Record<string, string> = {
  '광주종합터미널': 'way-1422442486',
  '경안동우체국': 'way-753058974',
  '경안동 행정복지센터': 'way-753058972',
  '경기도립광주도서관': 'node-7044310526',
  '현충탑': 'node-7036478438',
  '파발교 버스정류장': 'node-8735609790',
  '송정교북단 버스정류장': 'node-8735609794',
  '청석공원': 'relation-16214116',
}

/** The place as it looks in the 3D map. Places without a still show the river. */
export function PlaceStill({ place }: { place?: string }) {
  const file = (place && stills[place]) || 'gyeongan'
  return <img className="still" src={'/places/' + file + '.webp'} width={960} height={520} alt="" />
}
