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

// Thousands of small overlapping leaves stamped into one repeating picture.
export function foliage() {
  const size = 1024, rnd = random(19)
  const high = new Float32Array(size * size), tone = new Float32Array(size * size * 3)
  const count = 5200
  for (let n = 0; n < count; n++) {
    const depth = n / count, cx = rnd() * size, cy = rnd() * size, a = rnd() * 6.283
    const long = 17 + rnd() * 15, wide = long * (0.42 + rnd() * 0.16), cos = Math.cos(a), sin = Math.sin(a)
    const light = (0.25 + depth * 0.75) * (0.7 + rnd() * 0.5), warm = rnd() < 0.03 ? 1 : 0, yellow = rnd()
    for (let y = -long | 0; y <= long; y++) for (let x = -long | 0; x <= long; x++) {
      const u = (x * cos + y * sin) / long, v = (y * cos - x * sin) / wide
      const edge = Math.abs(v) / Math.max(0.001, (1 - u * u) * (1 - u * 0.35))
      if (edge > 1 || Math.abs(u) >= 1) continue
      const i = (((cy | 0) + y + size) % size) * size + ((cx | 0) + x + size) % size
      const vein = Math.exp(-((v * 11) ** 2)) + 0.4 * Math.exp(-(((((u * 5 - Math.abs(v) * 2) % 1 + 1) % 1 - 0.5) * 7) ** 2))
      high[i] = depth * 1.1 + (1 - edge * edge) * 0.13 - vein * 0.035 + u * 0.07
      const s = light * (0.86 + vein * 0.2) * (1 - edge ** 6 * 0.3)
      tone[i * 3] = s * (0.13 + yellow * 0.08 + warm * 0.24)
      tone[i * 3 + 1] = s * (0.27 + yellow * 0.05 - warm * 0.05)
      tone[i * 3 + 2] = s * (0.09 - yellow * 0.03)
    }
  }
  return surface(size, 5, (u, v) => {
    const i = Math.round(v * size) * size + Math.round(u * size)
    return { h: high[i], c: [tone[i * 3], tone[i * 3 + 1], tone[i * 3 + 2]], r: 0.5 + (1 - Math.min(1, high[i])) * 0.4 }
  })
}

export function carvedStone() {
  const a = layered(41, 6, 6), b = layered(47, 24, 3)
  return surface(512, 7, (u, v) => {
    const f = a(u, v), p = smooth(0.62, 0.7, b(u, v)), s = 0.3 + f * 0.3 - p * 0.13
    return { h: f - p * 0.35, c: [s * 1.02, s, s * 0.93], r: 0.72 + f * 0.25 }
  })
}
