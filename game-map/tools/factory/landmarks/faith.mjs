// 정본: [종교 건물](../../../../design/landmarks/FAITH-CANON.md#공용-모형의-종류)
// 이름과 용도로 종교 건물, 사당, 궁궐 전각의 종류를 가린다. 십자가와 종탑이 달린 church는 교회와 성당에만 준다.
// 종교를 알 수 없거나 십자가 모형이 맞지 않는 곳은 상징이 없는 faith로 둔다. 상징은 사진으로 확인한 전용 모형에만 단다.

/** 이름에 성당이 들었지만 성당이 아닌 곳. 금성당은 진관동에 있는 무속 신당이다(국가민속문화유산). */
const notChurch = /^금성당$/u;
const church = /교회|성당|예배당?/u;
/** 교회와 성당에 딸린 건물. 종탑이 달린 본당의 모형을 쓰지 않는다. */
const annex = /교육관|기념관|회관|선교관|사제관|수녀|홍보관|주차|유치원|어린이집|박물관|도서관|묘원|묘지|학교(?!회)|대학(?!교회)|봉사관|수양관|신협/u;
/** 십자가 모형이 맞지 않는 종교. 정교회는 돔, 이슬람은 돔과 첨탑이고, 천도교·원불교는 자기 상징이 따로 있으며, 후기성도 교회와 여호와의 증인은 건물에 십자가를 달지 않는다. */
const others = /정교회|이슬람|모스크|마스지드|중앙성원|시나고그|힌두|시크|대교당|천도교|원불교|대순진리|대종교|증산도(?!서관)|통일교|후기성도|말일성도|여호와의 ?증인|왕국회관/u;
/** 절의 전각 이름. */
const hall = /대웅(보)?전|극락(보)?전|무량수전|명부전|지장전|관음전|미륵전|나한전|약사전|칠성각|독성전|독성각|산신각|삼성각|판전|설선당|선불당|심검당|법왕루|일주문/u;
/** 용도가 종교시설로 적히지 않은 서울의 절. 이름이 '사'로 끝난다고 절로 보지 않는다. */
const temples = /^(길상사|보광사|영화사|성불사|약사사|불광사|삼천사|화계사|조계사|봉은사|진관사|도선사|흥천사|개운사|보문사|미타사|승가사|봉원사|호압사|수국사|청룡사|연화사|경국사|천축사|봉국사|백련사|능인선원)(?=$|[ (])/u;
/** '사'로 끝나는 회사, 관공서와 그 밖의 말. */
const company = /(본|지|공|회|출판|신문|잡지|인쇄|음악|춘추|문화|여행|건설|상|기숙|관|교|청|역|약|의|기|변호|세무|회계|박물|이발)사$/u;
/** 사당, 신당, 정자, 누각, 궁궐 전각. 국회의사당과 사당동의 관공서는 들지 않는다. */
const shrine = /부군당|무후묘|(^|[^의])사당$|국사당|금성당|총무당|정자각|종각$|보신각|^(지덕사|청권사)(?=$|[ (])|^(황학정|용왕정|석파정|소악누|팔각정|봉황각|각심재|월계동각심재|헌인릉|심우장|간송옛집|광흥당|아령당|도정궁경원당|안국동 윤보선가)$/u;
const palace = /^(경복궁|창덕궁|창경궁|덕수궁|경희궁|운현궁|종묘|사직단) .*(전|문|각|당|정|루|대문|행각)$/u, western = /중명전|석조전|정관헌/u;
const bare = name => (name ?? '').replace(/\(.*?\)/gu, '').trim();

/** 이름이 말하는 신앙: church, temple, shrine, palace, other. 말하지 않으면 undefined. */
export function faithOf(name, use = '') {
  const it = bare(name), religious = /종교/u.test(use);
  if (shrine.test(it)) return 'shrine';
  if (palace.test(it) && !western.test(it)) return 'palace';
  if (others.test(it)) return 'other';
  if (church.test(it) && !notChurch.test(it)) return annex.test(it) ? 'annex' : 'church';
  if (/구세군/u.test(it)) return religious || /중앙회관|영문/u.test(it) ? 'other' : undefined;
  if (/박물관|미술관|전시관|대학|학교|도서관|회관|백송|나무$/u.test(it)) return undefined;
  if (hall.test(it) || temples.test(it) || /사찰|암자/u.test(it)) return 'temple';
  if (religious && /[가-힣]{1,4}(사|암|정사|선원|사원|포교원)$/u.test(it) && !company.test(it)) return 'temple';
  return undefined;
}

/**
 * 신앙이 정해진 건물의 모형 종류. 정하지 못하면 undefined를 돌려주고 이름과 용도의 규칙이 이어서 고른다.
 * hanok은 두 층까지의 전각, temple은 아래가 여러 층인 기와지붕 건물, faith는 상징이 없는 종교 건물이다.
 */
export function faithType(name, facts) {
  const use = facts.use?.use ?? '', floors = facts.floors?.use ?? 1, kind = faithOf(name, use);
  if (kind === 'church') return 'church';
  if (kind === 'other') return 'faith';
  if (kind === 'annex') return /유치원|어린이집/u.test(name) ? 'kids' : /도서관|박물관|홍보관/u.test(name) ? 'culture' : /대학|학교/u.test(name) ? 'university' : /주차/u.test(name) ? 'parking' : 'faith';
  if (kind) return floors > 2 ? 'temple' : 'hanok';
  // 용도만 종교시설인 곳은 종교를 알 수 없다. 이름이 문화시설이면 이름을 따른다.
  if (/종교/u.test(use)) return /뮤지엄|박물관|미술관|문학|창작|문화|극장|도서관|전시/u.test(name) ? 'culture' : /대학|학교/u.test(name) ? 'university' : /가옥|한옥|고택/u.test(name) ? 'hanok' : 'faith';
  return undefined;
}

/** 전각의 현판은 한자이고 저마다 다르다. 사진에서 읽지 않은 이름을 한글 간판으로 걸지 않는다. */
export const signless = (type, name, use) => type === 'temple' || type === 'hanok' && ['temple', 'shrine', 'palace'].includes(faithOf(name, use));

/** 종교가 뒤바뀐 모형. 고칠 것이 없으면 빈 문자열이다. */
export function wrongFaith(type, name, facts) {
  const use = facts.use?.use ?? '', kind = faithOf(name, use);
  if (type === 'church' && kind !== 'church') return '교회나 성당이 아닌 곳에 십자가와 종탑이 달렸다';
  if (['temple', 'shrine'].includes(kind) && !['hanok', 'temple', 'faith'].includes(type)) return `절이나 사당이 ${type} 모형으로 섰다`;
  if (kind === 'church' && ['hanok', 'temple'].includes(type)) return '교회나 성당이 전각 모형으로 섰다';
  if (kind === 'other' && type !== 'faith') return `제 상징이 있는 종교 건물이 ${type} 모형으로 섰다`;
  if (type === 'hanok' && /사당동|사당제?\d|의사당|사당(역|초등|중학|고등|문화|생활|솔밭|파출)/u.test(name)) return '사당동과 의사당이 전각 모형으로 섰다';
  return '';
}

/** 고칠 목록(models/links/faith.json)의 한 줄로 나가 있는 공용 모형의 종류와 간판을 바꾼다. 생김새의 씨앗과 정면은 그대로 둔다. */
export const retype = (model, row) => ({ ...model, ops: model.ops.map(op => op.id === 'landmark' ? { ...op, args: { ...op.args, type: row.type, ...row.args } } : op) });
