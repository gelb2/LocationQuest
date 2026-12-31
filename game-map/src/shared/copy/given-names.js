// 정본: [네 언어](../../../../design/BATTLE-CANON.md#네-언어)
// 운영자가 지은 장소와 코스의 이름. 게임은 한국어 이름으로 부르고, 적지 않은 언어에는 한국어를 그대로 쓴다.
const given = new Map();

/** @param {{ name: string, words?: Record<string, string> }[]} rows */
export function giveNames(rows) { for (const { name, words } of rows) given.set(name, words); }

/** 운영자가 지은 이름이 아니면 없다. */
export const givenName = (name, tongue) => given.has(name) ? given.get(name)?.[tongue] || name : undefined;
/** 로딩에서 글자를 데울 때 쓰는 그 언어의 이름들. */
export const givenNames = tongue => [...given.keys()].map(name => givenName(name, tongue));
