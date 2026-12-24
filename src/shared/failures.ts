/** Only these names are stored, with the kind of browser, the build and the time. */
export const failureKinds = {
  camera_denied: '카메라 권한 꺼짐', camera_failed: '카메라가 열리지 않음',
  location_denied: '위치 권한 꺼짐', location_missing: '위치 없이 찍은 사진',
  photo_failed: '사진을 보내지 못함', map_failed: '지도가 열리지 않음', battle_failed: '전투가 열리지 않음', graphics_lost: '그래픽 연결이 끊겨 지도를 다시 엶', page_closed: '브라우저가 닫은 전투를 다시 엶', screen_failed: '화면을 불러오지 못함', script_failed: '화면 오류',
}
export type FailureKind = keyof typeof failureKinds

/** By the first part of the address, so no course, mission or invitation code is in it. */
export const failureScreens = {
  '': '첫 화면', runs: '코스', quests: '미션', account: '내 기록', ranking: '순위', places: '장소 제보', check: '휴대폰 점검', 'game-map': '지도', 'game-map/battle': '전투',
}
