import { templateLabel, type DraftMission, type EditorialPlace } from '../contract'

export function MissionFields({ mission, places, number, onChange, onRemove, onMove }: { mission: DraftMission;
  places: EditorialPlace[]; number: number; onChange: (mission: DraftMission) => void; onRemove: () => void
  /** Undefined at the end the mission cannot pass. */
  onMove: { up?: () => void; down?: () => void } }) {
  const place = places.find(option => option.id === mission.placeId && option.versionId === mission.placeVersionId)
  const item = place?.items.find(option => option.id === mission.itemId && option.observationId === mission.observationId)
  const feature = place?.features.find(option => option.id === mission.featureId)
  return <fieldset className="mission-fields">
    <legend>{mission.origin === 'rule' ? `미션 ${number} · 규칙 후보` : `미션 ${number}`}</legend>
    {mission.kind === 'feature' ? <p>{place ? `${place.name} · ${templateLabel[mission.templateId ?? ''] ?? mission.templateId} · ${feature?.value ?? '없는 특징'}`
      : '정보가 바뀐 장소입니다. 미션 후보를 다시 고르세요.'}</p> : <label>공개 장소<select value={place?.versionId ?? ''} required onChange={event => {
      const selected = places.find(option => option.versionId === event.target.value)
      onChange({ ...mission, placeId: selected?.id ?? '', placeVersionId: selected?.versionId ?? '',
        entranceId: selected?.entrances.length === 1 ? selected.entrances[0].id : '',
        itemId: undefined, observationId: undefined })
    }}>
      <option value="">{mission.placeId && !place ? '정보가 바뀐 장소입니다. 다시 고르세요.' : '장소 선택'}</option>
      {places.map(option => <option key={option.versionId} value={option.versionId}>{option.name}</option>)}
    </select></label>}
    <label>검수 입구<select value={place?.entrances.some(option => option.id === mission.entranceId) ? mission.entranceId : ''}
      required onChange={event => onChange({ ...mission, entranceId: event.target.value })}>
      <option value="">입구 선택</option>
      {place?.entrances.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
    </select></label>
    {mission.kind !== 'feature' && <label>사진 조건<select value={mission.kind} onChange={event => onChange({ ...mission,
      kind: event.target.value === 'product-price' ? 'product-price' : 'entrance-sign', itemId: undefined, observationId: undefined })}>
      <option value="entrance-sign">입구 표지나 보이는 것</option><option value="product-price">상품과 가격표</option>
    </select></label>}
    {mission.kind === 'product-price' && <label>상품과 현재 가격<select value={item?.observationId ?? ''} required onChange={event => {
      const selected = place?.items.find(option => option.observationId === event.target.value)
      onChange({ ...mission, itemId: selected?.id, observationId: selected?.observationId })
    }}>
      <option value="">가격 관측 선택</option>
      {place?.items.map(option => <option key={option.observationId} value={option.observationId}>
        {option.name} · {option.unit}당 {option.priceKrw.toLocaleString('ko-KR')}원
      </option>)}
    </select></label>}
    <label>제한 시간(분)<input type="number" min={1} max={1440} value={mission.durationSeconds ? Math.ceil(mission.durationSeconds / 60) : ''} required
      onChange={event => onChange({ ...mission, durationSeconds: Number(event.target.value) * 60 })} /></label>
    <div className="operator-actions">
      <button className="secondary" type="button" disabled={!onMove.up} onClick={onMove.up}>위로</button>
      <button className="secondary" type="button" disabled={!onMove.down} onClick={onMove.down}>아래로</button>
      <button className="secondary" type="button" onClick={onRemove}>미션 삭제</button>
    </div>
  </fieldset>
}
