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
