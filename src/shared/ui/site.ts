import type { Metadata } from 'next'

/** What LocationQuest is, for search results and link previews. */
export const siteDescription = '경기도 광주시의 다리·공원·도서관·문화유산 같은 실제 장소를 걸어서 찾아가 사진을 찍는 위치 미션 게임입니다.'

/** The first screen, whether made for this request or ahead for visitors: a title that says what and where, and its one address. */
export const homeMetadata: Metadata = { title: { absolute: 'LocationQuest · 경기도 광주시 장소 찾기 게임' }, alternates: { canonical: '/' } }
