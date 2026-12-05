/** Colours of every paved way. The ground, the bridge approaches and the surveyed street share them, so their joints do not show. */
export const pavingColors = `
  vec3 asphaltColor(sampler2D detail, vec2 meters, float lane, float close) {
    vec4 wide = texture2D(detail, meters / 61.);
    vec4 worn = texture2D(detail, mat2(.91,-.41,.41,.91) * meters / 17. + wide.rg * .2);
    float grain = texture2D(detail, meters / 2.3).r;
    vec3 tone = mix(vec3(.071,.073,.077), vec3(.142,.138,.130), lane);
    // Patches of newer surface and the loose grain between them.
    float relaid = smoothstep(.50,.53, wide.b * .6 + worn.r * .4);
    tone *= mix(1.06, .88, relaid * (.35 + .65 * lane));
    // Long seams where one strip of asphalt meets the next.
    float seam = smoothstep(.016, .004, abs(fract(meters.x * .081 + wide.r * .06) - .5)) * step(.4, worn.b);
    tone *= 1. - .30 * seam * close;
    // The stones in the mix show from a few steps away.
    float mixed = texture2D(detail, mat2(.8,-.6,.6,.8) * meters / .58).g;
    float step0 = 1. - smoothstep(.006, .035, max(length(dFdx(meters)), length(dFdy(meters))));
    return tone * (.86 + .28 * worn.r) * (1. + (grain - .5) * .42 * close) * (1. + (mixed - .5) * 1.5 * step0);
  }
  vec3 paverColor(sampler2D detail, vec2 meters, float close) {
    vec2 row = meters * vec2(2.5, 5.);
    row.x += step(.5, fract(row.y * .5)) * .5;
    vec2 block = fract(row), id = floor(row);
    float pick = fract(sin(dot(id, vec2(12.99, 78.23))) * 43758.5);
    // Grey blocks with one red one in six.
    vec3 tone = mix(vec3(.345,.332,.305), vec3(.300,.200,.150), step(.83, pick) * .75);
    tone = mix(vec3(.338,.312,.280), tone * (.88 + .24 * fract(pick * 9.)), close);
    float joint = max(step(block.x, .05), step(block.y, .09));
    return tone * (1. - .40 * joint * close) * (.90 + .20 * texture2D(detail, meters / 9.).r);
  }
`;
