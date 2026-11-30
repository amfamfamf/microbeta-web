/**
 * HDR (HLG / PQ) video frames → 8-bit frames with the SAME code values, resized and rotated on the GPU.
 *
 * Why: phones film 10-bit HLG. Chrome's own HDR→SDR mapping (canvas drawImage, which mediabunny uses to resize)
 * crushes the shadows (legs and shoes nearly black). The backend never tone-maps: its ingest is ffmpeg scale +
 * libx264 yuv420p, so pose has always run on the raw HLG code values shown as BT.709. Keeping those values makes a
 * compressed upload give pose the same pixels as the original (and HLG is made to look right this way on SDR
 * screens). WebGL `texImage2D` of a VideoFrame gives exactly those values (no tone mapping); a half-float upload
 * keeps 10-bit precision through the resize.
 */

const VS = `#version 300 es
in vec2 p;
uniform mat2 rot;
out vec2 uv;
void main() {
  // Output pixel → source pixel: turned back by the track rotation, so the output is upright.
  vec2 t = rot * p;
  uv = vec2(t.x * 0.5 + 0.5, 0.5 - t.y * 0.5);
  gl_Position = vec4(p, 0.0, 1.0);
}`

const FS = `#version 300 es
precision highp float;
in vec2 uv;
uniform sampler2D tex;
out vec4 o;
void main() { o = vec4(texture(tex, uv).rgb, 1.0); }`

export class HdrFrames {
  readonly canvas: OffscreenCanvas
  private gl: WebGL2RenderingContext
  private tex: WebGLTexture

  /**
   * `width`/`height`: output size, upright. `rotation`: the track's clockwise rotation metadata (0/90/180/270).
   * Throws when WebGL2 is unavailable (the caller then uses the normal path).
   */
  constructor(width: number, height: number, rotation: number) {
    this.canvas = new OffscreenCanvas(width, height)
    const gl = this.canvas.getContext('webgl2', { alpha: false, antialias: false, preserveDrawingBuffer: true })
    if (!gl) throw new Error('webgl2 unavailable')
    this.gl = gl
    const prog = gl.createProgram()!
    for (const [type, src] of [
      [gl.VERTEX_SHADER, VS],
      [gl.FRAGMENT_SHADER, FS],
    ] as const) {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh) || 'shader')
      gl.attachShader(prog, sh)
    }
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link')
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const r = ((((rotation % 360) + 360) % 360) * Math.PI) / 180
    const c = Math.round(Math.cos(r))
    const s = Math.round(Math.sin(r))
    gl.uniformMatrix2fv(gl.getUniformLocation(prog, 'rot'), false, new Float32Array([c, s, -s, c]))
    this.tex = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.viewport(0, 0, width, height)
  }

  /** Draw one frame; returns the canvas (the encoder reads it before the next draw). */
  draw(frame: VideoFrame): OffscreenCanvas {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.tex)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, frame)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
    return this.canvas
  }

  dispose() {
    this.gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}

/** HLG or PQ transfer: Chrome would tone-map it, so frames go through HdrFrames. */
export const isHdrTransfer = (t: string | null | undefined) => t === 'hlg' || t === 'pq'
