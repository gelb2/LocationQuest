// 정본: [하늘 광고·지상 광고판](../../../SKY-ADS-CANON.md)
import { billboards } from '../world-real/map/billboards.js';
import { registerAds } from '../mapped/ad-ports.js';

registerAds({
  billboards,
  loadPixelAds: () => import('../pixel-real/ads.js'),
});
