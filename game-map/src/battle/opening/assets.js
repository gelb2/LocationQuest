// 정본: [오프닝](../../../../design/BATTLE-CANON.md#오프닝)
// 그림 열 장과 음원 다섯 개는 제미니가 만든 파일 그대로다. 다시 인코딩하지 않는다(opening.test.js 가 해시로 확인한다).
import ard from './audio/03_ard_tagesschau_de_de.mp3';
import bbc from './audio/04_bbc_world_shortwave_en_gb.mp3';
import cnn from './audio/01_cnn_washington_en_us.mp3';
import cp24 from './audio/02_cp24_toronto_1khz_sigloss.mp3';
import music from './audio/Twelve_Minutes_Remaining_Opening_94s.mp3';
import pentagon from './images/01_cnn_pentagon.jpg';
import thermal from './images/02_cnn_na_thermal.jpg';
import niagara from './images/03_cp24_niagara.jpg';
import frankfurt from './images/04_ard_frankfurt_day.jpg';
import ramstein from './images/05_ard_ramstein_day.jpg';
import london from './images/06_bbc_london_day.jpg';
import fleet from './images/07_bbc_coalition_fleet_low.jpg';
import fighters from './images/08_bbc_air_armada_topdown.jpg';
import tanks from './images/09_bbc_seoul_argos_vs_allies_topdown.jpg';
import seoul from './images/10_seoul_satellite_lock.jpg';

export const pictures = [pentagon, thermal, niagara, frankfurt, ramstein, london, fleet, fighters, tanks, seoul];
export const voices = { cnn, cp24, ard, bbc };
export { music };
