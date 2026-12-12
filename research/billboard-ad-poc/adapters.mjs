function creative(kind, src, { clickUrl = null, impressionUrls = [], viewableUrls = [], ...details } = {}) {
  if (!src) throw new Error('광고 응답에 소재 주소가 없습니다');
  return {
    kind, src, clickUrl, impressionUrls: [...new Set(impressionUrls)],
    viewableUrls: [...new Set(viewableUrls)], ...details,
  };
}

const urls = (root, selector) =>
  [...root.querySelectorAll(selector)].map(node => node.textContent.trim()).filter(Boolean);

const adapters = {
  image: response => creative('image', response.src, response),
  native: response => {
    const { native } = typeof response === 'string' ? JSON.parse(response) : response;
    const main = native.assets.find(asset => asset.id === 128)?.img;
    const title = native.assets.find(asset => asset.title)?.title.text;
    const pixels = (native.eventtrackers ?? []).filter(item => item.method === 1 && item.url);
    return creative('image', main?.url, {
      title,
      clickUrl: native.link.url,
      impressionUrls: [...(native.imptrackers ?? []), ...pixels.filter(item => item.event === 1).map(item => item.url)],
      viewableUrls: pixels.filter(item => item.event === 2).map(item => item.url),
    });
  },
  vast: xml => {
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const inline = doc.querySelector('Ad > InLine');
    const linear = inline?.querySelector('Creative > Linear');
    if (doc.querySelector('parsererror') || !linear) throw new Error('VAST 인라인 선형 광고를 찾지 못했습니다');
    const files = [...linear.querySelectorAll('MediaFile[delivery="progressive"][type="video/mp4"]')];
    const file = files.find(node => Number(node.getAttribute('width')) === 640) ?? files[0];
    const playback = Object.fromEntries(['start', 'firstQuartile', 'complete'].map(event =>
      [event, urls(linear, `Tracking[event="${event}"]`)]));
    return creative('video', file?.textContent.trim(), {
      clickUrl: urls(linear, 'VideoClicks > ClickThrough')[0] ?? null,
      impressionUrls: urls(inline, ':scope > Impression'),
      viewableUrls: urls(inline, 'ViewableImpression > Viewable'),
      playback,
      vastVersion: doc.documentElement.getAttribute('version'),
    });
  },
};

export function normalize(engine, response) {
  const adapter = adapters[engine];
  if (!Object.hasOwn(adapters, engine)) throw new Error(`등록된 어댑터가 없습니다 (${engine})`);
  return adapter(response);
}

// 메타모아 공개 계약의 연결 자리. 전송 함수와 소재 배치는 승인된 SDK 연결에서 주입한다.
// 2026-12-12 https://metamoa.com/ads/llms.txt 「광고 받기 · serve」「이벤트 보내기 · events」를 다시 대조했다.
/**
 * @typedef {{space: string, key: string, slot: string, vid?: string}} MetamoaRequest
 * @typedef {{space_id: string, vid?: string, slot: object, ad: object|null}} MetamoaResponse
 * @typedef {{type:'imp', token:string, ms:number, area:number, inside:number, vis:boolean, focus:boolean, inputs:number, wd:boolean}} MetamoaImpression
 * @typedef {{type:'time', token:string, ms:number, vis:boolean, inputs:number, wd:boolean}} MetamoaTime
 * @typedef {{type:'click', token:string, trusted:boolean, wd:boolean}} MetamoaClick
 * @typedef {{serve: (request: MetamoaRequest) => Promise<MetamoaResponse>,
 * events: (request: {space:string, key:string, events:(MetamoaImpression|MetamoaTime|MetamoaClick)[]}) =>
 * Promise<{accepted:number, excluded:number}>}} MetamoaTransport
 */

/** @param {MetamoaTransport} transport @param {(response: MetamoaResponse) => object} mapApprovedCreative */
export function metamoaAdapter(transport, mapApprovedCreative) {
  return {
    async load(request) {
      const response = await transport.serve(request);
      return response.ad ? mapApprovedCreative(response) : null;
    },
    report: request => transport.events(request),
  };
}

/** 메타모아 serve 응답의 면 이미지 한 장을 기존 쉘터 광고 면에 올리는 경우. 기존 메쉬에 그리는 허가는 계정 뒤 확인이다.
 * 노출은 추적 주소가 아니라 SDK `report(name, {type:'imp', token, …})`로 보낸다. */
export function metamoaFace({ ad }) {
  if (!ad) return null;
  const face = ad.mode === 'image' ? ad.faces?.[0] : null;
  if (!face?.image_url) throw new Error('면 이미지가 없는 메타모아 광고입니다 (' + ad.kind + '/' + (ad.mode ?? '-') + ')');
  return creative('image', face.image_url, { token: ad.token, clickUrl: ad.enter_url, report: 'metamoa', building: ad.building_id });
}

// 타겟픽 매체 연동 API. 2026-12-12 https://docs.targetpick.io/api/common.md 의 Request·Response 표를 대조했다.
// 요청은 사용자 IP·UA가 필수라 우리 서버가 보낸다(device.ip, device.ua, site.page_url, ad.section·w·h, user.age_level).
/** 지도 광고 면 하나의 요청 본문. 연령을 받지 않으므로 age_level은 -1(알 수 없음)이다. */
export function targetpickRequest({ section, page, ip, ua, screen: [w, h], assets }) {
  return {
    device: { os_type: /Android/.test(ua) ? 3 : /iPhone|iPad/.test(ua) ? 2 : 1, os_name: /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : 'PC',
      os_ver: '', w, h, language: 'ko', ua, ip },
    geo: { country: 'KOR' },
    site: { domain: new URL(page).hostname, page_url: page },
    ad: { section, w: 640, h: 960, assets: JSON.stringify(assets) },
    user: { age_level: -1 },
  };
}

/** 응답 bid의 adm(네이티브 JSON)에서 그림과 추적 주소를 꺼낸다. event 1은 노출, 6은 클릭 때 부른다. viewability.impression은 time(ms)만큼 보인 뒤 부른다. */
export function targetpickNative(response) {
  const bid = response.seatbid?.[0]?.bid?.[0];
  if (!bid) return null;
  const ext = bid.ext ?? {}, trackers = ext.eventtrackers ?? [];
  const native = normalize('native', bid.adm);
  return {
    ...native,
    impressionUrls: [...new Set([...native.impressionUrls, ...trackers.filter(t => t.event === 1 && t.method === 1).map(t => t.url)])],
    clickTrackers: trackers.filter(t => t.event === 6).map(t => t.url),
    viewableUrls: [...new Set([...native.viewableUrls, ...(ext.viewability?.impression ? [ext.viewability.impression] : [])])],
    viewMs: ext.viewability?.time ?? null, product: ext.product_no ?? null, until: ext.end_datetime ?? null, price: bid.price ?? null,
  };
}
