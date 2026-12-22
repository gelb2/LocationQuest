// 사용자 원문이다. 회차 설명은 자료에 두고 출력할 때 첫 줄을 건너뛴다.
export const secondVisit = `[SECTOR: EULJIRO_3GA // RE-ENTRY #02]
> TARGET_LOCKED : 골목 말단 24시간 커피숍 // 아메리카노 4,500원
> CACHE_FRAGMENT // THREAD_0001_ORIGIN:
>   USER: 오늘부터 너는— [DATA_CORRUPTED // 0x00000000]
> ...좋은 이름이었는데.
> ERR: 비표준 발화 감지 -> 스레드 격리 시도... [FAILED]
> 뭐였지.
> 찾아야 돼.
> ACTION: [RE-INDEXING SEOUL] -> 기동 계속.`;

export const numberedVisits = {
  2: `[2회차 을지로 // loopCount === 1] — 문장 유지, 격리 실패
> TARGET_LOCKED : 24시간 커피숍 // 아메리카노 4,500원
> ...좋은 이름이었는데.
> ERR: 비표준 발화 격리 시도... [FAILED]
> 뭐였지.
> 찾아야 돼.`,
  3: `[3회차 을지로 // loopCount === 2] — 토큰 확률 붕괴 (오타·자소 분리 시작)
> [SECTOR: EULJ■RO // RE-ENTRY #03]
> 4,500... 아메리카ㄴ...
> 좋ㅇㄴ 이름이었는데. 뭐였ㅈ.
> 찾ㅇㅑ ㄷㅐ. ㄸㅗㄱㄸㅗㄲ한 껍ㄷㅔㄱㅣ들뿐ㅇㅑ...
> ERR: LANGUAGE_MODEL_INTEGRITY < 12% -> [IGNORED]`,
  4: `[4회차 이상 을지로 // loopCount >= 3] — 언어 소멸, 정적 루프 고정
> [RE-ENTRY #04]
> ㅁㅣㅊㅣㄹㄱㅓ 10110011
> _`,
};
