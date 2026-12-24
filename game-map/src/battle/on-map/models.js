// 정본: [지도 전투](../../../../game-mode/README.md#지도-전투)
/** 유닛 모형은 지도를 받는 동안 함께 조립한다. 한 번만 만들고 지도와 함께 놓는다. */
export function unitModels({ renderer, tiles, lifetime, news }) {
  const view = new URLSearchParams(location.search);
  let loading;
  return function load() {
    if (view.has('debug') && view.get('parts') === '1') return;
    return loading ??= import('../unit-preparation.js').then(({ prepareUnits }) => {
      const models = prepareUnits(tiles.recovery?.start, renderer, news.tell);
      lifetime.defer(models.dispose);
      return models;
    });
  };
}
