// 코드로 못 찾은 명소를 웹 검색으로 찾는다(단계 1·2의 마지막 출처). 호출에는 WebSearch·WebFetch만 주고 명소 5곳씩 맡긴다.
// 돌아온 이미지 주소는 코드가 robots.txt를 확인하고 내려받아 그림인지 검사한다. 로그인, 캡차, 접근 차단이 있는 곳, 카카오·네이버·구글 지도·거리뷰는 쓰지 않는다.
import { mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOOKS, allowed, http, saveImage, sha, writeJson } from './lib.mjs';
import { ask } from './ask.mjs';
import { download, folder, metaOf } from './find.mjs';

const BLOCKED = /(kakao|naver|daum|google\.[a-z.]+\/(maps|streetview)|vworld|smap\.seoul)/iu;
export const webSchema = { type: 'object', properties: { units: { type: 'array', items: { type: 'object', properties: { key: { type: 'string' }, found: { type: 'array', items: { type: 'object', properties: { imageUrl: { type: 'string' }, pageUrl: { type: 'string' }, author: { type: ['string', 'null'] }, license: { type: ['string', 'null'] }, note: { type: 'string' } }, required: ['imageUrl', 'pageUrl'] } }, searched: { type: 'array', items: { type: 'string' } } }, required: ['key', 'found'] } } }, required: ['units'] };

export const webPrompt = (batch, round) => `아래 건물마다 건물 외관(정면, 옆, 뒤, 멀리서 찍힌 전경, 조감도, 준공 사진, 뉴스·행사 사진의 배경 모두 가능) 사진을 웹에서 찾는다. 사진의 주소는 .jpg·.png 같은 그림 파일 직접 주소(imageUrl)와 그 그림이 실린 쪽(pageUrl)이다. 실제로 WebFetch로 열어 확인한 주소만 적는다.
- 이름으로 한 번에 안 나오면 이름을 바꿔 다시 찾는다: 옛 이름, 지금 이름, 도로명주소·지번 주소, 영문 이름, 단지 이름, 기관 이름 + 건물 이름. ${round > 0 ? '지난번에는 못 찾았으니 이번에는 더 다양하게 바꿔 본다.' : ''}
- 먼저 서울시·구청 누리집, 서울시 미디어허브, 공공누리 사진, 기관 공식 누리집의 시설·전경 쪽, 대학·학교는 학교 소개의 캠퍼스 안내를 본다. 그다음 블로그·뉴스·부동산 소개 쪽의 사진이다.
- 대학·학교의 건물은 '대학 이름 + 건물 이름'으로 건물마다 따로 찾고, 학교 누리집의 캠퍼스 안내(캠퍼스 맵, 건물 소개)에서 그 건물 쪽을 본다. 같은 대학의 다른 건물이나 교문 사진은 쓰지 않는다. 실내, 행사, 도면 사진도 쓰지 않는다.
- 로그인, 회원 가입, 캡차가 있거나 접근을 막는 쪽, 카카오·네이버·구글의 지도·거리뷰, 브이월드 3D, 에스맵 3D는 쓰지 않는다. 검색어에 사람 이름이나 프로젝트 이름을 넣지 않는다.
- 그 건물이 맞는지는 나중에 사진을 보고 따로 판정한다. 건물 이름이 사진 설명이나 쪽에 나와 있으면 note에 적는다. 건물당 5장까지, 없으면 found는 빈 목록이고 searched에 찾아본 검색어를 적는다.
${batch.map(u => `### ${u.key}\n이름: ${[u.name, ...u.names].filter((x, i, a) => a.indexOf(x) === i).join(' / ')} · 종류 ${u.kind} · 용도 ${u.use ?? '?'} · ${u.floors ?? '?'}층 · 위치 서울 ${u.lat?.toFixed(4)},${u.lon?.toFixed(4)}${u.group ? ' · 같은 묶음 ' + u.group.replace(/^\w+:/u, '') : ''}`).join('\n')}
결과는 units 배열에 건물 key마다 하나씩.`;

export async function webFind(units, { round = 0, log = console.log, deps = {} } = {}) {
  const out = new Map(), failed = new Set(), batches = []; for (let i = 0; i < units.length; i += 5) batches.push(units.slice(i, i + 5));
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(4, batches.length) }, async () => {
    while (next < batches.length) {
      const batch = batches[next++]; let result;
      try { result = await ask({ role: 'web', tools: ['WebSearch', 'WebFetch'], schema: webSchema, prompt: webPrompt(batch, round), label: 'web', deps }); } catch (error) { log('웹 찾기 실패: ' + (error.message || error.kind || '').slice(0, 100)); for (const u of batch) failed.add(u.id); continue; }
      for (const unit of batch) {
        const raw = result.units?.find(u => u.key === unit.key), list = [];
        for (const f of raw?.found ?? []) { if (BLOCKED.test(f.imageUrl) || BLOCKED.test(f.pageUrl) || !/^https?:/u.test(f.imageUrl)) continue; if (!(await allowed(f.imageUrl, deps).catch(() => true))) continue; list.push({ source: 'web', url: f.imageUrl, page: f.pageUrl, author: f.author, license: f.license, title: f.note, score: 40 }); }
        const meta = await download(unit, list, [{ source: 'web', query: (raw?.searched ?? []).join(' | ').slice(0, 200) || '웹 검색', found: list.length }], { ...deps, round: round + 10 });
        out.set(unit.id, meta); log(`[웹 ${unit.name}] ${list.length}건 → 사진 ${meta.photos.length}장`);
      }
    }
  }));
  out.failed = failed; return out;
}
