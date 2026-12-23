import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from './garden.js'
import { lit } from './light.js'

const std = (color, roughness = 0.6, more = {}, own = false) => lit(new T.MeshStandardMaterial({ color, roughness, ...more }), { probe: 0, own, soft: !own })
const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o }
const ball = (r, a = 20, b = 14) => new T.SphereGeometry(r, a, b)
const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })
const cloudy = (size, color, opacity = 1) => {
  const s = new T.Sprite(new T.SpriteMaterial({ map: halo(), color, opacity, blending: T.AdditiveBlending, depthWrite: false, transparent: true }))
  s.scale.setScalar(size)
  return s
}
let haloMap
export function halo() {
  if (haloMap) return haloMap
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.25, 'rgba(255,255,255,.35)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  x.fillStyle = g
  x.fillRect(0, 0, 64, 64)
  return (haloMap = new T.CanvasTexture(c))
}

// The hero: a small copper lantern on two boots, with a flame for a heart.
export function lampkin() {
  const root = new T.Group(), body = new T.Group()
  root.add(body)
  const copper = std(0xb04a20, 0.32, { metalness: 0.55, emissive: 0x5a2208, emissiveIntensity: 0.4, flatShading: true }, true), dark = std(0x1a0d08, 0.5, {}, true)
  const profile = (pts, m, n = 6) => mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), n), m)
  const base = profile([[0, 0.12], [0.15, 0.12], [0.19, 0.15], [0.185, 0.19], [0.15, 0.205], [0, 0.205]], copper)
  const lid = new T.Group()
  lid.add(profile([[0, 0.7], [0.03, 0.69], [0.05, 0.64], [0.12, 0.585], [0.225, 0.535], [0.225, 0.515], [0.15, 0.51], [0, 0.51]], copper))
  const ring = mesh(new T.TorusGeometry(0.055, 0.011, 8, 20), copper, 0, 0.745, 0)
  lid.add(ring)
  // Little vents and a bright rim, so the lid reads well from above.
  const vents = []
  for (let k = 0; k < 6; k++) vents.push(new T.BoxGeometry(0.05, 0.012, 0.022).rotateX(0.45).translate(0, 0.578, 0.142).rotateY(k * Math.PI / 3 + Math.PI / 6))
  lid.add(mesh(mergeGeometries(vents), glow(2.2, 0.95, 0.25)))
  lid.add(mesh(new T.TorusGeometry(0.222, 0.012, 6, 6).rotateX(Math.PI / 2).rotateY(Math.PI / 6), copper, 0, 0.525, 0))
  const bars = []
  for (let k = 0; k < 6; k++) {
    const a = k * Math.PI / 3 + Math.PI / 6
    bars.push(new T.CylinderGeometry(0.0095, 0.0095, 0.33, 6).translate(Math.sin(a) * 0.158, 0.36, Math.cos(a) * 0.158))
  }
  const pane = std(0xffb066, 0.08, { emissive: 0xff7a24, emissiveIntensity: 0.35, transparent: true, opacity: 0.42, depthWrite: false }, true)
  const glass = mesh(new T.CylinderGeometry(0.15, 0.14, 0.31, 6).rotateY(Math.PI / 6), pane, 0, 0.36, 0)
  const flame = mesh(ball(0.06, 14, 12).scale(1, 1.7, 1), glow(2.6, 1.05, 0.25), 0, 0.36, 0)
  const heart = mesh(ball(0.03, 10, 8).scale(1, 1.6, 1), glow(3.6, 2.7, 1.5), 0, 0.33, 0.02)
  const face = new T.Group()
  for (const s of [-1, 1]) {
    face.add(mesh(ball(0.027, 12, 10).scale(0.85, 1.35, 0.5), dark, s * 0.05, 0.4, 0.142))
    face.add(mesh(ball(0.007, 8, 6), glow(3, 3, 3), s * 0.05 + 0.008, 0.417, 0.156))
  }
  const boots = [-1, 1].map(s => {
    const b = new T.Group()
    b.add(mesh(ball(0.062, 14, 10).scale(1, 0.72, 1.4), dark, 0, 0.04, 0.02), mesh(new T.CylinderGeometry(0.028, 0.034, 0.1, 8), dark, 0, 0.09, -0.01))
    b.position.x = s * 0.075
    root.add(b)
    return b
  })
  const aura = cloudy(1.3, new T.Color(1, 0.42, 0.12), 0.1)
  aura.position.y = 0.38
  body.add(base, lid, mesh(mergeGeometries(bars), copper), flame, heart, face, glass, aura)
  root.traverse(o => { if (o.isMesh) o.receiveShadow = false })

  let step = 0
  return {
    root,
    pose(dt, time, { moving, speed, flare, dying }) {
      step += dt * speed * 3.1 * (moving ? 1 : 0)
      const walk = moving ? 1 : 0
      boots.forEach((b, k) => {
        const p = step + k * Math.PI
        b.position.z = Math.sin(p) * 0.085 * walk
        b.position.y = Math.max(0, Math.cos(p)) * 0.06 * walk
      })
      body.position.y = Math.abs(Math.sin(step)) * 0.03 * walk + Math.sin(time * 2) * 0.005
      body.rotation.z = Math.sin(step) * 0.07 * walk
      body.rotation.x = 0.09 * walk
      ring.rotation.x = Math.sin(step * 1.0) * 0.5 * walk
      const flicker = 1 + Math.sin(time * 17) * 0.05 + Math.sin(time * 29) * 0.04
      const life = Math.max(0, 1 - dying * 1.3), big = 1 + flare * 0.7
      flame.scale.set(life * big, life * flicker * big, life * big)
      heart.scale.setScalar(life * flicker)
      pane.emissiveIntensity = life * (0.9 + flare * 1.2)
      aura.material.opacity = life * (0.09 + flare * 0.3)
      aura.scale.setScalar(1.3 + flare * 1.2)
      root.rotation.z = dying * 1.45
      lid.position.y = Math.sin(Math.min(1, dying) * Math.PI) * 0.25
      return life * flicker
    }
  }
}

const eyes = (color, r, gap, y, z) => {
  const g = new T.Group()
  for (const s of [-1, 1]) g.add(mesh(ball(r, 12, 10), color, s * gap, y, z), mesh(ball(r * 0.5, 8, 6), new T.MeshBasicMaterial({ color: 0x050508 }), s * gap, y, z + r * 0.72))
  return g
}

// A rolling knot of thorns.
function bristle() {
  const root = new T.Group(), roll = new T.Group(), rnd = random(8)
  const bark = std(0x5a1420, 0.65), tip = std(0xc23a2c, 0.4)
  const core = new T.IcosahedronGeometry(0.2, 3), p = core.attributes.position
  for (let i = 0; i < p.count; i++) {
    const s = 1 + Math.sin(p.getX(i) * 31) * Math.sin(p.getY(i) * 27) * Math.sin(p.getZ(i) * 29) * 0.12
    p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s)
  }
  core.computeVertexNormals()
  const spikes = [], up = new T.Vector3(0, 1, 0), v = new T.Vector3()
  for (let k = 0; k < 64; k++) {
    const y = 1 - (k + 0.5) / 32, r = Math.sqrt(1 - y * y), a = k * 2.39996
    v.set(Math.cos(a) * r, y, Math.sin(a) * r)
    const h = 0.12 + rnd() * 0.07
    spikes.push(new T.ConeGeometry(0.024, h, 5).translate(0, 0.18 + h / 2, 0).applyQuaternion(new T.Quaternion().setFromUnitVectors(up, v)))
  }
  const vines = [0, 1, 2].map(k => new T.TorusGeometry(0.205, 0.02, 6, 24).rotateX(k * 1.1).rotateY(k * 2))
  roll.add(mesh(mergeGeometries(vines), bark), mesh(core, bark), mesh(mergeGeometries(spikes), tip))
  roll.position.y = 0.31
  root.add(roll, eyes(glow(4, 1.5, 0.2), 0.042, 0.075, 0.37, 0.235))
  return { root, skins: [bark, tip], move: (time, dt, v) => { roll.rotation.x += dt * v * 3.2 } }
}

// A big dusty moth that glides between the hedges.
function duskwing() {
  const root = new T.Group(), body = new T.Group()
  const fur = std(0x6d5a86, 0.95), wing = std(0x8f6bd0, 0.7, { side: T.DoubleSide, emissive: 0x2a1450, emissiveIntensity: 0.6 })
  const spot = new T.MeshBasicMaterial({ color: new T.Color(0.5, 1.3, 1.6), side: T.DoubleSide })
  const shape = new T.Shape()
  shape.moveTo(0, 0.05)
  shape.bezierCurveTo(0.12, 0.26, 0.36, 0.27, 0.4, 0.17)
  shape.bezierCurveTo(0.38, 0.05, 0.3, 0.01, 0.24, -0.01)
  shape.bezierCurveTo(0.34, -0.1, 0.25, -0.25, 0.14, -0.22)
  shape.bezierCurveTo(0.06, -0.18, 0.02, -0.1, 0, -0.05)
  const wings = [-1, 1].map(s => {
    const g = new T.Group()
    const m = mesh(new T.ShapeGeometry(shape, 10).rotateX(Math.PI / 2), wing), o = mesh(new T.RingGeometry(0.022, 0.042, 16).rotateX(-Math.PI / 2), spot, 0.27, 0.006, 0.13)
    g.add(m, o)
    g.scale.x = s
    body.add(g)
    return g
  })
  body.add(mesh(new T.CapsuleGeometry(0.06, 0.16, 6, 12).rotateX(Math.PI / 2), fur, 0, 0, -0.03), mesh(ball(0.078), fur, 0, 0.02, 0.13))
  for (const s of [-1, 1]) {
    const curve = new T.QuadraticBezierCurve3(new T.Vector3(s * 0.03, 0.07, 0.16), new T.Vector3(s * 0.08, 0.2, 0.2), new T.Vector3(s * 0.15, 0.19, 0.3))
    body.add(mesh(new T.TubeGeometry(curve, 8, 0.008, 5), fur))
  }
  body.add(eyes(glow(0.8, 2.6, 3.2), 0.032, 0.045, 0.035, 0.19))
  root.add(body)
  return {
    root, skins: [fur, wing],
    move: time => {
      const beat = Math.sin(time * 13)
      wings.forEach((w, k) => { w.rotation.z = (k ? 1 : -1) * (0.3 + beat * 0.62) })
      body.position.y = 0.47 - beat * 0.035 + Math.sin(time * 2.1) * 0.04
      body.rotation.x = 0.16
    }
  }
}

// A garden statue of a toad that woke up in a bad mood.
function grump() {
  const root = new T.Group(), body = new T.Group()
  const stone = std(0x7d8a74, 0.85), belly = std(0xa3a688, 0.9)
  const lump = (r, m, x, y, z, a, b, c) => mesh(ball(r).scale(a, b, c), m, x, y, z)
  body.add(lump(0.2, stone, 0, 0.19, -0.02, 1.12, 0.85, 1.1), lump(0.155, belly, 0, 0.15, 0.09, 1.1, 0.8, 0.9), lump(0.15, stone, 0, 0.29, 0.11, 1.25, 0.66, 1))
  body.add(mesh(new T.TorusGeometry(0.125, 0.011, 6, 20, Math.PI).rotateX(Math.PI / 2 + 0.16), std(0x2c3228, 0.9), 0, 0.27, 0.13))
  const rnd = random(4), warts = []
  for (let k = 0; k < 22; k++) {
    const a = rnd() * 6.3, h = 0.2 + rnd() * 0.75
    warts.push(ball(0.014 + rnd() * 0.013, 7, 5).translate(Math.sin(a) * 0.215 * Math.cos(h), 0.19 + Math.sin(h) * 0.165, Math.cos(a) * 0.2 * Math.cos(h) - 0.02))
  }
  body.add(mesh(mergeGeometries(warts), stone))
  const legs = [-1, 1].map(s => {
    const g = new T.Group()
    g.add(lump(0.1, stone, 0, 0.09, 0, 0.75, 0.9, 1.5), lump(0.055, stone, s * 0.03, 0.025, 0.12, 1.2, 0.45, 1.6))
    g.position.set(s * 0.2, 0, -0.08)
    root.add(g)
    body.add(lump(0.05, stone, s * 0.13, 0.06, 0.18, 0.8, 1.3, 0.9), lump(0.066, stone, s * 0.095, 0.38, 0.1, 1, 1, 1))
    return g
  })
  body.add(eyes(glow(0.5, 2.8, 1.5), 0.043, 0.097, 0.395, 0.137))
  root.add(body)
  return {
    root, skins: [stone, belly],
    move: time => {
      const p = (time * 2.5) % 1, up = Math.sin(Math.min(1, p / 0.7) * Math.PI)
      root.children.forEach(c => { c.position.y = up * 0.19 })
      const squash = p > 0.7 ? Math.sin((p - 0.7) / 0.3 * Math.PI) * 0.17 : -up * 0.08
      body.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6)
      legs.forEach(l => { l.rotation.x = up * 0.7 })
    }
  }
}

// A sleepwalking mushroom. Harmless until it spots you.
function morel() {
  const root = new T.Group(), body = new T.Group()
  const cap = std(0x2f6fb0, 0.38), stem = std(0xd8c9a8, 0.8), gill = std(0xb79c79, 0.9)
  const lathe = (pts, m) => mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)), 28), m)
  body.add(lathe([[0, 0.03], [0.1, 0.03], [0.135, 0.09], [0.11, 0.2], [0.09, 0.34], [0, 0.36]], stem))
  const hat = new T.Group()
  hat.add(lathe([[0, 0.36], [0.1, 0.325], [0.265, 0.3], [0.285, 0.315]], gill), lathe([[0.285, 0.315], [0.28, 0.36], [0.215, 0.46], [0.12, 0.56], [0.045, 0.63], [0, 0.64]], cap))
  const dots = []
  for (const [a, h, r] of [[0.3, 0.2, 0.038], [1.5, 0.5, 0.03], [2.4, 0.2, 0.045], [3.7, 0.45, 0.035], [4.6, 0.15, 0.03], [5.5, 0.55, 0.032]]) {
    const rad = 0.27 - h * 0.3
    dots.push(ball(r, 10, 8).scale(1, 0.6, 1).translate(Math.sin(a) * rad, 0.37 + h * 0.36, Math.cos(a) * rad))
  }
  hat.add(mesh(mergeGeometries(dots), glow(0.5, 1.1, 1.5)))
  body.add(hat, eyes(glow(3.4, 2.7, 0.9), 0.03, 0.045, 0.2, 0.105))
  const feet = [-1, 1].map(s => { const f = mesh(ball(0.05).scale(1, 0.6, 1.4), stem, s * 0.065, 0.03, 0.02); root.add(f); return f })
  root.add(body)
  return {
    root, skins: [cap, stem, gill],
    move: time => {
      const p = time * 7
      body.rotation.z = Math.sin(p) * 0.13
      hat.rotation.z = Math.sin(p - 0.8) * 0.08
      body.position.y = Math.abs(Math.cos(p)) * 0.025
      feet.forEach((f, k) => { f.position.z = Math.sin(p + k * Math.PI) * 0.07; f.position.y = 0.03 + Math.max(0, Math.cos(p + k * Math.PI)) * 0.04 })
    }
  }
}

const PALE = new T.Color(0.4, 0.6, 0.78)
export function foe(kind) {
  const f = { bristle, duskwing, grump, morel }[kind]()
  const colors = f.skins.map(m => m.color.clone()), glows = f.skins.map(m => [m.emissive.clone(), m.emissiveIntensity])
  f.root.traverse(o => { if (o.isMesh && o.material.isMeshStandardMaterial) o.castShadow = o.receiveShadow = true })
  const soul = new T.Group()
  soul.add(mesh(ball(0.05), glow(1.6, 2.6, 4)), cloudy(0.8, new T.Color(0.35, 0.6, 1.2), 0.8))
  soul.position.y = 0.45
  const holder = new T.Group()
  holder.add(f.root, soul)
  let pale = 0
  return {
    root: holder,
    pose(dt, time, state, ending, speed) {
      const home = state === 'home'
      soul.visible = home
      f.root.visible = !home
      const goal = state === 'dazed' ? (ending && Math.sin(time * 16) > 0 ? 0.15 : 1) : 0
      pale += (goal - pale) * Math.min(1, dt * 14)
      f.skins.forEach((m, i) => {
        m.color.copy(colors[i]).lerp(PALE, pale)
        m.emissive.copy(glows[i][0]).lerp(PALE, pale)
        m.emissiveIntensity = glows[i][1] * (1 - pale) + pale * 0.1
      })
      f.move(state === 'dazed' ? time * 0.6 : time, dt, speed)
      f.root.rotation.z = Math.sin(time * 34) * 0.05 * pale
    }
  }
}

export function sunflower() {
  const root = new T.Group(), head = new T.Group()
  const petals = [], leaf = new T.CircleGeometry(0.06, 8).scale(0.55, 1.5, 1).translate(0, 0.12, 0)
  for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 9; k++) petals.push(leaf.clone().rotateX(0.35 + ring * 0.35).rotateZ((k + ring * 0.5) / 9 * Math.PI * 2).translate(0, 0, ring * 0.012))
  head.add(mesh(mergeGeometries(petals), new T.MeshBasicMaterial({ color: new T.Color(2.4, 0.75, 1.1), side: T.DoubleSide })))
  head.add(mesh(ball(0.055).scale(1, 1, 0.6), glow(5, 3.6, 2)))
  head.rotation.x = -1.05
  head.position.y = 0.36
  const aura = cloudy(1.3, new T.Color(1, 0.25, 0.5), 0.45)
  aura.position.y = 0.36
  root.add(head, aura, mesh(new T.CylinderGeometry(0.01, 0.014, 0.34, 6), std(0x2f5a22, 0.7), 0, 0.17, 0))
  root.spin = head
  return root
}

export function acorn() {
  const root = new T.Group(), gold = std(0xffb93a, 0.22, { metalness: 0.95, emissive: 0x6a3500, emissiveIntensity: 0.7 }), cap = std(0x7a4a20, 0.7)
  const nut = mesh(new T.LatheGeometry([[0, 0], [0.05, 0.035], [0.1, 0.11], [0.115, 0.19], [0.1, 0.23], [0, 0.24]].map(p => new T.Vector2(...p)), 24), gold)
  const hat = mesh(new T.LatheGeometry([[0.13, 0.21], [0.13, 0.25], [0.08, 0.3], [0.02, 0.32], [0.015, 0.38], [0, 0.38]].map(p => new T.Vector2(...p)), 24), cap)
  const aura = cloudy(1, new T.Color(1, 0.65, 0.2), 0.4)
  aura.position.y = 0.2
  root.add(nut, hat, aura)
  return root
}
