export const glowGlsl = 'float glowAt(vec2 edge, vec3 ray, float dark) { return smoothstep(dark, .95, dot(vec3(edge * 1.3, .88), ray)); }';
