import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from './garden.js'
import { HEDGE, LAMP_COLORS, LAMP_Y, bakeLight, lit } from './light.js'
import { carvedStone, flagstones, foliage } from './textures.js'

const M = new T.Matrix4(), Q = new T.Quaternion(), P = new T.Vector3(), S = new T.Vector3(), E = new T.Euler(), C = new T.Color()

const lawn = t => { const c = t.clone(); c.repeat.set(55, 55); c.needsUpdate = true; return c }
let kit
function materials() {
  if (kit) return kit
  const stone = flagstones(), leafy = foliage(), carved = carvedStone()
  kit = {
    floor: lit(new T.MeshStandardMaterial({ ...stone, normalScale: new T.Vector2(1.1, 1.1) }), { probe: 0 }),
    hedge: lit(new T.MeshStandardMaterial({ ...leafy, metalness: 0 }), { hedge: true, probe: 0.24 }),
    leaf: lit(new T.MeshStandardMaterial({ roughness: 0.46, side: T.DoubleSide }), { leaf: true, probe: 0.2 }),
    petal: lit(new T.MeshStandardMaterial({ roughness: 0.6, side: T.DoubleSide }), { leaf: true, probe: 0.2 }),
    carved: lit(new T.MeshStandardMaterial({ ...carved }), { probe: 0.2 }),
    iron: lit(new T.MeshStandardMaterial({ color: 0x15171a, roughness: 0.42, metalness: 0.85 }), { probe: 0.2 }),
    grass: new T.MeshStandardMaterial({ map: lawn(leafy.map), normalMap: lawn(leafy.normalMap), color: 0x9aa585, roughness: 1 }),
    bark: new T.MeshStandardMaterial({ color: 0x1c1712, roughness: 1 }),
    crown: new T.MeshStandardMaterial({ roughness: 0.8, side: T.DoubleSide })
  }
  return kit
}

// Smooth wobble that is the same wherever two hedge pieces meet.
const wobble = (x, y, z) =>
  Math.sin(x * 5.1 + z * 3.7) * 0.4 + Math.sin(x * 2.3 - z * 6.1 + y * 4) * 0.35 + Math.sin(y * 9 + x * 8 + z * 7) * 0.25

function hedgeBody(garden, half) {
  const { hedge, isOpen, centre } = garden
  const position = [], normal = [], uv = [], index = []
  const cut = 6
  const toOpen = (x, z) => {
    let d = 0.5
    const i = Math.round(x), j = Math.round(z)
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
      if (!isOpen(i + a, j + b)) continue
      d = Math.min(d, Math.hypot(Math.max(0, Math.abs(x - i - a) - 0.5), Math.max(0, Math.abs(z - j - b) - 0.5)))
    }
    return d
  }
  const isHedge = new Set(hedge.map(h => h.join()))
  const filled = (x, z) => isHedge.has(`${Math.round(x)},${Math.round(z)}`)
  // Pulls hedge edges back from the path. Depends only on position, so pieces still join.
  const inset = (x, z) => {
    let a = 0, b = 0
    for (const s of [-0.02, 0.02]) for (const t of [-0.02, 0.02]) if (!filled(x + s, z + t)) { a -= Math.sign(s); b -= Math.sign(t) }
    return [Math.sign(a), Math.sign(b)]
  }
  const point = (x, y, z, nx, ny, nz) => {
    const w = wobble(x, y, z)
    let py = y
    if (y > HEDGE - 0.01) py = HEDGE + w * 0.025 - 0.1 * (1 - Math.min(1, toOpen(x, z) / 0.22)) ** 2
    const [ix, iz] = inset(x, z), pull = 0.1 + w * 0.03 + (y / HEDGE) * 0.02
    position.push(x - half + ix * pull, py, z - half + iz * pull)
    normal.push(nx, ny, nz)
    uv.push(...(ny ? [x * 0.7, z * 0.7] : [(nx ? z : x) * 0.7, y * 0.7]))
  }
  const face = (make) => {
    const start = position.length / 3
    for (let j = 0; j <= cut; j++) for (let i = 0; i <= cut; i++) make(i / cut, j / cut)
    for (let j = 0; j < cut; j++) for (let i = 0; i < cut; i++) {
      const a = start + j * (cut + 1) + i, b = a + 1, c = a + cut + 1, d = c + 1
      index.push(a, c, b, b, c, d)
    }
  }
  for (const [x, z] of hedge) {
    face((u, v) => point(x - 0.5 + u, HEDGE, z - 0.5 + v, 0, 1, 0))
    const bare = (a, b) => !isHedge.has(`${a},${b}`) && !(a === centre && b === centre)
    if (bare(x, z + 1)) face((u, v) => point(x - 0.5 + u, HEDGE * (1 - v), z + 0.5, 0, 0, 1))
    if (bare(x, z - 1)) face((u, v) => point(x + 0.5 - u, HEDGE * (1 - v), z - 0.5, 0, 0, -1))
    if (bare(x + 1, z)) face((u, v) => point(x + 0.5, HEDGE * (1 - v), z + 0.5 - u, 1, 0, 0))
    if (bare(x - 1, z)) face((u, v) => point(x - 0.5, HEDGE * (1 - v), z - 0.5 + u, -1, 0, 0))
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  return g
}

function leafShape() {
  const g = new T.BufferGeometry()
  const p = [0, 0, 0, -0.29, 0.3, 0.09, 0, 0.45, 0, 0.29, 0.3, 0.09, 0, 1, -0.12, -0.25, 0.66, 0.05, 0.25, 0.66, 0.05]
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3))
  g.setIndex([0, 2, 1, 0, 3, 2, 1, 2, 5, 2, 3, 6, 5, 2, 4, 2, 6, 4])
  g.computeVertexNormals()
  return g
}

function leaves(garden, half, rnd) {
  const { hedge, isOpen } = garden
  const list = []
  const add = (x, y, z, nx, ny, nz) => list.push([x, y, z, nx, ny, nz])
  for (const [x, z] of hedge) {
    for (let k = 0; k < 190; k++) {
      const u = rnd() - 0.5, v = rnd() - 0.5
      if (Math.abs(u) > 0.42 && isOpen(x + Math.sign(u), z)) continue
      if (Math.abs(v) > 0.42 && isOpen(x, z + Math.sign(v))) continue
      add(x + u, HEDGE - 0.05 + rnd() * 0.05, z + v, 0, 1, 0)
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const open = isOpen(x + dx, z + dz)
      for (let k = 0; k < (open ? 120 : 0); k++) {
        const u = rnd() - 0.5, y = 0.02 + rnd() ** 0.8 * (HEDGE - 0.05)
        add(x + dx * 0.385 + dz * u, y, z + dz * 0.385 + dx * u, dx, 0, dz)
      }
    }
  }
  const mesh = new T.InstancedMesh(leafShape(), kit.leaf, list.length)
  const up = new T.Vector3(0, 1, 0), n = new T.Vector3(), spin = new T.Quaternion()
  list.forEach(([x, y, z, nx, ny, nz], i) => {
    n.set(nx * 0.9 + rnd() - 0.5, ny * 0.7 + 0.35 + (rnd() - 0.5) * 0.9, nz * 0.9 + rnd() - 0.5).normalize()
    Q.setFromUnitVectors(up, n).multiply(spin.setFromAxisAngle(up, rnd() * 6.3))
    const s = 0.055 + rnd() * 0.055
    M.compose(P.set(x - half, y, z - half), Q, S.set(s, s, s))
    mesh.setMatrixAt(i, M)
    const fresh = rnd()
    C.setRGB(0.035 + fresh * 0.065, 0.085 + fresh * 0.1, 0.022 + rnd() * 0.025)
    if (rnd() < 0.035) C.setRGB(0.22, 0.13, 0.03)
    mesh.setColorAt(i, C)
  })
  mesh.receiveShadow = true
  return mesh
}

function blossoms(garden, half, rnd) {
  const one = new T.CircleGeometry(0.5, 5)
  one.translate(0, 0.45, 0)
  const flower = mergeGeometries([0, 1, 2, 3, 4].map(k => one.clone().scale(0.75, 1, 1).rotateX(0.5).rotateZ(k * Math.PI * 0.4)))
  const spots = []
  for (const [x, z] of garden.hedge) {
    if (rnd() > 0.34) continue
    const n = 2 + Math.floor(rnd() * 5), cx = rnd() - 0.5, cz = rnd() - 0.5, rose = rnd() < 0.3
    for (let k = 0; k < n; k++) spots.push([x + cx * 0.6 + (rnd() - 0.5) * 0.4, z + cz * 0.6 + (rnd() - 0.5) * 0.4, rose])
  }
  const mesh = new T.InstancedMesh(flower, kit.petal, spots.length)
  spots.forEach(([x, z, rose], i) => {
    const s = 0.045 + rnd() * 0.03
    M.compose(P.set(x - half, HEDGE + 0.035, z - half), Q.setFromEuler(E.set(-Math.PI / 2 + rnd() - 0.5, rnd() - 0.5, rnd() * 6)), S.setScalar(s))
    mesh.setMatrixAt(i, M)
    mesh.setColorAt(i, rose ? C.setRGB(0.8, 0.25, 0.32) : C.setRGB(0.85, 0.85, 0.78))
  })
  return mesh
}

const cyl = (a, b, h, n, x, y, z) => new T.CylinderGeometry(a, b, h, n).translate(x, y, z)

function lampPosts(garden, half) {
  const group = new T.Group(), iron = [], glass = []
  garden.lamps.forEach((l, i) => {
    const yaw = Math.atan2(l.lx - l.x, l.lz - l.z), reach = 0.62
    const parts = [
      cyl(0.026, 0.036, 1.32, 8, 0, 0.66, 0.1),
      cyl(0.05, 0.05, 0.03, 8, 0, 1.33, 0.1),
      new T.TorusGeometry(0.17, 0.014, 6, 14, Math.PI / 2).rotateY(-Math.PI / 2).translate(0, 1.2, 0.3),
      new T.CylinderGeometry(0.014, 0.014, reach - 0.1, 6).rotateX(Math.PI / 2).translate(0, 1.37, 0.1 + (reach - 0.1) / 2),
      new T.ConeGeometry(0.11, 0.075, 6).translate(0, LAMP_Y + 0.125, reach),
      cyl(0.008, 0.008, 0.08, 5, 0, LAMP_Y + 0.19, reach),
      cyl(0.075, 0.055, 0.025, 6, 0, LAMP_Y - 0.09, reach)
    ]
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3
      parts.push(cyl(0.006, 0.006, 0.18, 4, Math.sin(a) * 0.075, LAMP_Y, reach + Math.cos(a) * 0.075))
    }
    const move = g => g.rotateY(yaw).translate(l.x - half, 0, l.z - half)
    parts.forEach(p => iron.push(move(p.toNonIndexed())))
    const g = move(new T.SphereGeometry(0.048, 12, 10).scale(1, 1.25, 1).translate(0, LAMP_Y - 0.01, reach))
    const c = LAMP_COLORS[i % LAMP_COLORS.length], n = g.attributes.position.count
    g.setAttribute('color', new T.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, k) => c[k % 3]), 3))
    glass.push(g)
  })
  const frame = new T.Mesh(mergeGeometries(iron), kit.iron)
  frame.castShadow = false
  frame.receiveShadow = true
  const bulbs = new T.Mesh(mergeGeometries(glass), new T.MeshBasicMaterial({ vertexColors: true }))
  group.add(frame, bulbs)
  group.bulbs = bulbs
  return group
}

function well() {
  const group = new T.Group(), rnd = random(5)
  const blocks = []
  for (let row = 0; row < 3; row++) for (let k = 0; k < 11; k++) {
    const g = new T.BoxGeometry(0.215, 0.125, 0.13, 2, 2, 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * 0.95, p.getY(i) * (1 - Math.abs(p.getX(i))), p.getZ(i))
    g.computeVertexNormals()
    const a = (k + row * 0.5) / 11 * Math.PI * 2
    blocks.push(g.rotateY(a + (rnd() - 0.5) * 0.08).translate(Math.sin(a) * 0.36, 0.065 + row * 0.128, Math.cos(a) * 0.36))
  }
  const ring = new T.Mesh(mergeGeometries(blocks), kit.carved)
  ring.castShadow = ring.receiveShadow = true
  const water = new T.Mesh(new T.CircleGeometry(0.31, 32).rotateX(-Math.PI / 2), new T.ShaderMaterial({
    uniforms: { time: { value: 0 } },
    vertexShader: 'varying vec2 v;void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 v;uniform float time;void main(){
      float r=length(v)*2.,a=atan(v.y,v.x);
      float s=.5+.5*sin(a*3.+r*9.-time*1.6)*sin(a*2.-r*5.+time);
      gl_FragColor=vec4(mix(vec3(.03,.02,.12),vec3(.42,.2,1.3),s*(1.-r*.7)),1.);}`
  }))
  water.position.y = 0.27
  group.add(ring, water)
  group.water = water
  return group
}

function meadow(garden, half, rnd) {
  const { size } = garden
  const used = new Set([...garden.hedge, ...garden.open].map(p => p.join()))
  const filled = (x, z) => used.has(`${Math.round(x + half)},${Math.round(z + half)}`)
  const group = new T.Group()
  const ground = new T.Mesh(new T.CircleGeometry(70, 48).rotateX(-Math.PI / 2), kit.grass)
  ground.position.y = -0.03
  ground.receiveShadow = true
  const trunks = [], crowns = [], around = 40
  for (let k = 0; k < around; k++) {
    const a = k / around * Math.PI * 2 + rnd() * 0.1, r = size * 0.72 + 2.5 + rnd() * 9
    const x = Math.cos(a) * r, z = Math.sin(a) * r, h = 1.5 + rnd() * 1.4
    trunks.push(cyl(0.09, 0.17, h, 7, x, h / 2, z))
    for (let b = 0; b < 5; b++) crowns.push([x + (rnd() - 0.5) * 1.7, h + rnd() * 1.4, z + (rnd() - 0.5) * 1.7, 0.7 + rnd() * 0.6])
  }
  const wood = new T.Mesh(mergeGeometries(trunks), kit.bark)
  const each = 230, mesh = new T.InstancedMesh(leafShape(), kit.crown, crowns.length * each)
  crowns.forEach(([x, y, z, s], i) => {
    for (let k = 0; k < each; k++) {
      P.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(s * (0.72 + rnd() * 0.3))
      const lift = P.y / s
      P.y *= 0.8
      P.x += x; P.y += y; P.z += z
      M.compose(P, Q.setFromEuler(E.set(rnd() * 6, rnd() * 6, rnd() * 6)), S.setScalar(0.2 + rnd() * 0.14))
      mesh.setMatrixAt(i * each + k, M)
      const g = 0.03 + Math.max(0, lift) * 0.05 + rnd() * 0.02
      mesh.setColorAt(i * each + k, C.setRGB(g * 0.65, g * 1.25, g * 0.6))
    }
  })
  const blades = 16000, tuft = new T.InstancedMesh(new T.ConeGeometry(0.016, 0.17, 3).translate(0, 0.07, 0), kit.crown, blades)
  for (let k = 0; k < blades; k++) {
    let x, z
    do { const a = rnd() * 6.283, r = size * 0.4 + rnd() * size * 0.55; x = Math.cos(a) * r; z = Math.sin(a) * r } while (filled(x, z))
    M.compose(P.set(x, -0.03, z), Q.setFromEuler(E.set((rnd() - 0.5) * 0.7, rnd() * 6, (rnd() - 0.5) * 0.7)), S.setScalar(0.5 + rnd() * 0.8))
    tuft.setMatrixAt(k, M)
    const g = 0.1 + rnd() * 0.1
    tuft.setColorAt(k, C.setRGB(g * 0.7, g * 1.2, g * 0.45))
  }
  tuft.receiveShadow = true
  group.add(ground, wood, mesh, tuft)
  return group
}

export function buildWorld(garden) {
  materials()
  bakeLight(garden)
  const { centre } = garden
  const half = centre, rnd = random(garden.level * 13 + 3)
  const group = new T.Group()

  const slab = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
  const plane = mergeGeometries([...garden.open, ...garden.hedge, [half, half]].map(([x, z]) => slab.clone().translate(x - half, 0, z - half)))
  const uv = plane.attributes.uv, spot = plane.attributes.position
  for (let i = 0; i < uv.count; i++) uv.setXY(i, spot.getX(i) / 3.8, -spot.getZ(i) / 3.8)
  const floor = new T.Mesh(plane, kit.floor)
  floor.receiveShadow = true

  const body = new T.Mesh(hedgeBody(garden, half), kit.hedge)
  body.castShadow = body.receiveShadow = true

  const lamps = lampPosts(garden, half)
  const court = well()
  group.add(floor, body, leaves(garden, half, rnd), blossoms(garden, half, rnd), lamps, court, meadow(garden, half, rnd))
  group.traverse(o => { o.frustumCulled = o === floor })
  return {
    group, half, lamps, court,
    dispose() {
      group.traverse(o => { o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose() })
    }
  }
}
