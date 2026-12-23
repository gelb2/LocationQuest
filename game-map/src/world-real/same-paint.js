// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
// 조각마다 새로 만드는 재질 가운데 값이 모두 같은 것. 재질이 바뀔 때마다 브라우저가 설정값 전체를 다시 보낸다.
const names = new Set(['Building trims', 'Shop trims', 'Shop glass', 'Building parts', 'Signal light', 'Street posts', 'Car paint', 'Roof skyline', 'Timber halls']);
const skip = new Set(['uuid', 'version', 'userData', 'defaultAttributeValues', 'onBeforeCompile', 'customProgramCacheKey', 'onBeforeRender', '_listeners']);
const text = value => value?.isColor ? value.getHexString() : value?.isTexture ? value.uuid : value?.toArray ? value.toArray().join() : typeof value === 'object' && value ? JSON.stringify(value) : String(value);

/** 두 재질이 같은 화면을 그리는지 견주는 글자열. 셰이더를 고친 내용은 `customProgramCacheKey` 에 있다. */
export const paintKey = material => Object.keys(material).filter(key => !skip.has(key)).sort().map(key => key + '=' + text(material[key])).join(';') + '|' + material.customProgramCacheKey();

/** 조각이 지도에 붙을 때 같은 재질이 이미 있으면 그것을 쓴다. `own` 은 조각이 떠나도 재질을 남긴다. */
export function samePaint(own) {
  const paints = new Map(), shared = new WeakSet();
  return group => group.traverse(mesh => {
    const { material } = mesh;
    if (!material || Array.isArray(material) || shared.has(material) || !names.has(material.name) && !names.has(mesh.name)) return;
    const key = paintKey(material), first = paints.get(key);
    if (!first) { paints.set(key, material); shared.add(material); own(material); return; }
    // 밤 불빛은 조각이 자기 재질의 이 값을 바꾼다. 같은 값을 가리키게 한다.
    if (material.userData.dusk) material.userData.dusk = first.userData.dusk;
    mesh.material = first;
  });
}
