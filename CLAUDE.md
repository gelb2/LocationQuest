@AGENTS.md

[안내](CANONICAL.md#문서-등급) · [PRD](PRD.md) · [작업 규칙](AGENTS.md)

## 검사 절차 폐지 · 2026-12-29

Claude와 Codex 모두 이전의 검사 의무보다 이 지시를 우선한다. 사용자가 명시적으로 요청할 때만 시험을 실행한다. 커밋·푸시·develop 병합·빌드에 자동 검사를 붙이지 않는다. 브랜치 보호와 Git LFS 전송, 출시 권한은 유지한다. develop 병합만으로 배포하지 않는다.

- 전투·파괴·이펙트 객체는 반드시 ReusePool.dequeue()만 사용한다.
- 런타임 직접 new·.clone()·scene.add/remove 금지.
