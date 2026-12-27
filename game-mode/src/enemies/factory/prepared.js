// 정본: [적 기종과 3면도](../../../../design/BATTLE-CANON.md#적-기종과-3면도) · 안내: [유닛 자동기계](../../../README.md#유닛-자동기계)
/** 같은 기종의 같은 원본을 받은 전투끼리만 그림과 재질을 공유한다. */
export function preparedModels(paint) {
  const models = new WeakMap(), images = new WeakMap();

  function accept(spec, { art, tiers }) {
    const group = models.get(spec) ?? { sources: new Map(), users: new Set() };
    let source = group.sources.get(art);
    if (!source) {
      const skin = paint(spec, art), { map, normalMap, roughnessMap, metalnessMap } = skin.paint;
      source = { skin, count: 0, textures: new Set([map, normalMap, roughnessMap, metalnessMap]),
        pictures: new Set(Object.values(art)) };
      for (const image of source.pictures) images.set(image, (images.get(image) ?? 0) + 1);
      group.sources.set(art, source);
      models.set(spec, group);
    }
    source.count++;
    const view = { ...source.skin, tiers };
    group.users.add(view);
    group.last = view;
    return {
      ...view,
      // 준비가 겹쳐도 세 거리 단계가 모두 자신의 그림과 정점 배열을 사용한다.
      build(make) {
        if (!group.users.has(view)) throw new Error('이미 반납한 모형입니다.');
        if (!view.tiers) throw new Error('이미 조립을 마친 모형입니다.');
        const before = group.current;
        group.current = view;
        try { return make(); } finally { group.current = before; }
      },
      /** 거리 단계를 모두 조립한 뒤 부른다. 작업자가 보낸 정점 배열의 참조를 놓는다. 32기종을 두면 전투 내내 54MB다. */
      settle() { view.tiers = this.tiers = undefined; },
      dispose() {
        if (!group.users.delete(view)) return;
        if (group.last === view) group.last = [...group.users].at(-1);
        if (--source.count !== 0) return;
        group.sources.delete(art);
        if (!group.sources.size) models.delete(spec);
        const errors = [];
        // 환경 맵과 공용 부품 재질은 이 전투의 소유가 아니다.
        for (const item of [source.skin.paint, ...source.textures]) {
          try { item.dispose(); } catch (error) { errors.push(error); }
        }
        for (const image of source.pictures) {
          const left = images.get(image) - 1;
          if (left) images.set(image, left);
          else {
            images.delete(image);
            try { image.close?.(); } catch (error) { errors.push(error); }
          }
        }
        if (errors.length) throw new AggregateError(errors, '모형 그림과 재질을 해제할 수 없습니다.');
      },
    };
  }

  function get(spec) {
    const group = models.get(spec);
    return group?.current ?? group?.last;
  }
  return { accept, get };
}
