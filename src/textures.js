import * as T from 'three'
import { random } from './garden.js'

const mix = (a, b, t) => a + (b - a) * t
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

// Noise that wraps, so the texture can repeat without seams.
function wrapNoise(seed, cells) {
  const rnd = random(seed), v = Float32Array.from({ length: cells * cells }, rnd)
  return (x, y) => {
    x *= cells; y *= cells
    const i = Math.floor(x), j = Math.floor(y)
    const u = smooth(0, 1, x - i), w = smooth(0, 1, y - j)
    const g = (a, b) => v[((b % cells + cells) % cells) * cells + ((a % cells + cells) % cells)]
    return mix(mix(g(i, j), g(i + 1, j), u), mix(g(i, j + 1), g(i + 1, j + 1), u), w)
  }
}
function layered(seed, base, octaves) {
  const parts = Array.from({ length: octaves }, (_, k) => wrapNoise(seed + k * 17, base << k))
  return (x, y) => parts.reduce((s, f, k) => s + f(x, y) * 0.5 ** (k + 1), 0) / (1 - 0.5 ** octaves)
}

function texture(data, size, srgb) {
  const t = new T.DataTexture(data, size, size, T.RGBAFormat)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.minFilter = T.LinearMipmapLinearFilter
  t.magFilter = T.LinearFilter
  t.generateMipmaps = true
  t.anisotropy = 8
  if (srgb) t.colorSpace = T.SRGBColorSpace
  t.needsUpdate = true
  return t
}

// paint(x, y) gives { h, c: [r, g, b], r } for one point; height becomes a normal map.
function surface(size, bump, paint) {
  const height = new Float32Array(size * size)
  const color = new Uint8Array(size * size * 4), normal = new Uint8Array(size * size * 4), rough = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, p = paint(x / size, y / size)
    height[i] = p.h
    for (let k = 0; k < 3; k++) color[i * 4 + k] = Math.min(255, Math.max(0, p.c[k] * 255))
    rough[i * 4 + 1] = Math.min(255, Math.max(0, p.r * 255))
    color[i * 4 + 3] = rough[i * 4 + 3] = normal[i * 4 + 3] = 255
  }
  const at = (x, y) => height[((y + size) % size) * size + (x + size) % size]
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4
    const nx = (at(x - 1, y) - at(x + 1, y)) * bump, ny = (at(x, y - 1) - at(x, y + 1)) * bump
    const l = Math.hypot(nx, ny, 1)
    normal[i] = (nx / l * 0.5 + 0.5) * 255
    normal[i + 1] = (ny / l * 0.5 + 0.5) * 255
    normal[i + 2] = (1 / l * 0.5 + 0.5) * 255
  }
  return { map: texture(color, size, true), normalMap: texture(normal, size), roughnessMap: texture(rough, size) }
}

export function flagstones() {
  const n = 11, rnd = random(77)
  const pts = Array.from({ length: n * n }, () => [rnd() * 0.72 + 0.14, rnd() * 0.72 + 0.14, rnd(), rnd()])
  const coarse = layered(5, 4, 5), fine = layered(9, 32, 4), moss = layered(21, 6, 4), damp = layered(33, 3, 3)
  return surface(1024, 9, (u, v) => {
    const wx = u + (coarse(u, v) - 0.5) * 0.02, wy = v + (moss(u, v) - 0.5) * 0.02
    const X = wx * n, Y = wy * n, ci = Math.floor(X), cj = Math.floor(Y)
    let d1 = 9, d2 = 9, id = 0
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      const k = ((cj + b + n) % n) * n + (ci + a + n) % n
      const d = Math.hypot(ci + a + pts[k][0] - X, cj + b + pts[k][1] - Y)
      if (d < d1) { d2 = d1; d1 = d; id = k } else if (d < d2) d2 = d
    }
    const stone = smooth(0.03, 0.17, d2 - d1)
    const [, , tone, hue] = pts[id]
    const f = fine(u, v), c = coarse(u, v), m = smooth(0.45, 0.72, moss(u, v)) * (1 - stone * 0.75)
    const wet = smooth(0.5, 0.66, damp(u, v))
    const shade = (0.27 + tone * 0.17 + (f - 0.5) * 0.24 + (c - 0.5) * 0.14) * mix(0.32, 1, stone) * mix(1, 0.66, wet)
    const base = [shade * (1.03 + hue * 0.08), shade * 0.99, shade * (0.95 - hue * 0.1)]
    const green = [0.075, 0.115, 0.035]
    return {
      h: stone * 0.75 + f * 0.24 * stone + tone * 0.14 + m * f * 0.3,
      c: base.map((x, k) => mix(x, green[k] * (0.6 + f), m * 0.85)),
      r: mix(mix(0.92, 0.62 + f * 0.25, stone), 0.2 + f * 0.16, wet * (1 - m))
    }
  })
}

export function foliage() {
  const a = layered(3, 16, 4), b = layered(12, 6, 3)
  return surface(512, 12, (u, v) => {
    const f = a(u, v), g = b(u, v), s = 0.25 + f * 1.1
    return { h: f, c: [0.055 * s + g * 0.02, 0.105 * s + g * 0.03, 0.035 * s], r: 0.9 }
  })
}

export function carvedStone() {
  const a = layered(41, 6, 6), b = layered(47, 24, 3)
  return surface(512, 7, (u, v) => {
    const f = a(u, v), p = smooth(0.62, 0.7, b(u, v)), s = 0.3 + f * 0.3 - p * 0.13
    return { h: f - p * 0.35, c: [s * 1.02, s, s * 0.93], r: 0.72 + f * 0.25 }
  })
}
