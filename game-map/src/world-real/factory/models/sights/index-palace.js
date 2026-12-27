// 정본: [궁궐과 한옥 명소 모형](../../../../../../design/landmarks/PALACES-CANON.md#모형-목록)
// 궁궐·한옥 묶음의 모형 이름. 모형 하나가 지도 건물 하나를 대신한다.
import { junghwajeon } from './junghwajeon.js';
import { junghwamun } from './junghwamun.js';
import { daehanmun } from './daehanmun.js';
import { hamnyeongjeon } from './hamnyeongjeon.js';
import { hamnyeongGallery } from './hamnyeong-gallery.js';
import { deokhongjeon } from './deokhongjeon.js';
import { seogeodang } from './seogeodang.js';
import { jeukjodang } from './jeukjodang.js';
import { junmyeongdang } from './junmyeongdang.js';
import { jeonggwanheon } from './jeonggwanheon.js';
import { buyongjeong } from './buyongjeong.js';
import { injeongEast, injeongjeon, injeongmun, injeongWest, yeonghwadang, yeongyeongdang } from './changdeokgung.js';
import { myeongjeongjeon, myeongjeongmun, myeongjeongNorth, myeongjeongSouth } from './changgyeonggung.js';
import { geunjeongEast, geunjeongjeon, geunjeongmun, geunjeongWest, sajeongmun } from './gyeongbokgung.js';
import * as gb from './gyeongbokgung-halls.js';
import { gyeonghoeru } from './gyeonghoeru.js';
import { hyangwonjeong } from './hyangwonjeong.js';
import { jagyeongYard } from './jagyeong-yard.js';
import { jagyeongjeon } from './jagyeongjeon.js';
import { sujeongjeon } from './sujeongjeon.js';
import { sinmumun } from './sinmumun.js';
import { heunghwamun } from './gyeonghuigung.js';

export const palaces = {
  'gb-geunjeongjeon': geunjeongjeon, 'gb-geunjeongmun': geunjeongmun, 'gb-geunjeong-west': geunjeongWest, 'gb-geunjeong-east': geunjeongEast, 'gb-sajeongmun': sajeongmun,
  'gb-gyeonghoeru': gyeonghoeru, 'gb-sajeongjeon': gb.sajeongjeon, 'gb-cheonchujeon': gb.cheonchujeon, 'gb-manchunjeon': gb.manchunjeon, 'gb-gangnyeongjeon': gb.gangnyeongjeon, 'gb-yeonsaengjeon': gb.yeonsaengjeon, 'gb-gyeongseongjeon': gb.gyeongseongjeon,
  'gb-eungjidang': gb.eungjidang, 'gb-yeongildang': gb.yeongildang, 'gb-heumgyeonggak': gb.heumgyeonggak, 'gb-hamwonjeon': gb.hamwonjeon, 'gb-gyotaejeon': gb.gyotaejeon, 'gb-gyotae-wings': gb.gyotaeWings, 'gb-geonsungak': gb.geonsungak, 'gb-hyangomun': gb.hyangomun,
  'gb-sujeongjeon': sujeongjeon, 'gb-heungnyemun': gb.heungnyemun, 'gb-heungnye-west': gb.heungnyeWest, 'gb-heungnye-east': gb.heungnyeEast, 'gb-yuhwamun': gb.yuhwamun, 'gb-gibyeolcheong': gb.gibyeolcheong,
  'gb-jagyeongjeon': jagyeongjeon, 'gb-jagyeong-yard': jagyeongYard, 'gb-hyangwonjeong': hyangwonjeong, 'gb-dongsipjagak': gb.dongsipjagak, 'gb-sinmumun': sinmumun, 'gb-jibokjae': gb.jibokjae, 'gb-parujeong': gb.parujeong, 'gb-hyeopgildang': gb.hyeopgildang,
  'cd-injeongjeon': injeongjeon, 'cd-injeongmun': injeongmun, 'cd-injeong-west': injeongWest, 'cd-injeong-east': injeongEast, 'cd-yeongyeongdang': yeongyeongdang, 'cd-yeonghwadang': yeonghwadang, 'cd-buyongjeong': buyongjeong,
  'cg-myeongjeongjeon': myeongjeongjeon, 'cg-myeongjeongmun': myeongjeongmun, 'cg-myeongjeong-south': myeongjeongSouth, 'cg-myeongjeong-north': myeongjeongNorth,
  'kh-heunghwamun': heunghwamun,
  'ds-junghwajeon': junghwajeon,
  'ds-junghwamun': junghwamun,
  'ds-daehanmun': daehanmun,
  'ds-hamnyeongjeon': hamnyeongjeon,
  'ds-hamnyeong-gallery': hamnyeongGallery,
  'ds-deokhongjeon': deokhongjeon,
  'ds-seogeodang': seogeodang,
  'ds-jeukjodang': jeukjodang,
  'ds-junmyeongdang': junmyeongdang,
  'ds-jeonggwanheon': jeonggwanheon,
};
