// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#모형-목록)
// 궁궐·한옥 묶음의 모형 이름. 모형 하나가 지도 건물 하나를 대신한다.
import { buyongjeong, injeongEast, injeongjeon, injeongmun, injeongWest, yeonghwadang, yeongyeongdang } from './changdeokgung.js';
import { myeongjeongjeon, myeongjeongmun, myeongjeongNorth, myeongjeongSouth } from './changgyeonggung.js';
import { geunjeongEast, geunjeongjeon, geunjeongmun, geunjeongWest, sajeongmun } from './gyeongbokgung.js';
import * as gb from './gyeongbokgung-halls.js';
import { heunghwamun } from './gyeonghuigung.js';

export const palaces = {
  'gb-geunjeongjeon': geunjeongjeon, 'gb-geunjeongmun': geunjeongmun, 'gb-geunjeong-west': geunjeongWest, 'gb-geunjeong-east': geunjeongEast, 'gb-sajeongmun': sajeongmun,
  'gb-gyeonghoeru': gb.gyeonghoeru, 'gb-sajeongjeon': gb.sajeongjeon, 'gb-cheonchujeon': gb.cheonchujeon, 'gb-manchunjeon': gb.cheonchujeon, 'gb-gangnyeongjeon': gb.gangnyeongjeon, 'gb-yeonsaengjeon': gb.yeonsaengjeon, 'gb-gyeongseongjeon': gb.yeonsaengjeon,
  'gb-eungjidang': gb.eungjidang, 'gb-yeongildang': gb.eungjidang, 'gb-heumgyeonggak': gb.heumgyeonggak, 'gb-hamwonjeon': gb.heumgyeonggak, 'gb-gyotaejeon': gb.gyotaejeon, 'gb-gyotae-wings': gb.gyotaeWings, 'gb-geonsungak': gb.geonsungak, 'gb-hyangomun': gb.hyangomun,
  'gb-sujeongjeon': gb.sujeongjeon, 'gb-heungnyemun': gb.heungnyemun, 'gb-heungnye-west': gb.heungnyeWest, 'gb-heungnye-east': gb.heungnyeEast, 'gb-yuhwamun': gb.yuhwamun, 'gb-gibyeolcheong': gb.gibyeolcheong,
  'gb-jagyeongjeon': gb.jagyeongjeon, 'gb-jagyeong-yard': gb.jagyeongYard, 'gb-hyangwonjeong': gb.hyangwonjeong, 'gb-dongsipjagak': gb.dongsipjagak, 'gb-sinmumun': gb.sinmumun, 'gb-jibokjae': gb.jibokjae, 'gb-parujeong': gb.parujeong, 'gb-hyeopgildang': gb.hyeopgildang,
  'cd-injeongjeon': injeongjeon, 'cd-injeongmun': injeongmun, 'cd-injeong-west': injeongWest, 'cd-injeong-east': injeongEast, 'cd-yeongyeongdang': yeongyeongdang, 'cd-yeonghwadang': yeonghwadang, 'cd-buyongjeong': buyongjeong,
  'cg-myeongjeongjeon': myeongjeongjeon, 'cg-myeongjeongmun': myeongjeongmun, 'cg-myeongjeong-south': myeongjeongSouth, 'cg-myeongjeong-north': myeongjeongNorth,
  'kh-heunghwamun': heunghwamun,
};
