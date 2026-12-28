// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// 꼭짓점 색이 세 칸인 도형과 네 칸인 도형이 셰이더 하나를 함께 쓰게 한다.
// 셰이더가 색을 vec4 로 받으면 WebGL 은 세 칸짜리 버퍼의 빈 넷째 값을 1로 채운다. 네 칸 셰이더의 `vColor *= color` 는 그때 세 칸 셰이더의 `vColor.rgb *= color` 와 값이 같다.
// 버퍼와 정점 연결은 고치지 않는다. three.js 는 칸 수를 셰이더가 아니라 도형에서 읽어 GPU 에 알린다.
// `userData.opaqueColour = true` 를 적은 재질만 받는다. 덧댄 글이 `color` 와 USE_COLOR_ALPHA 를 직접 읽지 않는 것을 확인하고 적는다.

/** 바꿀 글과 바뀐 글. three-frame-cost.mjs 가 다른 항목과 함께 적용한다. setProgram 이 견주는 값은 three-depth-programs.mjs 가 도형에서 읽으므로 드로우콜마다 다시 고르지 않는다. */
export const colourEdits = [
  [`			vertexAlphas: material.vertexColors === true && !! geometry.attributes.color && geometry.attributes.color.itemSize === 4,
`, `			vertexAlphas: ( material.vertexColors === true && !! geometry.attributes.color && geometry.attributes.color.itemSize === 4 ) || fillsAlpha( material, geometry ),
`],
  [`	function getProgramCacheKey( parameters ) {
`, `	function fillsAlpha( material, geometry ) {

		if ( material.userData.opaqueColour !== true || material.vertexColors !== true ) return false;

		const color = geometry.attributes.color;

		if ( color === undefined || color.itemSize !== 3 ) return false;

		// cut-buffers.js 는 조각의 배열을 GPU 에만 둔다. GL_FLOAT 세 칸도 마지막 값은 1 이다.
		const rgb = color.isGLBufferAttribute === true
			? color.type === 0x1406 && color.elementSize === 4 && color.normalized === false
			: color.isBufferAttribute === true && color.gpuType !== IntType && ! ( color.array instanceof Int32Array ) && ! ( color.array instanceof Uint32Array );

		return rgb &&
			geometry.morphAttributes.color === undefined &&
			material.transparent === false && material.blending === NormalBlending &&
			! ( material.alphaTest > 0 ) && material.alphaHash !== true && material.alphaToCoverage === false;

	}

	function getProgramCacheKey( parameters ) {
`],
];
