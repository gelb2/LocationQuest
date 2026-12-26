// Only established alternate names of the same model may share an arrival.
const aliases = new Map([
  ['광화문광장(광화문)', '광화문광장'],
  ['남산서울타워', 'N서울타워'],
  ['숭례문(남대문)', '숭례문'],
  ['서울풍물시장 전통문화체험관', '서울풍물시장'],
  ['남산드라마센터', '드라마센터'],
  ['롤링홀', '홍대 롤링홀'],
  ['명동예술극장', '국립극단 명동예술극장'],
  ['정동극장', '국립정동극장'],
  ['서교동 최규하 가옥', '최규하 가옥'],
  ['민속극장풍류', '국가무형유산전수교육관(민속극장 풍류)'],
  ['국립중앙도서관', '국립중앙도서관 본관'],
  ['도산안창호 기념관', '도산안창호기념관'],
  ['서울특별시교육청 마포평생학습관', '마포평생학습관'],
]);

export function subjectName(title) {
  const name = title?.trim().replace(/ (버스)?정류장$/, '');
  return aliases.get(name) ?? name;
}

// Model lookup and shot generation must agree on which buildings replace a pin.
export const modelKinds = new Set(['서울공공건물', '타워', '성문', '누문', '디디피', '봉은사', '성당', '구역사', '홍대정문']);
