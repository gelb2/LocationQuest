// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// three.js 가 드로우콜마다 되풀이하는 찾기와 올리기를 줄인다. 그리는 명령과 GPU에 있는 값은 그대로다.
// 글자가 하나라도 다르면 빌드를 멈춘다. three.js 를 올리면 여기부터 다시 본다.

/** 바꿀 글과 바뀐 글. 앞의 글은 파일에 한 번만 나와야 한다. */
const edits = [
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
];

/** three.js 의 `build/three.module.js` 글을 고친 글. */
export function lighten(code) {
  for (const [from, to] of edits) {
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
