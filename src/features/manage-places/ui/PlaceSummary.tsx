import { placeTime, type PlaceDetails } from '../contract'
import { dongAt } from '../dong'

/** A place as reported or published. The area is the dong the first entrance lies in, not the course area code. */
export function PlaceSummary({ details }: { details: PlaceDetails }) {
  const [first] = details.entrances
  const dong = first && dongAt(first.latitude, first.longitude)
  return <>
    <p><strong>{details.name}</strong> · {details.kind}<br />{details.address} · {dong ? '광주시 ' + dong : first ? '광주시 밖' : '위치 없음'}</p>
    <ul>{details.entrances.map((entrance, index) => <li key={index}>
      {entrance.label} · {entrance.latitude}, {entrance.longitude}
    </li>)}</ul>
    {Boolean(details.items?.length) && <ul>{details.items?.map((item, index) => <li key={index}>
      {item.name} · {item.unit}당 {item.priceKrw.toLocaleString('ko-KR')}원 · {placeTime(item.validUntil).replace('T', ' ')}까지
    </li>)}</ul>}
    <p>출처 {details.source.provider} · {details.source.reuseScope}</p>
  </>
}
