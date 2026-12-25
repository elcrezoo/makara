import type { Chroma, Effect, Mask } from '../model'
import { COMMON, CUTOUT, EFFECTS, TRANSITIONS } from './glsl'

type Program = { prog: WebGLProgram; loc: (name: string) => WebGLUniformLocation | null }
type Pass = { key: string; code: string; open?: boolean; set: (gl: WebGL2RenderingContext, loc: Program['loc']) => void }

const VERT = '#version 300 es\nin vec2 v;out vec2 o;void main(){o=v*.5+.5;gl_Position=vec4(v,0,1);}'
const MASKS: Mask['kind'][] = ['none', 'circle', 'rect', 'split', 'band', 'heart', 'star']

const hex = (c: string): [number, number, number] => {
  const n = parseInt(c.slice(1), 16)
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]
}

/** Geçişleri, efektleri, yeşil perdeyi ve maskeyi ekran kartında uygular. */
export class Fx {
  readonly canvas = document.createElement('canvas')
  private gl: WebGL2RenderingContext
  private programs = new Map<string, Program>()
  private inputs: WebGLTexture[] = []
  private targets: { tex: WebGLTexture; fbo: WebGLFramebuffer }[] = []
  private size = ''

  constructor() {
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('Ekran kartı efektleri kullanılamıyor.')
    this.gl = gl
    this.setup()
    this.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
    this.canvas.addEventListener('webglcontextrestored', () => this.setup())
  }

  private setup() {
    const gl = this.gl
    this.programs.clear()
    this.size = ''
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true)
    this.inputs = [this.texture(), this.texture()]
    this.targets = [0, 1].map(() => ({ tex: this.texture(), fbo: gl.createFramebuffer()! }))
  }

  private texture() {
    const gl = this.gl
    const t = gl.createTexture()!
    gl.bindTexture(gl.TEXTURE_2D, t)
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) {
      gl.texParameteri(gl.TEXTURE_2D, k, v)
    }
    return t
  }

  private program(key: string, body: string, open = false): Program {
    const had = this.programs.get(key)
    if (had) return had
    const gl = this.gl
    const prog = gl.createProgram()!
    const frag = open ? `#version 300 es
precision highp float;in vec2 o;out vec4 color;uniform sampler2D A,B;uniform float progress,ratio;
vec4 getFromColor(vec2 q){return texture(A,q);} vec4 getToColor(vec2 q){return texture(B,q);}
${body}
void main(){vec4 c=transition(o);color=vec4(clamp(c.rgb,0.,1.),1.);}` : `#version 300 es\nprecision highp float;in vec2 o;out vec4 color;uniform sampler2D A,B;${COMMON}
vec4 a(vec2 q){return texture(A,q);} vec4 b(vec2 q){return texture(B,q);} vec4 s(vec2 q){return texture(A,q);}
${body}
void main(){vec4 c=run(o);color=vec4(clamp(c.rgb,0.,1.),clamp(c.a,0.,1.));}`
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, frag]] as const) {
      const sh = gl.createShader(type)!
      gl.shaderSource(sh, src)
      gl.compileShader(sh)
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(`${key}: ${gl.getShaderInfoLog(sh)}`)
      gl.attachShader(prog, sh)
    }
    gl.bindAttribLocation(prog, 0, 'v')
    gl.linkProgram(prog)
    const cache = new Map<string, WebGLUniformLocation | null>()
    const loc = (n: string) => {
      if (!cache.has(n)) cache.set(n, gl.getUniformLocation(prog, n))
      return cache.get(n)!
    }
    const out = { prog, loc }
    this.programs.set(key, out)
    return out
  }

  private begin(W: number, H: number) {
    const gl = this.gl
    if (this.size !== `${W}x${H}`) {
      this.size = `${W}x${H}`
      this.canvas.width = W
      this.canvas.height = H
      for (const t of this.targets) {
        gl.bindTexture(gl.TEXTURE_2D, t.tex)
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
        gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo)
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t.tex, 0)
      }
    }
    gl.viewport(0, 0, W, H)
  }

  private upload(unit: number, src: TexImageSource) {
    const gl = this.gl
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, this.inputs[unit])
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
  }

  private draw(pass: Pass, W: number, H: number) {
    const gl = this.gl
    const { prog, loc } = this.program(pass.key, pass.code, pass.open)
    gl.useProgram(prog)
    gl.uniform1i(loc('A'), 0)
    gl.uniform1i(loc('B'), 1)
    gl.uniform1f(loc('ratio'), W / H)
    gl.uniform2f(loc('size'), W, H)
    pass.set(gl, loc)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  transition(id: string, a: TexImageSource, b: TexImageSource, p: number, W: number, H: number) {
    const def = TRANSITIONS.find((x) => x.id === id) ?? TRANSITIONS[0]
    this.begin(W, H)
    this.upload(1, b)
    this.upload(0, a)
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, null)
    this.draw({ key: `t:${def.id}`, code: def.code, open: def.open, set: (gl, loc) => gl.uniform1f(loc(def.open ? 'progress' : 'p'), p) }, W, H)
    return this.canvas
  }

  /** Yeşil perde, maske ve efektleri sırayla uygular. Uygulanacak bir şey yoksa kaynağı olduğu gibi döndürür. */
  apply(src: HTMLCanvasElement, o: { chroma?: Chroma; mask?: Mask; effects: Effect[] }, t: number): HTMLCanvasElement {
    const { width: W, height: H } = src
    const passes: Pass[] = []
    const { chroma, mask } = o
    if (chroma?.on || (mask && mask.kind !== 'none')) {
      passes.push({
        key: 'cutout', code: CUTOUT,
        set: (gl, loc) => {
          gl.uniform3f(loc('key'), ...hex(chroma?.color ?? '#00ff00'))
          gl.uniform4f(loc('keyOpt'), chroma?.on ? 1 : 0, (chroma?.similarity ?? 0) * 0.5, 0.01 + (chroma?.smooth ?? 0) * 0.3, 0)
          gl.uniform1i(loc('mk'), MASKS.indexOf(mask?.kind ?? 'none'))
          gl.uniform4f(loc('mr'), mask?.size ?? 1, (mask?.feather ?? 0) * 0.5, ((mask?.rotation ?? 0) * Math.PI) / 180, (mask?.round ?? 0) * 0.5)
          gl.uniform1f(loc('mInvert'), mask?.invert ? 1 : 0)
        },
      })
    }
    for (const e of o.effects) {
      const def = EFFECTS.find((x) => x.id === e.id)
      if (def && e.amount > 0) {
        passes.push({ key: `e:${def.id}`, code: def.code, set: (gl, loc) => { gl.uniform1f(loc('k'), e.amount / 100); gl.uniform1f(loc('t'), t) } })
      }
    }
    if (!passes.length) return src
    const gl = this.gl
    this.begin(W, H)
    this.upload(0, src)
    passes.forEach((pass, i) => {
      const target = i === passes.length - 1 ? null : this.targets[i % 2]
      if (i) {
        gl.activeTexture(gl.TEXTURE0)
        gl.bindTexture(gl.TEXTURE_2D, this.targets[(i - 1) % 2].tex)
      }
      gl.bindFramebuffer(gl.FRAMEBUFFER, target?.fbo ?? null)
      this.draw(pass, W, H)
    })
    return this.canvas
  }
}

let shared: Fx | null = null
export const fx = () => (shared ??= new Fx())
