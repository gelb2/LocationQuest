// 정본: [지도 전투](../../../game-mode/README.md#지도-전투)
// 제거한 Group과 Mesh의 UUID가 쓰던 난수 차례를 유지한다.
export function skipId() { for (let i = 0; i < 4; i++) Math.random(); }
