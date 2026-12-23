import * as T from 'three'
import { DIRS } from './garden.js'

export const HEDGE = 0.64
export const LAMP_Y = 1.16
export const LAMP_COLORS = [[1, 0.5, 0.16], [0.16, 0.85, 0.66], [1, 0.44, 0.13], [0.95, 0.2, 0.24]]
const TEXELS = 14

export const shared = {
  bake: { value: null }, bakeSize: { value: 19 }, bakeGain: { value: 1 },
  time: { value: 0 }, sway: { value: 1 }, tall: { value: 1 }, leafSize: { value: 1 }
}

// Works out lamp light once per garden: shadowed light on paths, open light on hedge tops,
// one soft bounce between hedges, and dark contact lines in the corners.
export function bakeLight(garden) {
  const { size, isOpen, centre } = garden
  const w = size * TEXELS, total = w * w
  const direct = new Float32Array(total * 3), open = new Uint8Array(total), contact = new Float32Array(total)
  const tile = v => Math.floor((v + 0.5) / TEXELS)
  const lamps = garden.lamps.map((l, i) => ({ ...l, c: LAMP_COLORS[i % LAMP_COLORS.length] }))
  for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, tx = tile(x), tz = tile(y)
    open[i] = isOpen(tx, tz) || (tx === centre && tz === centre) ? 1 : 0
    const px = (x + 0.5) / TEXELS - 0.5, pz = (y + 0.5) / TEXELS - 0.5
    let edge = 0.5
    if (open[i]) {
      const u = px - tx, v = pz - tz
      if (!isOpen(tx - 1, tz)) edge = Math.min(edge, u + 0.5)
      if (!isOpen(tx + 1, tz)) edge = Math.min(edge, 0.5 - u)
      if (!isOpen(tx, tz - 1)) edge = Math.min(edge, v + 0.5)
      if (!isOpen(tx, tz + 1)) edge = Math.min(edge, 0.5 - v)
    }
    contact[i] = open[i] ? 0.34 + 0.66 * Math.min(1, edge / 0.3) : 1
    for (const l of lamps) {
      const reach = Math.hypot(l.lx - px, l.lz - pz)
      if (reach > 7) continue
      const y0 = open[i] ? 0.12 : HEDGE
      let seen = 0
      const rays = open[i] ? 4 : 1
      for (let r = 0; r < rays; r++) {
        const lx = l.lx + (r & 1 ? 0.06 : -0.06), lz = l.lz + (r & 2 ? 0.06 : -0.06)
        let clear = 1
        if (open[i]) {
          const steps = Math.ceil(reach * 9)
          for (let s = 1; s < steps; s++) {
            const t = s / steps
            if (y0 + (LAMP_Y - y0) * t > HEDGE) break
            if (!isOpen(Math.round(px + (lx - px) * t), Math.round(pz + (lz - pz) * t))) { clear = 0; break }
          }
        }
        seen += clear / rays
      }
      if (!seen) continue
      const h = LAMP_Y - y0, d2 = reach * reach + h * h
      const power = seen * (0.3 + 0.7 * h / Math.sqrt(d2)) / (0.35 + d2) * Math.max(0, 1 - (reach / 7) ** 2) * 2.1
      for (let k = 0; k < 3; k++) direct[i * 3 + k] += l.c[k] * power
    }
  }
  // The bounce: blur the lit paths, never letting light cross a hedge.
  let bounce = direct.slice()
  const step = 5
  for (let pass = 0; pass < 5; pass++) {
    const next = new Float32Array(total * 3)
    for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x
      let n = 1
      const sum = [bounce[i * 3], bounce[i * 3 + 1], bounce[i * 3 + 2]]
      for (const [dx, dz] of DIRS) {
        const a = x + dx * step, b = y + dz * step
        if (a < 0 || b < 0 || a >= w || b >= w) continue
        const j = b * w + a
        if (open[j] !== open[i]) continue
        n++
        for (let k = 0; k < 3; k++) sum[k] += bounce[j * 3 + k]
      }
      for (let k = 0; k < 3; k++) next[i * 3 + k] = sum[k] / n
    }
    bounce = next
  }
  const out = new Uint16Array(total * 4)
  for (let i = 0; i < total; i++) {
    for (let k = 0; k < 3; k++) {
      const green = [0.75, 1, 0.6][k]
      out[i * 4 + k] = T.DataUtils.toHalfFloat(direct[i * 3 + k] + bounce[i * 3 + k] * 0.5 * green)
    }
    out[i * 4 + 3] = T.DataUtils.toHalfFloat(contact[i])
  }
  const t = new T.DataTexture(out, w, w, T.RGBAFormat, T.HalfFloatType)
  t.minFilter = t.magFilter = T.LinearFilter
  t.needsUpdate = true
  shared.bake.value?.dispose()
  shared.bake.value = t
  shared.bakeSize.value = size
}

// Adds the baked light to any standard material. Leaves also sway and let light through.
export function lit(material, { leaf = false, probe = 0.2, hedge = false, own = false, soft = false } = {}) {
  material.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPlace; uniform float time, sway, tall, leafSize;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        ${hedge ? 'float grow = mix(tall, 1., abs(normal.y)); vMapUv.y *= grow; vNormalMapUv.y *= grow; vRoughnessMapUv.y *= grow;' : ''}`)
      .replace('#include <project_vertex>', `
        vec4 place = vec4(transformed${leaf ? ' * leafSize' : ''}, 1.);
        #ifdef USE_INSTANCING
          place = instanceMatrix * place;
        #endif
        place = modelMatrix * place;
        ${leaf ? `float gust = sin(time * 1.3 + place.x * .9 + place.z * .7) + .5 * sin(time * 3.1 + place.x * 4. + place.z * 5.);
        place.xz += vec2(.011, .007) * gust * sway * smoothstep(0., .8, place.y);` : ''}
        ${leaf || hedge ? 'place.y *= tall;' : ''}
        vPlace = place.xyz;
        vec4 mvPosition = viewMatrix * place;
        gl_Position = projectionMatrix * mvPosition;`)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        #if defined(USE_SHADOWMAP)
          worldPosition = place;
        #endif`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vPlace; uniform sampler2D bake; uniform float bakeSize, bakeGain, tall;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 worldN = inverseTransformDirection(normal, viewMatrix);
        vec2 spot = (vPlace.xz + worldN.xz * ${probe.toFixed(2)}) / bakeSize + .5;
        vec4 baked = texture2D(bake, spot);
        float within = step(0., spot.x) * step(0., spot.y) * step(spot.x, 1.) * step(spot.y, 1.);
        baked = mix(vec4(0., 0., 0., 1.), baked, within);
        float low = smoothstep(.7 * tall, .0, vPlace.y);
        float shade = mix(1., baked.a, low * step(-.5, worldN.y));
        ${hedge || leaf ? 'shade *= mix(.36, 1., smoothstep(.0, .58 * tall, vPlace.y));' : ''}
        ${own ? 'reflectedLight.directDiffuse *= .1; reflectedLight.directSpecular *= .1;' : ''}
        ${soft ? 'reflectedLight.directDiffuse /= 1. + 1.6 * max(max(reflectedLight.directDiffuse.r, reflectedLight.directDiffuse.g), reflectedLight.directDiffuse.b); reflectedLight.directSpecular /= 1. + 3. * reflectedLight.directSpecular.r;' : ''}
        reflectedLight.directDiffuse *= mix(1., shade, .45);
        reflectedLight.indirectDiffuse *= shade;
        reflectedLight.indirectSpecular *= shade;
        reflectedLight.indirectDiffuse += baked.rgb * bakeGain * diffuseColor.rgb * mix(1., shade, .5) * ${leaf ? '1.35' : '1.'};`)
  }
  material.customProgramCacheKey = () => `lit${leaf}${hedge}${probe}${own}${soft}`
  return material
}
