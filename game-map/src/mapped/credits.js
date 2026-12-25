// 정본: [공용 지도와 두 모드](../../../WEB-ARCHITECTURE-CANON.md#공용-지도와-두-모드)
// Sources a city's map is drawn from besides those every city shares.
const ownCredits = {
  gwangju: [
    ['경기도 광주시 공간정보','https://www.data.go.kr/data/15120675/fileData.do'],
    ['광주시 도로경계선','https://www.data.go.kr/data/15121076/fileData.do?recommendDataYn=Y'],
  ],
  seoul: [],
};

import { say } from '../shared/copy/index.js';

const worded = (element, text) => { element.dataset.say = text; element.textContent = say(text); return element; };

/** 도시의 지도 자료 출처를 판 아래에 적는다. 나중에 더할 출처를 받는 함수를 돌려준다. */
export function showCredit(foot, city) {
  const panel=document.createElement('details'), summary=document.createElement('summary');
  worded(summary,'지도 자료 출처');panel.append(summary);foot.append(panel);
  for (const [text,url] of [
    ...ownCredits[city.id]??[],
    ['© OpenStreetMap 기여자 · ODbL','https://www.openstreetmap.org/copyright'],
    ['국토교통부 GIS건물통합정보 · CC BY','https://www.vworld.kr/dtmk/dtmk_ntads_s002.do?svcCde=NA&dsId=18'],
    ['소상공인시장진흥공단 상가정보','https://www.data.go.kr/data/15083033/fileData.do'],
    ['행정동 경계 · 통계청 SGIS · vuski/admdongkor · CC BY 4.0','https://github.com/vuski/admdongkor'],
    ...city.id==='gwangju'?[['주변 건물 · Overture Maps','https://docs.overturemaps.org/attribution/']]:[],
    ['토지 피복 · © ESA WorldCover 2021','https://esa-worldcover.org/en'],
    ['Copernicus GLO-30 출처','https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM'],
  ]) {
    const link=document.createElement('a');link.className='attribution';worded(link,text);link.href=url;panel.append(link);
  }
  const notice=document.createElement('small');
  notice.className='geo-credit';
  notice.textContent='produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved';
  panel.append(notice);
  // Every source with its license, and the software, on the game's licenses page.
  const all=document.createElement('a');all.className='attribution';worded(all,'오픈소스·지도 자료 라이선스');all.href='/licenses';panel.append(all);
  // The sources the building factory read (tools/factory/sources/registry.json), written to credits.json by tools/factory/mapuse/credits.mjs.
  return list=>{for(const text of list){const link=document.createElement('a');link.className='attribution';worded(link,text);link.href='/licenses';all.before(link);}};
}
