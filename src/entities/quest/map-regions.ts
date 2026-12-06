// Written by game-map/tools/geography/build_courses.py
/** West, south, east and north of every region of the game map. */
export const mapRegions: { id: string; title: string; bounds: [number, number, number, number] }[] = [
  { id: 'gyeongan', title: '경안천 수변', bounds: [127.2541, 37.4079, 127.2667, 37.4152] },
  { id: 'songjeong', title: '송정동', bounds: [127.2504, 37.4138, 127.2651, 37.421] },
  { id: 'mokhyeon', title: '목현동', bounds: [127.2338, 37.4202, 127.2472, 37.4337] },
  { id: 'taejeon', title: '태전동', bounds: [127.2267, 37.387, 127.2396, 37.3977] },
  { id: 'taejeon-south', title: '태전 힐스테이트', bounds: [127.2261, 37.3752, 127.236, 37.3847] },
  { id: 'opo', title: '오포1동', bounds: [127.2199, 37.3606, 127.2334, 37.3737] },
  { id: 'sinhyeon', title: '신현동', bounds: [127.1531, 37.359, 127.1656, 37.3682] },
  { id: 'chowol', title: '초월읍', bounds: [127.2831, 37.3859, 127.2968, 37.3976] },
  { id: 'gonjiam', title: '곤지암읍', bounds: [127.3381, 37.344, 127.3529, 37.3542] },
  { id: 'jiwol', title: '지월리', bounds: [127.2859, 37.4118, 127.2973, 37.4197] },
  { id: 'namhansanseong', title: '남한산성', bounds: [127.1746, 37.4722, 127.1955, 37.4858] },
  { id: 'ssangnyeong', title: '쌍령동', bounds: [127.2595, 37.4006, 127.2739, 37.4149] },
  { id: 'tanbeol', title: '탄벌동', bounds: [127.2412, 37.4116, 127.2564, 37.422] },
  { id: 'toechon', title: '퇴촌면', bounds: [127.3036, 37.4657, 127.3147, 37.4784] },
  { id: 'paldang', title: '남종면 팔당', bounds: [127.3002, 37.493, 127.3183, 37.5131] },
  { id: 'docheok', title: '도척면', bounds: [127.3252, 37.2925, 127.3345, 37.3056] },
]
