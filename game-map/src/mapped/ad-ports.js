// 정본: [하늘 광고·지상 광고판](../../../SKY-ADS-CANON.md)
let ads;

export function registerAds(ports) { ads = ports; }

export function adPorts() {
  if (!ads) throw new Error('Map ads have not been registered');
  return ads;
}
