// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// three.js 가 드로우콜마다 되풀이하는 찾기와 올리기를 줄인다. 그리는 명령과 GPU에 있는 값은 그대로다.
// 글자가 하나라도 다르면 빌드를 멈춘다. three.js 를 올리면 여기부터 다시 본다.
import { colourEdits } from './three-colour-programs.mjs';
import { depthEdits } from './three-depth-programs.mjs';

/** 바꿀 글과 바뀐 글. 앞의 글은 파일에 한 번만 나와야 한다. */
export const edits = [
  // 1. 정점 버퍼의 기록을 배열에 직접 적는다. 그리는 도형의 속성마다 WeakMap 을 두 번씩 찾지 않는다.
  [`		return {
			buffer: buffer,
			type: type,
			bytesPerElement: array.BYTES_PER_ELEMENT,
			version: attribute.version,
			size: size
		};`, `		return attribute.gpuData = {
			buffer: buffer,
			type: type,
			bytesPerElement: array.BYTES_PER_ELEMENT,
			version: attribute.version,
			size: size,
			owner: buffers
		};`],
  [`	function get( attribute ) {

		if ( attribute.isInterleavedBufferAttribute ) attribute = attribute.data;

		return buffers.get( attribute );`, `	function get( attribute ) {

		if ( attribute.isInterleavedBufferAttribute ) attribute = attribute.data;

		const known = attribute.gpuData;
		if ( known !== undefined && known.owner === buffers ) return known;

		return buffers.get( attribute );`],
  [`			gl.deleteBuffer( data.buffer );

			buffers.delete( attribute );
`, `			gl.deleteBuffer( data.buffer );

			buffers.delete( attribute );
			attribute.gpuData = undefined;
`],
  [`	function update( attribute, bufferType ) {

		if ( attribute.isInterleavedBufferAttribute ) attribute = attribute.data;
`, `	function update( attribute, bufferType ) {

		if ( attribute.isInterleavedBufferAttribute ) attribute = attribute.data;

		const known = attribute.gpuData;
		if ( known !== undefined && known.owner === buffers && known.version >= attribute.version ) return;
`],
  // 2. 이번 그림에서 본 도형과 물체를 표에 넣지 않고 제 자리에 적는다.
  [`		if ( updateMap.get( buffergeometry ) !== frame ) {

			geometries.update( buffergeometry );

			updateMap.set( buffergeometry, frame );

		}`, `		if ( buffergeometry.seenFrame !== frame || buffergeometry.seenBy !== updateMap ) {

			geometries.update( buffergeometry );

			buffergeometry.seenFrame = frame;
			buffergeometry.seenBy = updateMap;

		}`],
  // 3. 정점 연결(VAO)은 도형마다 마지막에 쓴 둘을 먼저 본다. 치운 것이 하나라도 있으면 모두 다시 찾는다.
  [`		const wireframe = ( material.wireframe === true );

		let objectMap = bindingStates[ geometry.id ];
`, `		const wireframe = ( material.wireframe === true );

		const owner = ( object.isInstancedMesh === true ) ? object.id : 0;
		const near = geometry.nearState;
		if ( near !== undefined && near.epoch === epoch && near.program === program && near.objectId === owner && near.wireframe === wireframe ) return near;
		const next = geometry.nextState;
		if ( next !== undefined && next.epoch === epoch && next.program === program && next.objectId === owner && next.wireframe === wireframe ) {

			geometry.nearState = next;
			geometry.nextState = near;
			return next;

		}

		let objectMap = bindingStates[ geometry.id ];
`],
  [`			state = createBindingState( createVertexArrayObject() );
			stateMap[ wireframe ] = state;

		}

		return state;`, `			state = createBindingState( createVertexArrayObject() );
			stateMap[ wireframe ] = state;

		}

		state.epoch = epoch;
		state.program = program;
		state.objectId = owner;
		state.wireframe = wireframe;
		geometry.nextState = near;
		geometry.nearState = state;

		return state;`],
  [`	let currentState = defaultState;
	let forceUpdate = false;`, `	let currentState = defaultState;
	let forceUpdate = false;
	let epoch = {};`],
  [`	function deleteVertexArrayObject( vao ) {
`, `	function deleteVertexArrayObject( vao ) {

		epoch = {};
`],
  [`	function releaseStatesOfGeometry( geometry ) {
`, `	function releaseStatesOfGeometry( geometry ) {

		geometry.nearState = geometry.nextState = undefined;
`],
  // 4. 한 그림 안에서 셰이더를 다시 고를 때 카메라와 빛의 값은 그 셰이더에 이미 있다. 처음 고를 때만 올린다.
  [`			if ( state.useProgram( program.program ) ) {

				refreshProgram = true;
				refreshMaterial = true;
				refreshLights = true;

			}`, `			if ( _currentCamera !== camera ) _pass ++;

			if ( state.useProgram( program.program ) ) {

				refreshProgram = program.viewPass !== _pass;
				refreshMaterial = true;
				refreshLights = program.lightPass !== _pass;

			}

			program.viewPass = _pass;
			if ( materialProperties.needsLights ) program.lightPass = _pass;`],
  [`		let _currentCamera = null;

		const _currentViewport`, `		let _currentCamera = null;
		let _pass = 0;

		const _currentViewport`],
  // 5. 앞의 드로우콜과 재질이 같으면 그림자 지도는 이미 제 텍스처 칸에 묶여 있다. 뒤이어 텍스처 칸을 잡는 것(뼈대, 묶음 메시, 모양 바꿈, 직접 쓴 셰이더)은 칸의 차례가 어긋나지 않게 그대로 둔다.
  [`			if ( materialProperties.needsLights ) {

				// Set shadow map uniforms first to ensure they get the first texture units`, `			if ( materialProperties.needsLights && ( refreshMaterial || object.isSkinnedMesh || object.isBatchedMesh || object.morphTexture || morphTargetsCount > 0 || material.isShaderMaterial ) ) {

				// Set shadow map uniforms first to ensure they get the first texture units`],
  // 6. 장면을 훑을 때 메시인지부터 본다. 메시마다 무리·빛·스프라이트인지 네 번 묻지 않고, 자식이 없으면 바로 돌아온다.
  [`			if ( visible ) {

				if ( object.isGroup ) {

					groupOrder = object.renderOrder;

				} else if ( object.isLOD ) {`, `			if ( visible ) {

				const solid = object.isMesh === true;

				if ( ! solid && object.isGroup ) {

					groupOrder = object.renderOrder;

				} else if ( ! solid && object.isLOD ) {`],
  [`				} else if ( object.isLight ) {

					currentRenderState.pushLight( object );`, `				} else if ( ! solid && object.isLight ) {

					currentRenderState.pushLight( object );`],
  [`				} else if ( object.isSprite ) {

					const frustum = camera.isArrayCamera ? _frustumArray : _frustum;`, `				} else if ( ! solid && object.isSprite ) {

					const frustum = camera.isArrayCamera ? _frustumArray : _frustum;`],
  // 7. 드로우콜마다 올리는 행렬 셋은 견주기, 옮기기, 적어 두기를 한 번에 돌고, 이름표에서 매번 찾지 않는다.
  [`		if ( arraysEqual( cache, elements ) ) return;

		mat4array.set( elements );

		gl.uniformMatrix4fv( this.addr, false, mat4array );

		copyArray( cache, elements );`, `		let at = 0;
		if ( cache.length === 16 ) while ( at < 16 && cache[ at ] === elements[ at ] ) at ++;
		if ( at === 16 ) return;

		for ( let i = 0; i < 16; i ++ ) mat4array[ i ] = cache[ i ] = elements[ i ];

		gl.uniformMatrix4fv( this.addr, false, mat4array );`],
  [`		if ( arraysEqual( cache, elements ) ) return;

		mat3array.set( elements );

		gl.uniformMatrix3fv( this.addr, false, mat3array );

		copyArray( cache, elements );`, `		let at = 0;
		if ( cache.length === 9 ) while ( at < 9 && cache[ at ] === elements[ at ] ) at ++;
		if ( at === 9 ) return;

		for ( let i = 0; i < 9; i ++ ) mat3array[ i ] = cache[ i ] = elements[ i ];

		gl.uniformMatrix3fv( this.addr, false, mat3array );`],
  [`			this.seq = shadowSamplers.concat( otherUniforms );

		}
`, `			this.seq = shadowSamplers.concat( otherUniforms );

		}

		this.modelView = this.map.modelViewMatrix;
		this.normal = this.map.normalMatrix;
		this.model = this.map.modelMatrix;
`],
  [`			p_uniforms.setValue( _gl, 'modelViewMatrix', object.modelViewMatrix );
			p_uniforms.setValue( _gl, 'normalMatrix', object.normalMatrix );
			p_uniforms.setValue( _gl, 'modelMatrix', object.matrixWorld );`, `			if ( p_uniforms.modelView !== undefined ) p_uniforms.modelView.setValue( _gl, object.modelViewMatrix );
			if ( p_uniforms.normal !== undefined ) p_uniforms.normal.setValue( _gl, object.normalMatrix );
			if ( p_uniforms.model !== undefined ) p_uniforms.model.setValue( _gl, object.matrixWorld );`],
  // 8. 정점 연결에 적힌 속성은 이름 차례의 배열로도 적어 두고, 드로우콜마다 그 배열과 도형만 견준다.
  [`		const cachedAttributes = currentState.attributes;
		const geometryAttributes = geometry.attributes;

		let attributesNum = 0;
`, `		const cachedAttributes = currentState.attributes;
		const geometryAttributes = geometry.attributes;

		const names = currentState.names;

		if ( names !== undefined ) {

			const kept = currentState.kept;

			for ( let i = 0; i < names.length; i ++ ) {

				let attribute = geometryAttributes[ names[ i ] ];

				if ( attribute === undefined ) {

					if ( names[ i ] === 'instanceMatrix' && object.instanceMatrix ) attribute = object.instanceMatrix;
					if ( names[ i ] === 'instanceColor' && object.instanceColor ) attribute = object.instanceColor;

				}

				if ( kept[ i ] !== attribute ) return true;

			}

			return currentState.index !== index;

		}

		let attributesNum = 0;
`],
  [`				cache[ name ] = data;

				attributesNum ++;

			}

		}
`, `				cache[ name ] = data;
				names.push( name );
				kept.push( attribute );
				plain = plain && data.data === undefined;

				attributesNum ++;

			}

		}

		// 여러 속성이 배열 하나를 나눠 쓰는 도형은 배열이 바뀌었는지까지 원래대로 본다.
		currentState.names = plain ? names : undefined;
		currentState.kept = kept;
`],
  [`		const cache = {};
		const attributes = geometry.attributes;
		let attributesNum = 0;
`, `		const cache = {}, names = [], kept = [];
		let plain = true;
		const attributes = geometry.attributes;
		let attributesNum = 0;
`],
  // 9. 점광이 하나도 없는 그림과 `renderer.pointLightSlots` 개인 그림은 셰이더 하나를 함께 쓴다. 그 수는 공용 값 묶음을 단 렌더러에만 있다(world-real/frame-values.js).
  //    표준 재질과 램버트는 점광을 묶음에서 읽고, 묶음에 적힌 수가 0이면 셰이더가 계산을 건너뛴다. 빛을 받지 않는 재질은 점광을 읽지 않는다.
  //    점광을 유니폼으로 따로 받는 재질, 그림자를 던지는 점광, 해가 없는 장면, 그 밖의 수는 원래대로 가른다.
  [`			numPointLights: lights.point.length,`, `			numPointLights: pointPlaces( material, lights ),`],
  [`	function getProgramCacheKey( parameters ) {
`, `	function pointPlaces( material, lights ) {

		const count = lights.point.length, places = renderer.pointLightSlots;

		if ( places === undefined || ( count !== 0 && count !== places ) || lights.pointShadowMap.length > 0 ) return count;
		if ( material.isMeshStandardMaterial || material.isMeshLambertMaterial ) return lights.directional.length > 0 ? places : count;
		if ( material.isMeshPhongMaterial || material.isMeshToonMaterial || material.isShadowMaterial || material.lights === true ) return count;
		return 0;

	}

	function getProgramCacheKey( parameters ) {
`],
  // 10. 깊이와 무관한 값만 다른 깊이 재질은 셰이더 하나를 함께 쓴다.
  ...depthEdits,
  // 11. 표시한 불투명 재질은 꼭짓점 색이 세 칸이든 네 칸이든 셰이더 하나를 함께 쓴다.
  ...colourEdits,
];

/** three.js 의 `build/three.module.js` 글을 고친 글. `list` 를 주면 그 항목만 고친다. */
export function lighten(code, list = edits) {
  for (const [from, to] of list) {
    const at = code.indexOf(from);
    if (at < 0 || code.indexOf(from, at + 1) >= 0) throw new Error('three.js 에서 바꿀 부분을 한 곳으로 찾지 못했습니다: ' + from.trim().split('\n')[0]);
    code = code.slice(0, at) + to + code.slice(at + from.length);
  }
  return code;
}

export const lighterThree = () => ({
  name: 'lighter-three',
  transform(code, id) { return /\/three\/build\/three\.module\.js$/.test(id.split('?')[0]) ? { code: lighten(code), map: null } : null; },
});
