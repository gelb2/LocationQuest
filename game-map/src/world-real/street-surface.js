/** Colours of every paved way. The ground, the bridge approaches and the surveyed street share them, so their joints do not show. */
export const pavingColors = `
  // across and down are the change of meters from one pixel to the next, so the colour can be asked for inside a branch.
  // 이음매(lines)는 그림을 더 읽지 않으므로 결과 자갈(close)을 읽지 않는 먼 땅에도 남긴다.
  vec3 asphaltColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, float lane, float close, float lines) {
    const mat2 turned = mat2(.91,-.41,.41,.91), stoneTurn = mat2(.8,-.6,.6,.8);
    vec4 wide = textureGrad(detail, meters / 61., across / 61., down / 61.);
    vec4 worn = textureGrad(detail, turned * meters / 17. + wide.rg * .2, turned * across / 17., turned * down / 17.);
    vec3 tone = mix(vec3(.071,.073,.077), vec3(.142,.138,.130), lane);
    // Patches of newer surface and the loose grain between them.
    float relaid = smoothstep(.50,.53, wide.b * .6 + worn.r * .4);
    tone *= mix(1.06, .88, relaid * (.35 + .65 * lane));
    tone *= .86 + .28 * worn.r;
    if (lines <= 0.) return tone;
    // Long seams where one strip of asphalt meets the next.
    float seam = 1. - .30 * (1. - smoothstep(.004, .016, abs(fract(meters.x * .081 + wide.r * .06) - .5))) * step(.4, worn.b) * lines;
    if (close <= 0.) return tone * seam;
    float grain = textureGrad(detail, meters / 2.3, across / 2.3, down / 2.3).r;
    tone *= seam * (1. + (grain - .5) * .42 * close);
    // The stones in the mix show from a few steps away.
    float step0 = 1. - smoothstep(.006, .035, max(length(across), length(down)));
    if (step0 <= 0.) return tone;
    float mixed = textureGrad(detail, stoneTurn * meters / .58, stoneTurn * across / .58, stoneTurn * down / .58).g;
    return tone * (1. + (mixed - .5) * 1.5 * step0);
  }
  vec3 asphaltColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, float lane, float close) { return asphaltColor(detail, meters, across, down, lane, close, close); }
  vec3 paverColor(sampler2D detail, vec2 meters, vec2 across, vec2 down, float close) {
    vec2 row = meters * vec2(2.5, 5.);
    row.x += step(.5, fract(row.y * .5)) * .5;
    vec2 block = fract(row), id = floor(row);
    float pick = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
    // Grey blocks with one red one in six.
    vec3 tone = mix(vec3(.345,.332,.305), vec3(.300,.200,.150), step(.83, pick) * .75);
    tone = mix(vec3(.338,.312,.280), tone * (.88 + .24 * fract(pick * 9.)), close);
    float joint = max(step(block.x, .05), step(block.y, .09));
    return tone * (1. - .40 * joint * close) * (.90 + .20 * textureGrad(detail, meters / 9., across / 9., down / 9.).r);
  }
`;
