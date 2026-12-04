import { placeTime, type PlaceDetails } from '../contract'

export function PlaceSummary({ details }: { details: PlaceDetails }) {
  return <>
    <p><strong>{details.name}</strong> · {details.kind}<br />{details.address} · 지역 코드 {details.areaCode}</p>
    <ul>{details.entrances.map((entrance, index) => <li key={index}>
      {entrance.label} · {entrance.latitude}, {entrance.longitude}
    </li>)}</ul>
    {Boolean(details.items?.length) && <ul>{details.items?.map((item, index) => <li key={index}>
      {item.name} · {item.unit}당 {item.priceKrw.toLocaleString('ko-KR')}원 · {placeTime(item.validUntil).replace('T', ' ')}까지
    </li>)}</ul>}
    <p>출처 {details.source.provider} · {details.source.reuseScope}</p>
  </>
}
