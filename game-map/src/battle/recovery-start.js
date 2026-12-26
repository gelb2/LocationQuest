// 정본: [뒤로 내렸다 돌아올 때](../../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
/**
 * 전투를 이어 열 자리. 지도가 15초마다와 화면을 내릴 때 읽어 적는다(explorer.js).
 * 스캔·격파·주행·기록·게이지를 여기서 함께 적어 자리와 같은 순간의 값으로 맞춘다.
 * 싸우던 적(`foes`), 보내다 만 무리(`waves`), 무너진 건물(`ruins`)은 앞 판의 저장에는 없다. 없으면 그 웨이브를 처음부터 연다.
 */
export function recoveryStart({ escort, field, tank, argos, navigation, debrief }) {
  argos.checkpoint();
  return { escort, at: [tank.position.x, tank.position.z], y: tank.position.y, yaw: tank.rotation.y, wave: field.waves.number,
    waves: field.waves.checkpoint?.(field.clock), foes: field.foesLeft?.(),
    // 수천 채까지 늘어, 읽을 때만 만든다. 15초마다 적는 자리는 이름과 전차 둘레의 것만 적는다(on-page/kept.js).
    ruinsName: field.ruinsName?.(), ruinsNear: field.ruinsNear?.(tank.position.x, tank.position.z), get ruins() { return field.ruinsLeft?.(); },
    seed: field.seed, navigation: navigation.checkpoint?.(), debrief: debrief.checkpoint() };
}
