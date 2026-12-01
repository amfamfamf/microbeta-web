import { VideoSample } from 'mediabunny'

/**
 * Video frames → resized, upright I420 frames with the SAME code values as the source, on the GPU.
 *
 * Why not a canvas: phones film 10-bit HLG. Chrome's own HDR→SDR mapping (canvas drawImage, which mediabunny uses to
 * resize) crushes the shadows. And a canvas handed to the encoder is turned back into YUV with the BT.709 matrix and
 * tagged BT.709 / sRGB, so even without tone mapping the luma of saturated colors and the color tags change.
 *
 * Here: WebGL `texImage2D` of the VideoFrame gives the source's R'G'B' (YUV → RGB with the source matrix, no tone
 * mapping; a half-float upload keeps 10-bit precision). Two passes resize it with a Lanczos-3 filter (the sharpness
 * of ffmpeg's `lanczos`, not a single bilinear sample). A last pass turns R'G'B' back into limited-range Y'CbCr with
 * the SAME matrix and packs I420 bytes (4:2:0, left chroma siting). The frame is tagged with the source's color space
 * (BT.2020 + HLG for phone HDR, the SDR source's own tags otherwise), so the output carries the source's values and
 * says what they are.
 */

const VS = `#version 300 es
in vec2 p;
void main() { gl_Position = vec4(p, 0.0, 1.0); }`

// Row index = int(gl_FragCoord.y), read as top-down everywhere (no flips; readPixels returns row 0 first).
const LANCZOS = `
const float A = 3.0;
float sinc(float x) { if (abs(x) < 1e-5) return 1.0; float y = 3.14159265 * x; return sin(y) / y; }
float lz(float x) { return abs(x) < A ? sinc(x) * sinc(x / A) : 0.0; }`

/** Pass 1: horizontal (along the upright x axis), source texture (rotated) → A (outW × upright H). */
const FS_H = `#version 300 es
precision highp float;
uniform sampler2D src;
uniform mat2 rot;
uniform vec2 upSize;   // upright source size (px)
uniform float outW;
out vec4 o;
${LANCZOS}
vec2 texUV(vec2 up) {  // upright normalized (y top-down) → texture uv
  vec2 p = vec2(up.x * 2.0 - 1.0, 1.0 - up.y * 2.0);
  vec2 t = rot * p;
  return vec2(t.x * 0.5 + 0.5, 0.5 - t.y * 0.5);
}
void main() {
  float s = max(upSize.x / outW, 1.0);
  float c = (floor(gl_FragCoord.x) + 0.5) * (upSize.x / outW);
  float v = (floor(gl_FragCoord.y) + 0.5) / upSize.y;
  float r = A * s;
  vec3 acc = vec3(0.0); float ws = 0.0;
  float i0 = floor(c - r);
  for (int k = 0; k < 64; k++) {
    float i = i0 + float(k);
    if (i > c + r) break;
    float w = lz((i + 0.5 - c) / s);
    float ic = clamp(i, 0.0, upSize.x - 1.0);
    acc += w * texture(src, texUV(vec2((ic + 0.5) / upSize.x, v))).rgb; ws += w;
  }
  o = vec4(acc / ws, 1.0);
}`

/** Pass 2: vertical, A → B (outW × outH), upright R'G'B'. */
const FS_V = `#version 300 es
precision highp float;
uniform sampler2D a;
uniform float upH;
uniform float outH;
out vec4 o;
${LANCZOS}
void main() {
  float s = max(upH / outH, 1.0);
  float c = (floor(gl_FragCoord.y) + 0.5) * (upH / outH);
  int x = int(gl_FragCoord.x);
  float r = A * s;
  vec3 acc = vec3(0.0); float ws = 0.0;
  float i0 = floor(c - r);
  for (int k = 0; k < 64; k++) {
    float i = i0 + float(k);
    if (i > c + r) break;
    float w = lz((i + 0.5 - c) / s);
    acc += w * texelFetch(a, ivec2(x, int(clamp(i, 0.0, upH - 1.0))), 0).rgb; ws += w;
  }
  o = vec4(acc / ws, 1.0);
}`

/**
 * Pass 3: B → I420 bytes. The target is a linear byte array, 4 bytes per fragment, PACK_W fragments per row: byte b
 * < W*H is luma (x = b % W, y = b / W), then the Cb plane, then Cr (each W/2 × H/2). Chroma: rows 2y and 2y+1,
 * columns 2x-1, 2x, 2x+1 weighted 1/4, 1/2, 1/4 (left siting, like ffmpeg's default for 4:2:0).
 */
const FS_P = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D b;
uniform int W;
uniform int H;
uniform int packW;
uniform vec2 kr_kb;
out vec4 o;
vec3 px(int x, int y) { return texelFetch(b, ivec2(clamp(x, 0, W - 1), clamp(y, 0, H - 1)), 0).rgb; }
float luma(vec3 c) { float kr = kr_kb.x, kb = kr_kb.y; return kr * c.r + (1.0 - kr - kb) * c.g + kb * c.b; }
float byteAt(int i) {
  int ySize = W * H;
  int cw = W / 2, ch = H / 2, cSize = cw * ch;
  if (i < ySize) return (16.0 + 219.0 * clamp(luma(px(i % W, i / W)), 0.0, 1.0)) / 255.0;
  int j = i - ySize;
  bool isCr = j >= cSize;
  if (isCr) j -= cSize;
  if (j >= cSize) return 0.0;
  int x = (j % cw) * 2, y = (j / cw) * 2;
  vec3 c = 0.125 * (px(x - 1, y) + px(x - 1, y + 1)) + 0.25 * (px(x, y) + px(x, y + 1)) + 0.125 * (px(x + 1, y) + px(x + 1, y + 1));
  float yv = luma(c);
  float d = isCr ? (c.r - yv) / (2.0 * (1.0 - kr_kb.x)) : (c.b - yv) / (2.0 * (1.0 - kr_kb.y));
  return (128.0 + 224.0 * clamp(d, -0.5, 0.5)) / 255.0;
}
void main() {
  int base = (int(gl_FragCoord.y) * packW + int(gl_FragCoord.x)) * 4;
  o = vec4(byteAt(base), byteAt(base + 1), byteAt(base + 2), byteAt(base + 3));
}`

const PACK_W = 512

/** Kr, Kb of a matrix (BT.709 when unknown). */
function lumaWeights(matrix: string | null | undefined): [number, number] {
  if (matrix === 'bt2020-ncl') return [0.2627, 0.0593]
  if (matrix === 'smpte170m' || matrix === 'bt470bg') return [0.299, 0.114]
  return [0.2126, 0.0722]
}

export class GpuFrames {
  private gl: WebGL2RenderingContext
  private canvas: OffscreenCanvas
  private progs: { h: WebGLProgram; v: WebGLProgram; p: WebGLProgram }
  private src: WebGLTexture
  private fbA: { tex: WebGLTexture; fb: WebGLFramebuffer }
  private fbB: { tex: WebGLTexture; fb: WebGLFramebuffer }
  private fbP: { tex: WebGLTexture; fb: WebGLFramebuffer }
  private bytes: Uint8Array
  private size: number
  private packH: number
  private upSize: [number, number] | null = null
  readonly colorSpace: VideoColorSpaceInit

  /**
   * `width`/`height`: output size, upright (even). `rotation`: the track's clockwise rotation metadata (0/90/180/270).
   * `colorSpace`: the source's (its matrix is used to pack; the output is tagged with it, limited range).
   * Throws when WebGL2 or a float render target is unavailable (the caller then uses the normal path).
   */
  constructor(
    readonly width: number,
    readonly height: number,
    private rotation: number,
    source: VideoColorSpaceInit,
  ) {
    this.colorSpace = {
      primaries: source.primaries ?? 'bt709',
      transfer: source.transfer ?? 'bt709',
      matrix: source.matrix ?? 'bt709',
      fullRange: false,
    }
    this.size = width * height + 2 * (width / 2) * (height / 2)
    this.packH = Math.ceil(this.size / (PACK_W * 4))
    this.bytes = new Uint8Array(PACK_W * 4 * this.packH)
    this.canvas = new OffscreenCanvas(1, 1)
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false })
    if (!gl) throw new Error('webgl2 unavailable')
    if (!gl.getExtension('EXT_color_buffer_float') && !gl.getExtension('EXT_color_buffer_half_float'))
      throw new Error('no float render target')
    this.gl = gl
    const prog = (fs: string) => {
      const p = gl.createProgram()!
      for (const [type, src] of [
        [gl.VERTEX_SHADER, VS],
        [gl.FRAGMENT_SHADER, fs],
      ] as const) {
        const sh = gl.createShader(type)!
        gl.shaderSource(sh, src)
        gl.compileShader(sh)
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader')
        gl.attachShader(p, sh)
      }
      gl.bindAttribLocation(p, 0, 'p')
      gl.linkProgram(p)
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'link')
      return p
    }
    this.progs = { h: prog(FS_H), v: prog(FS_V), p: prog(FS_P) }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    this.src = this.texture(gl.LINEAR)
    this.fbB = this.target(width, height, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT)
    this.fbP = this.target(PACK_W, this.packH, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE)
    this.fbA = this.target(1, 1, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT) // sized on the first frame
    const r = ((((rotation % 360) + 360) % 360) * Math.PI) / 180
    const c = Math.round(Math.cos(r))
    const s = Math.round(Math.sin(r))
    gl.useProgram(this.progs.h)
    gl.uniformMatrix2fv(gl.getUniformLocation(this.progs.h, 'rot'), false, new Float32Array([c, s, -s, c]))
    gl.uniform1f(gl.getUniformLocation(this.progs.h, 'outW'), width)
    gl.useProgram(this.progs.v)
    gl.uniform1f(gl.getUniformLocation(this.progs.v, 'outH'), height)
    gl.useProgram(this.progs.p)
    gl.uniform1i(gl.getUniformLocation(this.progs.p, 'W'), width)
    gl.uniform1i(gl.getUniformLocation(this.progs.p, 'H'), height)
    gl.uniform1i(gl.getUniformLocation(this.progs.p, 'packW'), PACK_W)
    gl.uniform2fv(gl.getUniformLocation(this.progs.p, 'kr_kb'), lumaWeights(this.colorSpace.matrix))
  }

  private texture(filter: number) {
    const gl = this.gl
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return t
  }

  private target(w: number, h: number, internal: number, format: number, type: number) {
    const gl = this.gl
    const tex = this.texture(gl.NEAREST)
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, null)
    const fb = gl.createFramebuffer()!
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0)
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) throw new Error('framebuffer incomplete')
    return { tex, fb }
  }

  private pass(prog: WebGLProgram, input: WebGLTexture, uniform: string, out: { fb: WebGLFramebuffer }, w: number, h: number) {
    const gl = this.gl
    gl.useProgram(prog)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, input)
    gl.uniform1i(gl.getUniformLocation(prog, uniform), 0)
    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fb)
    gl.viewport(0, 0, w, h)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }

  /** One frame → an I420 VideoSample (same timestamp and duration), tagged with the source color space. */
  draw(frame: VideoFrame, timestamp: number, duration: number): VideoSample {
    const gl = this.gl
    const turned = this.rotation % 180 !== 0
    const upW = turned ? frame.codedHeight : frame.codedWidth
    const upH = turned ? frame.codedWidth : frame.codedHeight
    if (!this.upSize || this.upSize[0] !== upW || this.upSize[1] !== upH) {
      this.upSize = [upW, upH]
      this.fbA = this.target(this.width, upH, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT)
      gl.useProgram(this.progs.h)
      gl.uniform2f(gl.getUniformLocation(this.progs.h, 'upSize'), upW, upH)
      gl.useProgram(this.progs.v)
      gl.uniform1f(gl.getUniformLocation(this.progs.v, 'upH'), upH)
    }
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, this.src)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, frame)
    this.pass(this.progs.h, this.src, 'src', this.fbA, this.width, upH)
    this.pass(this.progs.v, this.fbA.tex, 'a', this.fbB, this.width, this.height)
    this.pass(this.progs.p, this.fbB.tex, 'b', this.fbP, PACK_W, this.packH)
    gl.readPixels(0, 0, PACK_W, this.packH, gl.RGBA, gl.UNSIGNED_BYTE, this.bytes)
    // VideoSample copies the bytes, so the buffer is reused for the next frame.
    return new VideoSample(this.bytes.subarray(0, this.size), {
      format: 'I420',
      codedWidth: this.width,
      codedHeight: this.height,
      timestamp,
      duration,
      colorSpace: this.colorSpace,
    })
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

/** HLG or PQ transfer: Chrome would tone-map it on a canvas. */
export const isHdrTransfer = (t: string | null | undefined) => t === 'hlg' || t === 'pq'
