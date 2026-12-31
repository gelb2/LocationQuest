// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// 불투명한 기본 깊이 재질이 깊이와 무관한 값 때문에 셰이더를 여러 벌 엮지 않게 한다.
// ShaderLib.depth 는 그림의 색을 diffuseColor 에만 곱하고, 알파로 버리는 처리가 없으면 그 값을 쓰지 않는다. 색과 그리는 면은 읽지 않는다.
// 빛과 그림자의 수, 그림자를 받는지도 읽지 않는다. 깊이 재질은 빛의 값을 받지 않아(materialNeedsLights) setProgram 도 이 수를 견주지 않는다.
// 재질의 값은 고치지 않는다. 앞뒤 면은 three.js 가 재질의 side 로 전처럼 GPU 에 알린다.
// onBeforeCompile 은 three.js 의 것이거나, 아래 값을 읽지 않는 것을 확인하고 함수에 `plainDepth = true` 를 적은 것만 받는다. 나머지는 원래대로 엮는다.

/** 바꿀 글과 바뀐 글. three-frame-cost.mjs 가 다른 항목과 함께 적용한다. */
export const depthEdits = [
  [`	const _activeChannels = new Set();
`, `	const _activeChannels = new Set();
	const _depthUnused = [ 'map', 'mapUv', 'decodeVideoTexture', 'vertexUv1s', 'vertexUv2s', 'vertexUv3s', 'vertexColors', 'vertexAlphas', 'instancingColor', 'doubleSided', 'flipSided', 'shadowMapEnabled' ];
	const _depthUnlit = [ 'numSunLights', 'numDirLights', 'numPointLights', 'numSpotLights', 'numSpotLightMaps', 'numRectAreaLights', 'numHemiLights', 'numSunLightShadows', 'numDirLightShadows', 'numPointLightShadows', 'numSpotLightShadows', 'numSpotLightShadowsWithMaps', 'numLightProbes', 'numLightProbeGrids' ];
`],
  [`		_activeChannels.clear();

		return parameters;

	}
`, `		_activeChannels.clear();

		if ( isPlainDepth( material, parameters ) === true ) {

			for ( let i = 0; i < _depthUnused.length; i ++ ) parameters[ _depthUnused[ i ] ] = false;
			for ( let i = 0; i < _depthUnlit.length; i ++ ) parameters[ _depthUnlit[ i ] ] = 0;

		}

		return parameters;

	}

	function isPlainDepth( material, parameters ) {

		return material.isMeshDepthMaterial === true &&
			( material.onBeforeCompile === MeshDepthMaterial.prototype.onBeforeCompile || material.onBeforeCompile.plainDepth === true ) &&
			parameters.depthPacking === 3200 && parameters.opaque === true && parameters.defines === undefined &&
			parameters.alphaTest === false && parameters.alphaHash === false && parameters.alphaMap === false && parameters.displacementMap === false &&
			parameters.skinning === false && parameters.batching === false && parameters.instancingMorph === false && parameters.morphTargetsCount === 0 &&
			parameters.numClippingPlanes === 0;

	}
`],
  // 재선택을 가르는 두 값은 셰이더의 값 대신 물체에서 읽는다. setProgram 이 견주는 값과 어긋나면 드로우콜마다 셰이더를 다시 고른다.
  [`					updateCommonMaterialProperties( material, parameters );

					return program;
`, `					updateCommonMaterialProperties( material, parameters, object );

					return program;
`],
  [`			updateCommonMaterialProperties( material, parameters );

			// store the light setup`, `			updateCommonMaterialProperties( material, parameters, object );

			// store the light setup`],
  [`		function updateCommonMaterialProperties( material, parameters ) {
`, `		function updateCommonMaterialProperties( material, parameters, object ) {

			const color = object.geometry.attributes.color;
`],
  [`			materialProperties.instancingColor = parameters.instancingColor;
`, `			materialProperties.instancingColor = object.isInstancedMesh === true && object.instanceColor !== null;
`],
  [`			materialProperties.vertexAlphas = parameters.vertexAlphas;
`, `			materialProperties.vertexAlphas = material.vertexColors === true && !! color && color.itemSize === 4;
`],
];
