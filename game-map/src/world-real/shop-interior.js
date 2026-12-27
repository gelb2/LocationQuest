import * as THREE from 'three';
import { staged } from './stage-paint.js';
import { farShop } from './wall-far.js';

export const roomKinds = { shop: 0, parking: 1, hall: 2 };

/** Glass with a room behind it. `room` holds a seed, the width of the bay and the kind of room; uv is in metres. */
export function interiorMaterial() {
  const material = new THREE.MeshStandardMaterial({ name: 'Shop glass', color: '#0b0f10', roughness: .12, metalness: 0, envMapIntensity: 1.5 });
  const dusk = { value: 0 };
  material.userData.dusk = dusk;
  material.onBeforeCompile = shader => {
    shader.uniforms.dusk = dusk;
    shader.vertexShader = 'attribute vec3 room; varying vec3 vRoom; varying vec2 vSpot;\n' + shader.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\nvRoom = room; vSpot = uv;');
    shader.fragmentShader = `
      varying vec3 vRoom; varying vec2 vSpot; uniform float dusk;
      float pick(vec2 at) { return fract(sin(dot(at, vec2(41.3, 289.1))) * 24634.63); }
      vec3 interior(vec3 eye, vec3 face) {
        vec3 up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz), along = cross(face, up);
        vec3 ray = vec3(dot(-eye, along), dot(-eye, up), max(.02, dot(eye, face)));
        float seed = floor(vRoom.x + .5), width = vRoom.y, kind = floor(vRoom.z + .5);
        float high = kind > 1.5 ? 2.6 : 2.9, deep = kind > .5 ? 5.5 : 3.2 + 2.5 * pick(vec2(seed, 1.));
        vec2 at = vSpot;
        vec3 reach = vec3((ray.x > 0. ? width - at.x : at.x) / max(abs(ray.x), 1e-4), (ray.y > 0. ? high - at.y : at.y) / max(abs(ray.y), 1e-4), deep / ray.z);
        float t = min(reach.x, min(reach.y, reach.z));
        vec3 hit = vec3(at, 0.) + ray * t;
        float tone = pick(vec2(seed, 3.));
        vec3 wall = tone < .3 ? vec3(.62,.55,.44) : tone < .6 ? vec3(.66,.66,.62) : tone < .8 ? vec3(.42,.32,.23) : vec3(.40,.47,.45);
        if (kind > .5 && kind < 1.5) wall = vec3(.38,.37,.35);
        vec3 color = wall * .62;
        if (t == reach.y) {
          // Ceiling with rows of lamps, or the floor.
          vec2 lamp = abs(fract(vec2(hit.x / 1.6, hit.z / 1.4)) - .5);
          color = ray.y > 0. ? mix(wall * .8, vec3(1.9,1.8,1.55), step(lamp.x, .30) * step(lamp.y, .07) * step(kind, 1.5)) : mix(vec3(.24,.21,.18), vec3(.40,.39,.36), step(.5, tone));
        } else if (t == reach.z && kind < .5) {
          // Shelves of goods along the back wall.
          vec2 box = vec2(hit.x * 4.2, hit.y * 2.6), id = floor(box);
          float stocked = step(pick(vec2(seed, id.y + 7.)), .72) * step(hit.y, 2.2) * step(.3, hit.y);
          vec3 goods = mix(vec3(.75,.30,.22), vec3(.28,.42,.60), pick(id + seed));
          goods = mix(goods, vec3(.82,.76,.62), step(.45, pick(id * 1.7 + seed)));
          color = mix(color, goods * (.35 + .45 * step(.16, fract(box.y))) , stocked * step(.10, fract(box.x)));
        }
        color *= .82 - .46 * smoothstep(0., deep, hit.z);
        // Tables, counters and people, or parked cars, stand just inside.
        float slice = (kind > .5 ? 1.0 : .75 + .7 * tone) / ray.z;
        vec2 near = at + ray.xy * slice;
        if (slice < t && near.y > 0.) {
          if (kind > .5 && kind < 1.5) {
            float car = floor(near.x / 2.5), x = fract(near.x / 2.5) - .5;
            float body = step(abs(x), .37) * step(.28, near.y) * step(near.y, .88) + step(abs(x), .30 - .10 * smoothstep(.88,1.42,near.y)) * step(.88, near.y) * step(near.y, 1.42);
            vec3 paint = pick(vec2(car, seed)) < .5 ? vec3(.55) : pick(vec2(car, seed + 2.)) < .5 ? vec3(.10,.11,.13) : vec3(.30,.12,.10);
            if (pick(vec2(seed, car + 5.)) < .68 && body > 0.) color = near.y > .90 ? vec3(.05,.06,.07) : paint * (.5 + .4 * near.y);
          } else {
            float unit = floor(near.x / .8), tall = .55 + .5 * pick(vec2(unit, seed));
            float standing = step(.80, pick(vec2(seed, unit + 11.))) * step(abs(fract(near.x / .8) - .5), .26 - .10 * step(1.35, near.y)) * step(near.y, 1.66);
            if (kind < .5 && near.y < tall && pick(vec2(unit, seed + 4.)) < .58) color = mix(vec3(.20,.14,.10), wall * .5, pick(vec2(seed, unit)));
            else if (standing > 0.) color = near.y > 1.42 ? vec3(.16,.11,.09) : mix(vec3(.12,.15,.20), vec3(.34,.20,.17), pick(vec2(unit, seed + 9.)));
          }
        }
        // Film and posters on the glass itself.
        float film = kind < .5 ? step(.80, pick(vec2(seed, 21.))) * step(.75, at.y) * step(at.y, 1.12) : 0.;
        return mix(color, vec3(.62,.64,.62), film * .55);
      }
    ` + shader.fragmentShader.replace('#include <emissivemap_fragment>', `
      vec3 inside = interior(normalize(vViewPosition), normalize(vNormal));
      float kindGlow = vRoom.z > .5 && vRoom.z < 1.5 ? .34 : 1.;
      // The street and the sky show on the glass, more so at a flat angle.
      float slant = pow(1. - max(0., dot(normalize(vViewPosition), normalize(vNormal))), 2.2);
      // Across the street stand houses of different heights, with the sky above them.
      vec3 toward = inverseTransformDirection(reflect(-normalize(vViewPosition), normalize(vNormal)), viewMatrix);
      float bearing = atan(toward.z, toward.x) * 8., roofLine = .10 + .26 * pick(vec2(floor(bearing), 3.));
      vec3 house = mix(vec3(.13,.13,.125), vec3(.09,.06,.05), step(.7, pick(vec2(floor(bearing), 8.))));
      vec3 street = toward.y > roofLine ? mix(vec3(.62,.72,.78), vec3(.32,.48,.66), smoothstep(roofLine, .8, toward.y)) : house;
      street *= 1. - .86 * dusk;
      totalEmissiveRadiance = street * (.06 + .55 * slant) + (1. - .72 * slant) * inside * mix(.22, 1.05 * step(.16, fract(vRoom.x * .37)), dusk) * kindGlow;`);
  };
  return staged(material, 'trim', farShop(dusk));
}
