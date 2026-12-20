// 정본: [광고판 연동 기록](../../records/BILLBOARD-ADS-INTEGRATION-20261212.md#어댑터-대조)
// 공개 문서의 응답 예를 어댑터에 넣어 지도 광고판이 쓸 값으로 바뀌는지 본다. 사용: node research/billboard-ad-poc/adapters.check.mjs
import assert from 'node:assert/strict';
import { metamoaFace, targetpickNative, targetpickRequest } from './adapters.mjs';

// https://metamoa.com/ads/llms.txt 「광고 받기 · serve」 응답 예(2026-12-12).
const metamoa = { space_id: 'onsen-village', slot: { name: 'plaza-front', kind: 'floor' }, ad: {
  campaign_id: 'cp_q8w7e6r5t4y3u2i1', brand: '반짝 우유', token: '<serve 토큰>', enter_url: 'https://metamoa.com/ads/go?t=<serve 토큰>',
  kind: 'building', building_id: 'billboard-low', model_url: 'https://metamoa.com/ads/models/billboard-low/billboard-low.image.glb?v=1',
  size_m: [4, 2.24, .575], mode: 'image', faces: [{ id: 'main', mesh: 'ad_image', image_url: 'https://metamoa.com/ads/a/as_a1b2c3d4e5f6g7h8.webp' }] } };
const face = metamoaFace(metamoa);
assert.equal(face.src, 'https://metamoa.com/ads/a/as_a1b2c3d4e5f6g7h8.webp');
assert.equal(face.token, '<serve 토큰>');
assert.equal(metamoaFace({ ad: null }), null);

// https://docs.targetpick.io/api/common.md 응답 표의 필드로 만든 네이티브 응답. adm 안은 OpenRTB Native 1.2(asset 128 = 메인 이미지).
const adm = JSON.stringify({ native: { link: { url: 'https://brand.example/landing' }, imptrackers: [],
  assets: [{ id: 1, title: { text: '제목' } }, { id: 128, img: { url: 'https://cdn.example/640x960.jpg', w: 640, h: 960 } }],
  eventtrackers: [] } });
const targetpick = { id: 'x', cur: 'KRW', seatbid: [{ seat: 'mezzomedia', bid: [{ adm, cid: '21281', crid: '5379_12350', w: 640, h: 960, price: 0,
  ext: { product_attr: 10, product_no: 89, eventtrackers: [{ event: 1, method: 1, url: 'https://t.example/imp' }, { event: 6, method: 1, url: 'https://t.example/click' }],
    viewability: { impression: 'https://t.example/view', time: 2000 } } }] }] };
const native = targetpickNative(targetpick);
assert.equal(native.src, 'https://cdn.example/640x960.jpg');
assert.deepEqual(native.impressionUrls, ['https://t.example/imp']);
assert.deepEqual(native.clickTrackers, ['https://t.example/click']);
assert.deepEqual(native.viewableUrls, ['https://t.example/view']);
assert.equal(native.viewMs, 2000);
const body = targetpickRequest({ section: 12345, page: 'https://locationquest.rainmaker8492.workers.dev/game-map/index.html', ip: '203.0.113.7',
  ua: 'Mozilla/5.0 (Linux; Android 17) Chrome/158', screen: [384, 692], assets: { ver: '1.2', assets: [{ id: 128, required: 1, img: { type: 3, wmin: 640, hmin: 960 } }] } });
assert.equal(body.device.os_type, 3);
assert.equal(body.user.age_level, -1);
assert.equal(body.site.domain, 'locationquest.rainmaker8492.workers.dev');
console.log('어댑터 대조 통과', JSON.stringify({ metamoa: face, targetpick: native }, null, 1));
