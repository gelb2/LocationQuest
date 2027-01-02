// 독립 앱(Atlas, Breach)의 진입 모드와 실행 파일에 남기는 표식. ios/ 와 desktop/ 이 함께 쓴다.
export function variantMode(product) {
  if (product !== 'atlas' && product !== 'breach') throw new RangeError('Unknown product: ' + product);
  return product === 'atlas' ? 'explore' : 'battle';
}

export const variantMarker = ({ product, channel, mode }) => `LQ_VARIANT:${product}:${channel}:${mode}`;
