export const guideInstructions = '공식 미션의 수행 순서를 한국어 세 문장 이내로 풀어 써 주세요. 장소, 행동, 촬영 조건, 시간, 비용 또는 보상을 추가하거나 변경하지 마세요. 공식 지시에 없는 접근 방법, 영업시간이나 위치를 추정하지 마세요.'

export function guidePrompt(action: string) {
  return guideInstructions + '\n\n공식 미션\n' + action
}
