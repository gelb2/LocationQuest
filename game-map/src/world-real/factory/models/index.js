// 정본: [서울 건물 자동 제작기 · 부품 모형](../../../../../design/ASSET-BUILD-CANON.md#모델-적층-순서)
// 부품 모형 JSON의 op `module`이 부르는 전용 모형 목록. 부품 하나하나를 JSON에 적기에는 많은 명소가 여기에 있다.
import { peaceHall } from './peace-hall.js';

export const models = { 'peace-hall': peaceHall };
