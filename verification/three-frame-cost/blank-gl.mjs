// 정본: [three.js의 한 장 계산](../../design/RENDERING-STRATEGY-CANON.md#threejs의-한-장-계산)
// three.js 가 실제로 그리게 하는 빈 WebGL2. 셰이더 글의 #if 를 풀어 살아 있는 유니폼과 속성을 알려 주고, `log` 가 배열이면 명령을 적는다.
const enums = new Map();
const num = name => { if (!enums.has(name)) enums.set(name, 0x20000 + enums.size); return enums.get(name) };
const types = { float: 'FLOAT', vec2: 'FLOAT_VEC2', vec3: 'FLOAT_VEC3', vec4: 'FLOAT_VEC4', mat3: 'FLOAT_MAT3', mat4: 'FLOAT_MAT4', int: 'INT', bool: 'BOOL', sampler2D: 'SAMPLER_2D', sampler3D: 'SAMPLER_3D', samplerCube: 'SAMPLER_CUBE', sampler2DShadow: 'SAMPLER_2D_SHADOW', sampler2DArray: 'SAMPLER_2D_ARRAY', ivec2: 'INT_VEC2', uint: 'UNSIGNED_INT' };
// three 가 숫자로 견주는 형식
const real = { FLOAT: 0x1406, FLOAT_VEC2: 0x8b50, FLOAT_VEC3: 0x8b51, FLOAT_VEC4: 0x8b52, FLOAT_MAT3: 0x8b5b, FLOAT_MAT4: 0x8b5c, INT: 0x1404, BOOL: 0x8b56, SAMPLER_2D: 0x8b5e, SAMPLER_3D: 0x8b5f, SAMPLER_CUBE: 0x8b60, SAMPLER_2D_SHADOW: 0x8b62, SAMPLER_2D_ARRAY: 0x8dc1, INT_VEC2: 0x8b53, UNSIGNED_INT: 0x1405, SAMPLER_CUBE_SHADOW: 0x8dc5, SAMPLER_2D_ARRAY_SHADOW: 0x8dc4 };
/** 셰이더 글의 #if 를 풀어 남는 코드와 정의. */
export function live(text) {
  const macros = new Map(), out = [], stack = [], on = () => stack.every(s => s.on);
  const truth = expr => { let e = expr.replace(/\/\/.*$/, '').replace(/defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)/g, (_, a, b) => macros.has(a ?? b) ? '1' : '0'); for (let i = 0; i < 6; i++) e = e.replace(/[A-Za-z_]\w*/g, w => macros.get(w) || '0'); return !!(0, eval)(e.replace(/[^\d\s()&|!<>=+\-*/.]/g, '')) };
  for (const line of text.split('\n')) {
    const m = line.match(/^\s*#\s*(\w+)\s*(.*)$/);
    if (!m) { if (on()) out.push(line); continue }
    const [, word, rest] = m;
    if (word === 'ifdef') stack.push({ on: macros.has(rest.trim().split(/\s/)[0]) }), stack.at(-1).was = stack.at(-1).on;
    else if (word === 'ifndef') stack.push({ on: !macros.has(rest.trim().split(/\s/)[0]) }), stack.at(-1).was = stack.at(-1).on;
    else if (word === 'if') { const t = on() && truth(rest); stack.push({ on: t, was: t }) }
    else if (word === 'elif') { const s = stack.at(-1); s.on = false; s.on = !s.was && truth(rest); s.was ||= s.on }
    else if (word === 'else') { const s = stack.at(-1); s.on = !s.was; s.was = true }
    else if (word === 'endif') stack.pop();
    else if (word === 'define' && on()) { const d = rest.match(/^(\w+)(\([^)]*\))?\s*(.*)$/); if (d && !d[2]) macros.set(d[1], d[3].trim() || '1') }
    else if (word === 'undef' && on()) macros.delete(rest.trim());
  }
  return { code: out.join('\n').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, ''), macros };
}
export function makeGl(width = 64, height = 32) {
  const gl = { log: null, canvas: { width, height, style: {}, addEventListener() {}, removeEventListener() {} }, drawingBufferWidth: width, drawingBufferHeight: height, drawingBufferColorSpace: 'srgb' };
  let ids = 0;
  const say = (name, args) => { if (gl.log) gl.log.push(name + '(' + args.map(a => a === null || a === undefined ? String(a) : a.gid ? '#' + a.gid : ArrayBuffer.isView(a) ? '[' + (a.length > 64 ? a.length + '개' : [...a].map(v => +v.toFixed?.(6)).join(' ')) + ']' : typeof a === 'object' ? '{}' : a).join(',') + ')') };
  const names = ['activeTexture', 'attachShader', 'bindAttribLocation', 'bindBuffer', 'bindBufferBase', 'bindFramebuffer', 'bindRenderbuffer', 'bindTexture', 'bindVertexArray', 'blendColor', 'blendEquation', 'blendEquationSeparate', 'blendFunc', 'blendFuncSeparate', 'blitFramebuffer', 'bufferData', 'bufferSubData', 'clear', 'clearColor', 'clearDepth', 'clearStencil', 'clearBufferfv', 'clearBufferiv', 'clearBufferuiv', 'colorMask', 'compileShader', 'cullFace', 'deleteBuffer', 'deleteShader', 'deleteTexture', 'deleteProgram', 'deleteVertexArray', 'depthFunc', 'depthMask', 'detachShader', 'disable', 'disableVertexAttribArray', 'drawArrays', 'drawArraysInstanced', 'drawBuffers', 'drawElements', 'drawElementsInstanced', 'enable', 'enableVertexAttribArray', 'finish', 'flush', 'framebufferRenderbuffer', 'framebufferTexture2D', 'frontFace', 'generateMipmap', 'invalidateFramebuffer', 'lineWidth', 'pixelStorei', 'polygonOffset', 'readBuffer', 'renderbufferStorage', 'renderbufferStorageMultisample', 'scissor', 'stencilFunc', 'stencilMask', 'stencilOp', 'texImage2D', 'texImage3D', 'texParameterf', 'texParameteri', 'texStorage2D', 'texStorage3D', 'texSubImage2D', 'texSubImage3D', 'uniform1f', 'uniform1fv', 'uniform1i', 'uniform1iv', 'uniform2f', 'uniform2fv', 'uniform3f', 'uniform3fv', 'uniform4f', 'uniform4fv', 'uniform2i', 'uniform2iv', 'uniform3i', 'uniform1ui', 'uniformMatrix2fv', 'uniformMatrix3fv', 'uniformMatrix4fv', 'useProgram', 'vertexAttrib1fv', 'vertexAttrib2fv', 'vertexAttrib3fv', 'vertexAttrib4fv', 'vertexAttribDivisor', 'vertexAttribIPointer', 'vertexAttribPointer', 'viewport', 'uniformBlockBinding', 'copyTexSubImage2D'];
  for (const name of names) gl[name] = (...args) => { if (gl.log) say(name, args) }
  for (const kind of ['Buffer', 'Framebuffer', 'Renderbuffer', 'Texture', 'VertexArray', 'Shader', 'Program', 'Query', 'Sampler']) gl['create' + kind] = () => ({ gid: ++ids });
  Object.assign(gl, {
    getContextAttributes: () => ({ alpha: false }), getExtension: () => null, getSupportedExtensions: () => [], isContextLost: () => false,
    getParameter: name => name === num('VERSION') ? 'WebGL 2.0' : name === num('SCISSOR_BOX') || name === num('VIEWPORT') ? new Int32Array([0, 0, width, height]) : name === num('MAX_TEXTURE_SIZE') ? 4096 : 16,
    getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }), getProgramInfoLog: () => '', getShaderInfoLog: () => '', getShaderParameter: () => true, checkFramebufferStatus: () => num('FRAMEBUFFER_COMPLETE'), getError: () => 0,
    shaderSource(shader, text) { shader.text = text }, attachShader(program, shader) { (program.texts ??= []).push(shader.text) },
    linkProgram(program) {
      const parts = program.texts.map(live), code = parts.map(p => p.code).join('\n'), macros = new Map(parts.flatMap(p => [...p.macros])), size = s => s ? +(macros.get(s) ?? s) || Number((0, eval)(s.replace(/[A-Za-z_]\w*/g, w => macros.get(w) ?? '1'))) : 0;
      const structs = new Map([...code.matchAll(/struct\s+(\w+)\s*\{([^}]*)\}/g)].map(m => [m[1], [...m[2].matchAll(/(?:\w+\s+)?(\w+)\s+(\w+)\s*;/g)].map(f => [f[1], f[2]])])), uniforms = new Map();
      for (const m of code.matchAll(/uniform\s+(?:highp |mediump |lowp )?(\w+)\s+(\w+)\s*(?:\[\s*([^\]]+?)\s*\])?\s*;/g)) {
        const [, type, name, count] = m; if ((code.match(new RegExp('\\b' + name + '\\b', 'g')) ?? []).length < 2) continue;
        const n = size(count); if (count && !n) continue;
        if (types[type]) uniforms.set(name, { name: count ? name + '[0]' : name, type: real[types[type]], size: n || 1 });
        else for (let i = 0; i < (n || 1); i++) for (const [t, f] of structs.get(type) ?? []) uniforms.set(`${name}${i}${f}`, { name: `${name}${count ? `[${i}]` : ''}.${f}`, type: real[types[t]], size: 1 });
      }
      program.uniforms = [...uniforms.values()]; program.attributes = [...new Map([...code.matchAll(/(?:attribute|^\s*in)\s+(?:highp )?(\w+)\s+(\w+)\s*;/gm)].filter(m => /^(vec|mat|float)/.test(m[1])).map(m => [m[2], m[1]]))].filter(([n]) => new RegExp('\\b' + n + '\\b[\\s\\S]*\\b' + n + '\\b').test(parts[0].code)).map(([name, type]) => ({ name, type: real[types[type]], size: 1 }));
    },
    getProgramParameter: (program, name) => name === num('ACTIVE_UNIFORMS') ? program.uniforms.length : name === num('ACTIVE_ATTRIBUTES') ? program.attributes.length : name === num('LINK_STATUS') ? true : 0,
    getActiveUniform: (program, i) => program.uniforms[i], getActiveAttrib: (program, i) => program.attributes[i], getUniformLocation: (program, name) => ({ gid: program.gid + ':' + name }),
    getAttribLocation: (program, name) => { let at = 0; for (const a of program.attributes) { if (a.name === name) return at; at += a.type === real.FLOAT_MAT4 ? 4 : a.type === real.FLOAT_MAT3 ? 3 : 1 } return -1 },
    getAttachedShaders: () => [], getUniformBlockIndex: () => 0xffffffff,
  });
  return new Proxy(gl, { get: (t, k) => k in t ? t[k] : typeof k === 'string' && /^[A-Z0-9_]+$/.test(k) ? (t[k] = real[k] ?? num(k)) : undefined, set: (t, k, v) => { t[k] = v; return true } });
}
