// Menggambar mesh bertekstur dengan GPU: satu draw call, jauh lebih ringan di HP.
let gl: WebGLRenderingContext | null = null;
let canvas: HTMLCanvasElement;
let posBuf: WebGLBuffer, uvBuf: WebGLBuffer, idxBuf: WebGLBuffer;
let posLoc = 0, uvLoc = 0;
let lastImg: HTMLCanvasElement | null = null;
let failed = false;

function init(): void {
  canvas = document.createElement('canvas');
  const g = canvas.getContext('webgl', { antialias: true });
  if (!g) { failed = true; return; }
  const prog = g.createProgram()!;
  const add = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    g.attachShader(prog, s);
  };
  add(g.VERTEX_SHADER, 'attribute vec2 p,t;varying vec2 v;void main(){v=t;gl_Position=vec4(p,0.,1.);}');
  add(g.FRAGMENT_SHADER, 'precision mediump float;uniform sampler2D s;varying vec2 v;void main(){gl_FragColor=texture2D(s,v);}');
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) { failed = true; return; }
  g.useProgram(prog);
  posLoc = g.getAttribLocation(prog, 'p');
  uvLoc = g.getAttribLocation(prog, 't');
  posBuf = g.createBuffer()!; uvBuf = g.createBuffer()!; idxBuf = g.createBuffer()!;
  g.bindTexture(g.TEXTURE_2D, g.createTexture());
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE);
  g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
  g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  canvas.addEventListener('webglcontextlost', () => { gl = null; lastImg = null; });
  gl = g;
}

/** vertsX/Y dalam koordinat piksel canvas tujuan. Mengembalikan false bila WebGL tak bisa dipakai. */
export function drawMeshGL(
  ctx: CanvasRenderingContext2D, img: HTMLCanvasElement,
  vertsX: Float32Array, vertsY: Float32Array, cols: number, rows: number
): boolean {
  if (!gl && !failed) init();
  const g = gl;
  if (!g || g.isContextLost()) return false;
  const { width, height } = ctx.canvas;
  const max = g.getParameter(g.MAX_TEXTURE_SIZE) as number;
  if (Math.max(width, height, img.width, img.height) > max) return false;
  if (canvas.width !== width || canvas.height !== height) { canvas.width = width; canvas.height = height; }
  g.viewport(0, 0, width, height);
  if (img !== lastImg) {
    g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
    lastImg = img;
  }

  const n = (cols + 1) * (rows + 1);
  const pos = new Float32Array(n * 2);
  const uv = new Float32Array(n * 2);
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const i = r * (cols + 1) + c;
      pos[i * 2] = (vertsX[i] / width) * 2 - 1;
      pos[i * 2 + 1] = 1 - (vertsY[i] / height) * 2;
      uv[i * 2] = c / cols;
      uv[i * 2 + 1] = r / rows;
    }
  }
  const idx = new Uint16Array(cols * rows * 6);
  let k = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, b = a + cols + 1;
      idx.set([a, a + 1, b, a + 1, b + 1, b], k);
      k += 6;
    }
  }
  const attr = (buf: WebGLBuffer, data: Float32Array, loc: number) => {
    g.bindBuffer(g.ARRAY_BUFFER, buf);
    g.bufferData(g.ARRAY_BUFFER, data, g.DYNAMIC_DRAW);
    g.enableVertexAttribArray(loc);
    g.vertexAttribPointer(loc, 2, g.FLOAT, false, 0, 0);
  };
  attr(posBuf, pos, posLoc);
  attr(uvBuf, uv, uvLoc);
  g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, idxBuf);
  g.bufferData(g.ELEMENT_ARRAY_BUFFER, idx, g.STATIC_DRAW);
  g.clear(g.COLOR_BUFFER_BIT);
  g.drawElements(g.TRIANGLES, idx.length, g.UNSIGNED_SHORT, 0);
  ctx.drawImage(canvas, 0, 0);
  return true;
}
