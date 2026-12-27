// 정본: [유닛의 그림자](../../../design/BATTLE-CANON.md#유닛의-그림자)
// 적과 잔해의 그림자는 따로 지어 둔, 세모가 적은 도형(game-mode/src/enemies/shades.json)이 드리운다.
// 모든 기종의 세모를 표 하나에 담아 기종이 섞여도 한 번에 그린다. 셰이더가 정점의 번호와 기종의 줄로 세모를 찾고 자세 표(unit-draw-pose.js)로 옮긴다.
import * as T from 'three';
import made from '../../../game-mode/src/enemies/shades.json' with { type: 'json' };
import { castLayer, stillLayer } from '../shared/unit-layers.js';

const ids = Object.keys(made);
/** 도형의 무리 이름과 게임의 물체(factory/unit.js). */
const groups = { root: 'root', body: 'bodyPivot', turret: 'turretGrp', gun: 'barrelRecoilGrp', chin: 'chinGunGrp', rotor: 'mainRotor', rotorUpper: 'upperRotor', tail: 'tailRotor' };
const objectOf = (unit, name) => {
  const [, list, at] = /^(bomb|leadingEdge)(\d+)$/.exec(name) ?? [];
  return list ? unit[list === 'bomb' ? 'pylonBombs' : 'leadingEdges'][at] : unit[groups[name]];
};

const vertex = `
uniform highp sampler2D poses;
uniform highp isampler2D shapes;
attribute vec2 place;
void main() {
  // position.x 는 정점의 번호, place 는 자세 표의 줄과 기종의 줄이다. 도형은 1cm 정수와 무리의 번호로 적혀 있다.
  ivec4 corner = texelFetch( shapes, ivec2( int( position.x + 0.5 ), int( place.y + 0.5 ) ), 0 );
  int line = int( place.x + 0.5 ), at = 1 + 3 * corner.w;
  vec4 spot = vec4( vec3( corner.xyz ) * 0.01, 1.0 );
  gl_Position = projectionMatrix * modelViewMatrix * vec4( dot( texelFetch( poses, ivec2( at, line ), 0 ), spot ), dot( texelFetch( poses, ivec2( at + 1, line ), 0 ), spot ), dot( texelFetch( poses, ivec2( at + 2, line ), 0 ), spot ), 1.0 );
}`;

/** `shapes`(적어 둔 도형 { at, tri }의 목록)마다 한 줄, 정점마다 한 칸 [x, y, z, 무리]인 표와 그것을 그리는 도형. 세모가 모자라는 줄의 남는 칸은 한 점에 모여 화소가 생기지 않는다. */
export function shadeSheet(shapes, poses, own) {
  const width = Math.max(...shapes.map(({ tri }) => tri.length)), cells = new Int16Array(shapes.length * width * 4);
  const table = own(new T.DataTexture(cells, width, shapes.length, T.RGBAIntegerFormat, T.ShortType)), geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.BufferAttribute(Uint16Array.from({ length: width }, (_, i) => i), 1));
  // 그림자 층은 장면이 정한 재질 하나로 그린다. 자세를 따르려면 이 재질을 써야 한다.
  const paint = Object.assign(own(new T.ShaderMaterial({ name: 'Unit shades', side: T.DoubleSide, colorWrite: false, uniforms: { poses: { value: poses }, shapes: { value: table } }, vertexShader: vertex, fragmentShader: 'void main() {}' })), { allowOverride: false });
  return {
    width, geometry, paint,
    /** `boneAt` 은 도형의 무리마다 자세 표에 적히는 차례다. */
    write(line, boneAt) {
      const { at, tri } = shapes[line], from = line * width * 4;
      for (const [i, corner] of tri.entries()) {
        for (let k = 0; k < 3; k++) cells[from + i * 4 + k] = at[corner * 4 + k];
        cells[from + i * 4 + 3] = boneAt[at[corner * 4 + 3]];
      }
      table.needsUpdate = true;
    },
  };
}

/** 그림자의 목록 넷. `near` 와 `far` 는 움직이는 기체의 가까운 도형과 먼 도형, `still` 과 `newly` 는 사본에 얹는 멈춘 잔해(shadow.js)다. `rows` 는 자세 표의 줄 수다. */
export function unitShades({ rows, poses, lists: { make, put }, own }) {
  const [close, wide] = ['near', 'far'].map(part => shadeSheet(ids.map(id => made[id][part]), poses, own));
  function listOf({ width, geometry, paint }, name, layer) {
    const list = make(rows);
    put(list, geometry, 0, width, paint, 'Unit shadows ' + name, false, layer);
    return list;
  }
  const near = listOf(close, 'near', castLayer), far = listOf(wide, 'far', castLayer), still = listOf(wide, 'still', stillLayer), newly = listOf(wide, 'new', 0);
  // 새로 얹는 층은 그림자가 그때만 켠다.
  for (const mesh of newly.meshes) mesh.layers.disableAll();
  return {
    near, far, still, newly, all: [near, far, still, newly],
    /** 기종의 도형을 표에 적고 줄 번호를 준다. `unit` 은 한 사본, `bones` 는 자세 표에 적히는 무리의 차례다. */
    write(id, unit, bones) {
      if (!made[id]) throw new Error('그림자 도형이 없는 기종입니다: ' + id);
      const boneAt = made[id].bones.map(name => bones.indexOf(objectOf(unit, name)));
      if (boneAt.includes(-1)) throw new Error('그림자 도형의 무리가 게임에 없습니다: ' + id);
      const line = ids.indexOf(id);
      close.write(line, boneAt); wide.write(line, boneAt);
      return line;
    },
  };
}
