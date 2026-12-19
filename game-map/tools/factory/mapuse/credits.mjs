// 자료 등록부(tools/factory/sources/registry.json)의 서울 자료 출처를 지도가 읽는 credits.json으로 쓴다.
// 사용: node tools/factory/mapuse/credits.mjs [등록부 경로]   (등록부가 없으면 아무것도 쓰지 않는다)
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const registry = new URL(process.argv[2] ? 'file://' + process.argv[2] : '../sources/registry.json', import.meta.url), out = new URL('../../../public/cities/seoul/credits.json', import.meta.url);
if (!existsSync(registry)) { console.log('등록부가 없다:', registry.pathname); process.exit(0); }
const groups = JSON.parse(readFileSync(registry)).groups ?? [];
const list = [...new Set(groups.filter(group => group.use !== false && group.credit).map(group => group.credit))];
writeFileSync(out, JSON.stringify(list));
console.log('서울 자료 출처', list.length, '줄', out.pathname);
