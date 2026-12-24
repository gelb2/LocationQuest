/** 아르고스가 스스로 한 말과 판단인 문구. 말풍선은 이 줄을 한 박자 멈춘 뒤 찍고, 나머지는 읽어 내린다. 갈래는 문구 자료에 적는다. */
const mine = Object.create(null);
export const own = text => (mine[text] = true, text);
export const isOwn = text => mine[text] === true;
