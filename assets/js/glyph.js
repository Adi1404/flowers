// The "code-text" look: a small painting of the bouquet becomes a mosaic of
// tiny monospace characters (her name's letters among them), one character per
// cell, coloured by the painting. WebGL does the mosaic so it stays smooth on
// phones; a pixel-art fallback covers browsers without it.

const VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = vec2(aPos.x * 0.5 + 0.5, 0.5 - aPos.y * 0.5);
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FS = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uAtlas;
uniform vec2 uGrid;
uniform float uTime;
uniform float uGlyphs;
uniform float uFade;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec2 cellF = vUv * uGrid;
  vec2 cell = floor(cellF);
  vec2 f = fract(cellF);
  vec4 s = texture2D(uScene, (cell + 0.5) / uGrid);
  if (s.a < 0.012) { gl_FragColor = vec4(0.0); return; }
  float h = hash(cell);
  float tick = floor(uTime * (0.22 + 0.8 * h) + h * 31.0);
  float g = floor(hash(cell + tick * 0.618) * uGlyphs);
  float m = texture2D(uAtlas, vec2((g + f.x) / uGlyphs, f.y)).a;
  float tw = 0.92 + 0.16 * sin(uTime * (0.8 + 1.8 * h) + h * 40.0);
  vec3 col = s.rgb;
  // At one pixel per letter, edges blend into greys: push the colour back out.
  float l = dot(col, vec3(0.299, 0.587, 0.114));
  col = clamp(mix(vec3(l), col, 1.45), 0.0, 1.0);
  vec3 bg = col * 0.24;
  vec3 fg = min(col * 1.7 * tw + 0.05, 1.0);
  vec3 c = mix(bg, fg, m);
  float a = s.a * (0.55 + 0.45 * m) * uFade;
  gl_FragColor = vec4(c * a, a);
}`;

const CODE_CHARS = '{}()[]<>=+*;:/.01#%&~';

export function glyphCharset(name = '') {
  const letters = [...String(name).replace(/\s+/g, '')].filter(ch => /[\p{L}\p{N}]/u.test(ch)).slice(0, 12);
  const set = new Set([...letters.map(c => c.toLowerCase()), ...letters.map(c => c.toUpperCase()), ...CODE_CHARS, '\u2665']);
  return [...set];
}

function compile(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh));
  return sh;
}

function texture(gl) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

class Base {
  constructor(canvas) {
    this.canvas = canvas;
    this.scene = document.createElement('canvas');
    this.sctx = this.scene.getContext('2d');
    this.chars = glyphCharset('');
    this.font = '"JetBrains Mono", ui-monospace, monospace';
    this.cols = 0; this.rows = 0; this.cell = 0;
  }

  // Square cells, about cellCss CSS pixels wide.
  resize(cssW, cssH, dpr, cellCss = 4.6) {
    const cell = Math.max(4, Math.round(cellCss * dpr));
    const cols = Math.max(40, Math.floor((cssW * dpr) / cell));
    const rows = Math.max(56, Math.floor((cssH * dpr) / cell));
    this.cell = cell; this.cols = cols; this.rows = rows; this.dpr = dpr;
    this.canvas.width = cols * cell;
    this.canvas.height = rows * cell;
    this.canvas.style.width = `${(cols * cell) / dpr}px`;
    this.canvas.style.height = `${(rows * cell) / dpr}px`;
    this.scene.width = cols;
    this.scene.height = rows;
    this.onResize();
    return { cols, rows };
  }

  setGlyphs(chars) {
    this.chars = chars;
    this.atlasDirty = true;
  }

  onResize() {}
}

export class GlyphRenderer extends Base {
  constructor(canvas) {
    super(canvas);
    const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl, gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, compile(gl, gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    this.u = {};
    for (const n of ['uScene', 'uAtlas', 'uGrid', 'uTime', 'uGlyphs', 'uFade']) this.u[n] = gl.getUniformLocation(prog, n);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.sceneTex = texture(gl);
    this.atlasTex = texture(gl);
    this.atlas = document.createElement('canvas');
    this.atlasDirty = true;
  }

  onResize() {
    this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    this.atlasDirty = true;
  }

  buildAtlas() {
    const n = this.chars.length, cell = this.cell;
    const a = this.atlas;
    a.width = n * cell;
    a.height = cell;
    const ctx = a.getContext('2d');
    ctx.clearRect(0, 0, a.width, a.height);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(cell * 1.02)}px ${this.font}`;
    this.chars.forEach((ch, i) => ctx.fillText(ch, i * cell + cell / 2, cell * 0.54));
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, a);
    this.atlasDirty = false;
  }

  draw(time, fade = 1) {
    const gl = this.gl;
    if (this.atlasDirty) this.buildAtlas();
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.sceneTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.scene);
    gl.uniform1i(this.u.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.atlasTex);
    gl.uniform1i(this.u.uAtlas, 1);
    gl.uniform2f(this.u.uGrid, this.cols, this.rows);
    gl.uniform1f(this.u.uTime, time);
    gl.uniform1f(this.u.uGlyphs, this.chars.length);
    gl.uniform1f(this.u.uFade, fade);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}

// Fallback: chunky pixel art of the same painting.
export class PixelRenderer extends Base {
  constructor(canvas) {
    super(canvas);
    this.ctx = canvas.getContext('2d');
  }

  draw() {
    const c = this.ctx;
    c.clearRect(0, 0, this.canvas.width, this.canvas.height);
    c.imageSmoothingEnabled = false;
    c.drawImage(this.scene, 0, 0, this.canvas.width, this.canvas.height);
  }
}

export function makeGlyphRenderer(canvas) {
  try {
    return new GlyphRenderer(canvas);
  } catch (e) {
    console.warn('Falling back to pixel renderer:', e.message);
    return new PixelRenderer(canvas);
  }
}
