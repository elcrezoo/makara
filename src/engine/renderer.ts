import type { Geometry, Look } from '../model'
import { orientedSize } from './geometry'
import { CUBE, bakeGrade } from './grade'
import { resolveLook } from './looks'

const VERT = `#version 300 es
in vec2 p; out vec2 uv;
void main(){ uv = vec2(p.x*.5+.5, .5-p.y*.5); gl_Position = vec4(p,0.,1.); }`

const FRAG = `#version 300 es
precision highp float; precision highp sampler3D;
in vec2 uv; out vec4 color;
uniform sampler2D src;
uniform vec4 crop; uniform vec2 oriented; uniform int quarter; uniform vec2 flip; uniform float angle;
uniform vec2 texel; uniform vec2 outSize; uniform float seed;
uniform float exposure, contrast, highlights, shadows, saturation, warmth, tint, fade, sharpen, vignette, grain, mono;
uniform sampler3D cube; uniform float graded;
uniform vec3 shadowTint, highlightTint;
const vec3 LUMA = vec3(.2126,.7152,.0722);

vec2 toSource(vec2 p){
  vec2 q = (p-.5)*oriented;
  float s = abs(sin(angle)), c = cos(angle);
  float zoom = c + max(oriented.x/oriented.y, oriented.y/oriented.x)*s;
  q = mat2(c, -sin(angle), sin(angle), c) * q / zoom;
  p = q/oriented + .5;
  if(flip.x>.5) p.x = 1.-p.x;
  if(flip.y>.5) p.y = 1.-p.y;
  if(quarter==1) p = vec2(p.y, 1.-p.x);
  else if(quarter==2) p = 1.-p;
  else if(quarter==3) p = vec2(1.-p.y, p.x);
  return p;
}
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }

void main(){
  vec2 s = toSource(crop.xy + uv*crop.zw);
  vec4 px = texture(src, s);
  vec3 c = px.rgb;
  if(sharpen != 0.){
    vec3 blur = (texture(src,s+vec2(texel.x,0.)).rgb + texture(src,s-vec2(texel.x,0.)).rgb
               + texture(src,s+vec2(0.,texel.y)).rgb + texture(src,s-vec2(0.,texel.y)).rgb)*.25;
    c = clamp(c + (c-blur)*sharpen*2.2, 0., 1.);
  }
  c = pow(pow(c, vec3(2.2)) * exp2(exposure*2.), vec3(1./2.2));
  c *= vec3(1.+warmth*.22+tint*.08, 1.-tint*.16, 1.-warmth*.22+tint*.08);
  float l = dot(c, LUMA);
  c += c*shadows*.9*(1.-smoothstep(0.,.55,l));
  c += (highlights>0. ? (1.-min(c,1.)) : c)*highlights*.6*smoothstep(.45,1.,l);
  c = (c-.5)*(contrast>0. ? 1.+contrast*1.2 : 1.+contrast*.7)+.5;
  l = dot(c, LUMA);
  c = mix(vec3(l), c, 1.+saturation*(saturation>0.?1.2:1.));
  c = mix(c, vec3(l), mono);
  l = clamp(l,0.,1.);
  c += shadowTint*(1.-smoothstep(0.,.7,l)) + highlightTint*smoothstep(.3,1.,l);
  c = mix(c, c*.78+.15, fade);
  if(graded>.5) c = texture(cube, clamp(c,0.,1.)*(32./33.)+.5/33.).rgb;
  vec2 v = (uv-.5)*2.;
  float d = smoothstep(.35, 1.5, length(v));
  c = vignette>0. ? c*(1.-d*vignette*.95) : c+(1.-c)*d*(-vignette)*.95;
  if(grain>0.) c += (hash(floor(uv*outSize/max(1.,min(outSize.x,outSize.y)/900.))+seed)-.5)*grain*.26;
  color = vec4(clamp(c,0.,1.)*px.a, px.a);
}`

export type Source = TexImageSource

const UNIFORMS = ['crop', 'oriented', 'quarter', 'flip', 'angle', 'texel', 'outSize', 'seed', 'exposure', 'contrast',
  'highlights', 'shadows', 'saturation', 'warmth', 'tint', 'fade', 'sharpen', 'vignette', 'grain', 'mono',
  'shadowTint', 'highlightTint', 'cube', 'graded'] as const

/** Renk, kırpma ve döndürme işlemlerini ekran kartında yapar. Önizleme ve dışa aktarma aynı kodu kullanır. */
export class Renderer {
  readonly canvas = document.createElement('canvas')
  readonly maxSize: number
  private gl: WebGL2RenderingContext
  private loc = {} as Record<(typeof UNIFORMS)[number], WebGLUniformLocation | null>
  private uploaded: Source | null = null
  private cubes = new Map<Float32Array, WebGLTexture>()

  constructor() {
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false })
    if (!gl) throw new Error('Bu tarayıcı WebGL2 desteklemiyor. Güncel Chrome, Edge veya Safari ile aç.')
    this.gl = gl
    this.maxSize = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
    this.setup()
    this.canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
    this.canvas.addEventListener('webglcontextrestored', () => this.setup())
  }

  private setup() {
    const gl = this.gl
    const prog = gl.createProgram()!
    for (const [type, code] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const s = gl.createShader(type)!
      gl.shaderSource(s, code)
      gl.compileShader(s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s) ?? 'shader')
      gl.attachShader(prog, s)
    }
    gl.linkProgram(prog)
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false)
    for (const u of UNIFORMS) this.loc[u] = gl.getUniformLocation(prog, u)
    gl.uniform1i(this.loc.cube, 1)
    this.uploaded = null
    this.cubes.clear()
  }

  /** Renk küpünü ikinci doku yuvasına bağlar. Son kullanılan birkaçı ekran kartında tutulur. */
  private bindCube(data: Float32Array) {
    const { gl, cubes } = this
    gl.activeTexture(gl.TEXTURE1)
    let t = cubes.get(data)
    if (t) {
      cubes.delete(data)
      gl.bindTexture(gl.TEXTURE_3D, t)
    } else {
      t = gl.createTexture()!
      gl.bindTexture(gl.TEXTURE_3D, t)
      for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, k, gl.CLAMP_TO_EDGE)
      for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, k, gl.LINEAR)
      gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA16F, CUBE, CUBE, CUBE, 0, gl.RGBA, gl.FLOAT, data)
    }
    cubes.set(data, t)
    if (cubes.size > 8) {
      const [old, tex] = cubes.entries().next().value!
      gl.deleteTexture(tex)
      cubes.delete(old)
    }
    gl.activeTexture(gl.TEXTURE0)
  }

  render(source: Source, sw: number, sh: number, W: number, H: number, g: Geometry, look: Look, seed = 0): HTMLCanvasElement {
    const { gl, loc } = this
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W
      this.canvas.height = H
    }
    gl.viewport(0, 0, W, H)
    const still = source instanceof ImageBitmap
    if (!still || this.uploaded !== source) {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      if (still) gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, still ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
      this.uploaded = still ? source : null
    }
    const { adjust: a, mono, shadowTint, highlightTint } = resolveLook(look)
    const [ow, oh] = orientedSize(sw, sh, g.quarter)
    gl.uniform4f(loc.crop, g.crop.x, g.crop.y, g.crop.w, g.crop.h)
    gl.uniform2f(loc.oriented, ow, oh)
    gl.uniform1i(loc.quarter, g.quarter)
    gl.uniform2f(loc.flip, g.flipH ? 1 : 0, g.flipV ? 1 : 0)
    gl.uniform1f(loc.angle, (g.straighten * Math.PI) / 180)
    // Keskinlik yarıçapı çıktı pikseline göre: önizleme ile dışa aktarılan dosya aynı görünür.
    const step = Math.max(1, (ow * g.crop.w) / W, Math.max(sw, sh) / 2000)
    gl.uniform2f(loc.texel, step / sw, step / sh)
    gl.uniform2f(loc.outSize, W, H)
    gl.uniform1f(loc.seed, seed)
    for (const k of Object.keys(a) as (keyof typeof a)[]) gl.uniform1f(loc[k], a[k] / 100)
    gl.uniform1f(loc.mono, mono)
    gl.uniform3fv(loc.shadowTint, shadowTint)
    gl.uniform3fv(loc.highlightTint, highlightTint)
    gl.uniform1f(loc.graded, look.grade ? 1 : 0)
    if (look.grade) this.bindCube(bakeGrade(look.grade))
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    return this.canvas
  }
}

let shared: Renderer | null = null
/** Arayüzün ortak çizicisi. */
export const renderer = () => (shared ??= new Renderer())
