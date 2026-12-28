import * as T from 'three'

const CELL = 4
const cell = (x, z) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`

function gather(count, place) {
  const cells = new Map()
  for (let i = 0; i < count; i++) {
    const [x, y, z] = place(i), key = cell(x, z)
    if (!cells.has(key)) cells.set(key, { list: [], box: new T.Box3() })
    const c = cells.get(key)
    c.list.push(i)
    c.box.expandByPoint(new T.Vector3(x, y, z))
  }
  return [...cells.values()].map(({ list, box }) => {
    const ball = box.getBoundingSphere(new T.Sphere())
    // Room for the size of each leaf or hedge piece, and for the wind.
    ball.radius += 0.6
    return { list, ball }
  })
}

// Steps through a list in a mixed order, so its first part is an even sample of the whole.
function mixed(list) {
  const n = list.length, gcd = (a, b) => (b ? gcd(b, a % b) : a)
  let step = Math.max(1, Math.round(n * 0.618))
  while (gcd(step, n) > 1) step++
  return list.map((_, i) => list[(i * step) % n])
}

function splitCopies(mesh) {
  const from = mesh.instanceMatrix.array, color = mesh.instanceColor.array
  return gather(mesh.count, i => [from[i * 16 + 12], from[i * 16 + 13], from[i * 16 + 14]]).map(({ list, ball }) => {
    const part = new T.InstancedMesh(mesh.geometry, mesh.material, 0)
    const m = new Float32Array(list.length * 16), c = new Float32Array(list.length * 3)
    mixed(list).forEach((i, k) => {
      m.set(from.subarray(i * 16, i * 16 + 16), k * 16)
      c.set(color.subarray(i * 3, i * 3 + 3), k * 3)
    })
    part.instanceMatrix = new T.InstancedBufferAttribute(m, 16)
    part.instanceColor = new T.InstancedBufferAttribute(c, 3)
    part.count = part.userData.all = list.length
    part.boundingSphere = ball
    return part
  })
}

function splitSolid(mesh) {
  const { geometry } = mesh, at = geometry.attributes.position, index = geometry.index.array
  return gather(index.length / 3, i => [at.getX(index[i * 3]), at.getY(index[i * 3]), at.getZ(index[i * 3])]).map(({ list, ball }) => {
    const g = new T.BufferGeometry()
    for (const k in geometry.attributes) g.setAttribute(k, geometry.attributes[k])
    g.setIndex(list.flatMap(i => [index[i * 3], index[i * 3 + 1], index[i * 3 + 2]]))
    g.boundingSphere = ball
    return new T.Mesh(g, mesh.material)
  })
}

// Cuts the big garden meshes into squares, so squares that are off screen are never drawn.
// Returns a function that thins out the leaves, for when the camera is far away.
export function chunk(group) {
  const copies = []
  for (const mesh of group.children.slice()) {
    if (mesh.isGroup) { copies.push(...chunk(mesh).copies); continue }
    const big = mesh.isInstancedMesh || mesh.geometry?.index?.count > 20000
    if (!big) continue
    const parts = mesh.isInstancedMesh ? splitCopies(mesh) : splitSolid(mesh)
    for (const p of parts) {
      p.castShadow = mesh.castShadow
      p.receiveShadow = mesh.receiveShadow
    }
    if (mesh.isInstancedMesh) copies.push(...parts)
    group.remove(mesh)
    group.add(...parts)
  }
  return { copies, thin(share) { for (const c of copies) c.count = Math.ceil(c.userData.all * share) } }
}
