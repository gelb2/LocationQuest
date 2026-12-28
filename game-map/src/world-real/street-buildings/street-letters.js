import { hospitalSigns } from './chamjoeun-hospital.js';
import { gaTowerSigns } from './ga-tower-materials.js';
import { terminalSigns } from './terminal-materials.js';

/** 경기 광주 세 건물의 간판 그리기 정의. 3D 재질과 2D 작업 스레드가 같은 함수를 공유한다. */
export const streetSigns = {
  hospital: hospitalSigns,
  gaTower: gaTowerSigns,
  terminal: terminalSigns,
};
