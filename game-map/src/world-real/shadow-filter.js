// 정본: [렌더링 전략](../../../design/RENDERING-STRATEGY-CANON.md#그림자)
import * as THREE from 'three';

/* The sun's shadow edge: a 3×3 quadratic B-spline over the shadow map's texels instead of five turned taps of noise.
 * The weights of the three texels in each direction are split into two pairs, so four hardware-filtered comparisons give the same nine-texel sum.
 * Each tap compares at the depth the receiving plane has under it (its slope from the screen derivatives), clamped, so slopes neither speckle nor float. */
const vogel = /vec2 texelSize = vec2\( 1\.0 \) \/ shadowMapSize;\s*vec2 radius = shadowRadius \* texelSize;[\s\S]*?\) \* 0\.2;/;
if (!vogel.test(THREE.ShaderChunk.shadowmap_pars_fragment)) throw new Error('three.js shadow chunk changed: shadow-filter.js needs updating');
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(vogel, `
        vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
        vec2 coord = shadowCoord.xy * shadowMapSize - 0.5, cell = floor( coord + 0.5 ), f = coord - cell;
        vec2 w0 = 0.5 * ( 0.5 - f ) * ( 0.5 - f ), w1 = 0.75 - f * f, w2 = 0.5 * ( 0.5 + f ) * ( 0.5 + f );
        vec2 lowWeight = w0 + 0.5 * w1, highWeight = w2 + 0.5 * w1;
        vec2 low = ( cell - 0.5 + 0.5 * w1 / lowWeight ) * texelSize, high = ( cell + 0.5 + w2 / highWeight ) * texelSize;
        vec2 slopeA = shadowSlope;
        // About 1.5 m of the sun's depth range at the usual shadow area: grazing ground stops there instead of lifting off its shadow.
        const float clampDepth = 0.0015;
        #define SHADOW_TAP( at ) texture( shadowMap, vec3( at, shadowCoord.z + clamp( dot( ( at ) - shadowCoord.xy, slopeA ), -clampDepth, clampDepth ) ) )
        shadow = lowWeight.x * lowWeight.y * SHADOW_TAP( low ) + highWeight.x * lowWeight.y * SHADOW_TAP( vec2( high.x, low.y ) )
          + lowWeight.x * highWeight.y * SHADOW_TAP( vec2( low.x, high.y ) ) + highWeight.x * highWeight.y * SHADOW_TAP( high );
        #undef SHADOW_TAP`);
// The receiving plane's depth slope comes from screen derivatives, taken before any branch so the whole quad agrees.
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
  'bool inFrustum = shadowCoord.x >= 0.0',
  `vec3 shadowDx = dFdx( shadowCoord.xyz ), shadowDy = dFdy( shadowCoord.xyz );
      float shadowDet = shadowDx.x * shadowDy.y - shadowDx.y * shadowDy.x;
      vec2 shadowSlope = abs( shadowDet ) > 1e-12 ? vec2( shadowDy.y * shadowDx.z - shadowDx.y * shadowDy.z, shadowDx.x * shadowDy.z - shadowDy.x * shadowDx.z ) / shadowDet : vec2( 0.0 );
      bool inFrustum = shadowCoord.x >= 0.0`);
