// 정본: [뒤로 내렸다 돌아올 때](../../../design/BATTLE-CANON.md#뒤로-내렸다-돌아올-때)
/**
 * 전투를 이어 열 자리. 지도가 15초마다와 화면을 내릴 때 읽어 적는다(explorer.js).
 * 스캔·격파·주행·기록·게이지를 여기서 함께 적어 자리와 같은 순간의 값으로 맞춘다.
 */
export function recoveryStart({ field, tank, argos, navigation, debrief }) {
  argos.checkpoint();
  return { at: [tank.position.x, tank.position.z], y: tank.position.y, yaw: tank.rotation.y, wave: field.waves.number,
    seed: field.seed, navigation: navigation.checkpoint?.(), debrief: debrief.checkpoint() };
}
