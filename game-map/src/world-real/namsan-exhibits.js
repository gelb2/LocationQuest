// The gallery tile has no other landmark to trigger the detailed model import.
const exhibits = new Set(['한국의집 민속극장', '소슬금 갤러리', '초전섬유 퀼트박물관', '한양도성 유적전시관', '안중근의사기념관']);
export const namsanExhibit = shot => exhibits.has(shot.name);
