import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

const LIGHTS = 14
const vertexShader = 'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}'

// Reads depth, then adds corner shade, ground mist and a halo of lit air round every lamp.
// With HALF it saves only what to multiply and add, so a small picture can be laid over the sharp one.
const air = `
varying vec2 v;
uniform sampler2D color, depth;
uniform mat4 unproject;
uniform vec3 eye, haze, lamps[${LIGHTS}], glow[${LIGHTS}];
uniform vec2 res;
uniform float time, mist, extent;
vec3 place(vec2 uv){ vec4 p = unproject * vec4(vec3(uv, texture2D(depth, uv).r) * 2. - 1., 1.); return p.xyz / p.w; }
float noise(vec2 p){ return sin(p.x * 1.3 + time * .21) * sin(p.y * 1.1 - time * .17) + .5 * sin(p.x * 2.9 - time * .3 + p.y) * sin(p.y * 2.3 + time * .2); }
void main(){
  vec3 p = place(v), ray = p - eye, add = vec3(0.);
  float keep = 1.;
  float d = length(ray); ray /= d;
  float grain = fract(52.98 * fract(dot(gl_FragCoord.xy, vec2(.0671, .00584))));
  if (d < 45.) {
    vec2 px = 1. / res;
    vec3 ax = place(v + vec2(px.x, 0.)) - p, bx = p - place(v - vec2(px.x, 0.));
    vec3 ay = place(v + vec2(0., px.y)) - p, by = p - place(v - vec2(0., px.y));
    vec3 n = normalize(cross(dot(ax, ax) < dot(bx, bx) ? ax : bx, dot(ay, ay) < dot(by, by) ? ay : by));
    float ao = 0., a = grain * 6.283;
    for (int i = 0; i < AO_STEPS; i++) {
      float t = (float(i) + .5) / float(AO_STEPS);
      a += 2.4;
      vec3 q = place(v + vec2(cos(a) * res.y / res.x, sin(a)) * min(.12, .55 / d) * t) - p;
      float l = length(q);
      ao += max(0., dot(n, q) / max(l, 1e-4) - .12) * (1. - smoothstep(.08, .5, l));
    }
    keep = exp(-ao * .19 * 12. / float(AO_STEPS));
  }
  float far = min(d, 30.), fog = 0.;
  for (int i = 0; i < FOG_STEPS; i++) {
    vec3 q = eye + ray * far * (float(i) + grain) / float(FOG_STEPS);
    float low = exp(-max(0., q.y + .1) * 3.4) * (.75 + .5 * noise(q.xz * 1.4));
    fog += low * smoothstep(0., 1.2, distance(q, eye)) * far / float(FOG_STEPS);
  }
  float lost = (1. - exp(-fog * mist)) * step(d, 80.);
  keep *= 1. - lost; add = haze * lost;
  float edge = smoothstep(extent * .75, extent * 2.6, length(p.xz)) * step(d, 80.) * .75;
  keep *= 1. - edge; add = mix(add, haze * .7, edge);
  for (int i = 0; i < ${LIGHTS}; i++) {
    vec3 to = lamps[i] - eye;
    float t = clamp(dot(to, ray), 0., d);
    vec3 off = to - ray * t;
    float r = dot(off, off);
    add += glow[i] * (.020 * exp(-r * 2.4) + .075 * exp(-r * 28.));
  }
  #ifdef HALF
    gl_FragColor = vec4(add, keep);
  #else
    gl_FragColor = vec4(texture2D(color, v).rgb * keep + add, 1.);
  #endif
}`

const overlay = `
varying vec2 v;
uniform sampler2D color, small;
void main(){ vec4 a = texture2D(small, v); gl_FragColor = vec4(texture2D(color, v).rgb * a.a + a.rgb, 1.); }`

const grade = `
varying vec2 v;
uniform sampler2D color;
uniform vec3 tint;
uniform float exposure, time, flash, fade;
vec3 aces(vec3 x){ return clamp((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14), 0., 1.); }
void main(){
  vec2 c = v - .5;
  vec2 split = c * dot(c, c) * .006;
  vec3 rgb = vec3(texture2D(color, v + split).r, texture2D(color, v).g, texture2D(color, v - split).b);
  rgb *= exposure * (1. - .85 * dot(c, c)) * (1. + flash * .6);
  rgb = pow(aces(rgb), vec3(.4545));
  float l = dot(rgb, vec3(.27, .63, .1));
  rgb = mix(vec3(l), rgb, 1.08) + tint * (1. - l) * .05;
  float g = fract(sin(dot(gl_FragCoord.xy + fract(time) * 61., vec2(12.99, 78.23))) * 43758.5);
  gl_FragColor = vec4((rgb + (g - .5) * .022) * fade, 1.);
}`

export class Lens {
  // `phone` works out the air at half size, which costs far less.
  constructor(renderer, phone = false) {
    this.renderer = renderer
    const opts = { type: T.HalfFloatType }
    this.scene = new T.WebGLRenderTarget(1, 1, { ...opts, samples: 4, depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType) })
    this.air = new T.WebGLRenderTarget(1, 1, opts)
    this.small = phone && new T.WebGLRenderTarget(1, 1, { ...opts, depthBuffer: false })
    this.bloom = new UnrealBloomPass(new T.Vector2(256, 256), 0.3, 0.5, 1.0)
    const u = o => Object.fromEntries(Object.entries(o).map(([k, value]) => [k, { value }]))
    const list = () => Array.from({ length: LIGHTS }, () => new T.Vector3(0, -99, 0))
    this.airMat = new T.ShaderMaterial({ vertexShader, fragmentShader: air, depthTest: false, defines: phone ? { HALF: 1, AO_STEPS: 8, FOG_STEPS: 8 } : { AO_STEPS: 12, FOG_STEPS: 14 }, uniforms: u({
      color: this.scene.texture, depth: this.scene.depthTexture, unproject: new T.Matrix4(), eye: new T.Vector3(), haze: new T.Color(),
      lamps: list(), glow: list(), res: new T.Vector2(), time: 0, mist: 0.2, extent: 10
    }) })
    if (phone) this.overlayMat = new T.ShaderMaterial({ vertexShader, fragmentShader: overlay, depthTest: false, uniforms: u({ color: this.scene.texture, small: this.small.texture }) })
    this.gradeMat = new T.ShaderMaterial({ vertexShader, fragmentShader: grade, depthTest: false, uniforms: u({
      color: this.air.texture, tint: new T.Color(), exposure: 1, time: 0, flash: 0, fade: 1
    }) })
    this.quad = new FullScreenQuad()
  }

  resize(w, h) {
    this.scene.setSize(w, h)
    this.air.setSize(w, h)
    this.bloom.setSize(w, h)
    if (this.small) this.small.setSize(w >> 1, h >> 1)
    this.airMat.uniforms.res.value.set((this.small || this.air).width, (this.small || this.air).height)
  }

  draw(scene, camera, dt) {
    const r = this.renderer, a = this.airMat.uniforms
    r.setRenderTarget(this.scene)
    r.render(scene, camera)
    a.unproject.value.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse)
    a.eye.value.setFromMatrixPosition(camera.matrixWorld)
    this.quad.material = this.airMat
    r.setRenderTarget(this.small || this.air)
    this.quad.render(r)
    if (this.small) {
      this.quad.material = this.overlayMat
      r.setRenderTarget(this.air)
      this.quad.render(r)
    }
    this.bloom.render(r, null, this.air, dt, false)
    this.quad.material = this.gradeMat
    r.setRenderTarget(null)
    this.quad.render(r)
  }
}
