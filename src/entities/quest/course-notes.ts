// Written by db/places/build_notes.py
import type { Spot } from './distance'

export const courseNotes: Record<string, { map: string; runId: string; meters: number; cover: string; start: Spot; region: string }> = {
  '경안천 한 바퀴': { map: 'gyeongan', runId: '0b7a9d52-8c34-4c1e-b6f3-91e2a4d8c571', meters: 2730, cover: '광주종합터미널', start: { latitude: 37.408807, longitude: 127.261098 }, region: '시내' },
  '경안동 걷기': { map: 'gyeongan-stops', runId: 'cdabaf62-79ca-56cd-b045-a135c0cb0c9a', meters: 2980, cover: '경안2소공원', start: { latitude: 37.411698, longitude: 127.261992 }, region: '시내' },
  '남한산성 성문 걷기': { map: 'namhansanseong', runId: '9d5b7c14-0e6f-4a3b-b2c8-71f4e0a6d352', meters: 5740, cover: '남한산성행궁 한남루', start: { latitude: 37.47854, longitude: 127.182298 }, region: '남한산성' },
  '초월읍 걷기': { map: 'walk-chowol', runId: 'de55c4f9-72e7-55f1-ab91-5777beb220a6', meters: 3410, cover: '신일교', start: { latitude: 37.387552, longitude: 127.295214 }, region: '초월' },
  '곤지암읍 걷기': { map: 'walk-gonjiam', runId: '6f4b2d4f-968e-50cc-984a-d6f3402455ab', meters: 2030, cover: '곤지암 바위', start: { latitude: 37.349729, longitude: 127.338704 }, region: '곤지암' },
  '지월리 걷기': { map: 'walk-jiwol', runId: 'a2747e33-b71c-511a-8ef9-88119b685874', meters: 2210, cover: '지월농협 정류장', start: { latitude: 37.417076, longitude: 127.287313 }, region: '초월' },
  '목현동 걷기': { map: 'walk-mokhyeon', runId: '921248f9-4c7a-5032-9485-03a3769cd258', meters: 2790, cover: '탄벌동입구 정류장', start: { latitude: 37.424394, longitude: 127.243505 }, region: '시내' },
  '오포1동 걷기': { map: 'walk-opo', runId: '97110efe-4fdf-5ae6-a86f-58292c9b0130', meters: 3700, cover: '오포도서관', start: { latitude: 37.369428, longitude: 127.231721 }, region: '태전·오포' },
  '신현동 걷기': { map: 'walk-sinhyeon', runId: '70fc648f-73a3-5ad1-92d3-7e9ba36b00e9', meters: 2290, cover: '신현행정문화체육센터', start: { latitude: 37.364822, longitude: 127.158475 }, region: '신현' },
  '송정동 걷기': { map: 'walk-songjeong', runId: 'aec5b24e-f66f-5402-906b-387127ea84c7', meters: 2590, cover: '송정지구 3호 소공원', start: { latitude: 37.420668, longitude: 127.255073 }, region: '시내' },
  '태전동 걷기': { map: 'walk-taejeon', runId: 'c4548bb8-ab15-5694-9a79-795d8b59c84e', meters: 2390, cover: '중대천교', start: { latitude: 37.396322, longitude: 127.228721 }, region: '태전·오포' },
  '태전 힐스테이트 걷기': { map: 'walk-taejeon-south', runId: '22820be7-aa3e-5989-9138-9ee3d452aef2', meters: 1560, cover: '태전 큰별공원', start: { latitude: 37.383958, longitude: 127.234427 }, region: '태전·오포' },
}

export const courseRegions: Record<string, { left: number; top: number }> = {
  '시내': { left: 48.9, top: 46.7 },
  '태전·오포': { left: 39.9, top: 70.9 },
  '초월': { left: 69.2, top: 60.0 },
  '곤지암': { left: 87.7, top: 88.4 },
  '신현': { left: 9.7, top: 81.1 },
  '남한산성': { left: 19.2, top: 11.0 },
}
