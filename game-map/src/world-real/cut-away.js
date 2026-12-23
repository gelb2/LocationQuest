// 정본: [60프레임](../../../design/BATTLE-CANON.md#60프레임)
import * as THREE from 'three';

/* 잎·간판·도로 글자는 그림의 빈 곳을 오려 낸다. Safari 는 표본이 하나인 그림에서 이 오려 내기(discard)가 셰이더 중간에 있으면
 * 색은 버리고 깊이는 남긴다. 그 뒤의 도로와 전차가 지워져 배경색이 드러난다.
 * 오려 낼 화소는 표시만 하고 빛 계산을 건너뛴 다음, 셰이더의 맨 끝에서 버린다. 오려 내지 않는 재질의 셰이더는 그대로다. */
const swap = (text, from, to) => {
  if (!text.includes(from)) throw new Error(`three ${THREE.REVISION}: 오려 내는 셰이더에서 바꿀 부분을 찾지 못했습니다: ${from}`);
  return text.replace(from, to);
};
const away = `
	#ifdef STANDARD
		{ cutAway = true; return; }
	#else
		discard;
	#endif`;

export const markCut = text => swap(swap(text, 'if ( diffuseColor.a == 0.0 ) discard;', 'if ( diffuseColor.a == 0.0 )' + away), 'if ( diffuseColor.a < alphaTest ) discard;', 'if ( diffuseColor.a < alphaTest )' + away);
export const cutLast = text => `#ifdef USE_ALPHATEST
bool cutAway = false;
#define main drawSurface
#endif
${text}
#ifdef USE_ALPHATEST
#undef main
void main() { drawSurface(); if ( cutAway ) discard; }
#endif
`;

THREE.ShaderChunk.alphatest_fragment = markCut(THREE.ShaderChunk.alphatest_fragment);
for (const name of ['standard', 'physical']) THREE.ShaderLib[name].fragmentShader = cutLast(THREE.ShaderLib[name].fragmentShader);
