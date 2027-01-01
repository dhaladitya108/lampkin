export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]
export const opposite = d => (d + 2) % 4

export function random(seed) {
  let s = seed >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Every garden is grown from its level number, so level 3 is always the same level 3.
// `plan` gives its size, outline and paths.
export function growGarden(level, { nodes, shape, loops, straight }) {
  const rnd = random(level * 7919 + 41)
  const size = nodes * 2 + 1
  const mid = (nodes - 1) / 2
  const centre = nodes
  const solid = new Uint8Array(size * size).fill(1)
  const at = (x, z) => z * size + x
  const isOpen = (x, z) => x >= 0 && z >= 0 && x < size && z < size && !solid[at(x, z)]
  const outline = trim(nodes, mid, (i, j) => shape((i - mid) / mid, (j - mid) / mid))
  const inside = (i, j) => i >= 0 && j >= 0 && i < nodes && j < nodes && outline.has(j * nodes + i)

  const seen = new Set()
  const stack = [[mid, nodes - 1, 0]]
  seen.add(at(mid, nodes - 1))
  solid[at(mid * 2 + 1, nodes * 2 - 1)] = 0
  while (stack.length) {
    const [i, j, last] = stack[stack.length - 1]
    const ways = [0, 1, 2, 3].filter(d => {
      const a = i + DIRS[d][0], b = j + DIRS[d][1]
      return inside(a, b) && !seen.has(at(a, b))
    })
    if (!ways.length) { stack.pop(); continue }
    const d = ways.includes(last) && rnd() < straight ? last : ways[Math.floor(rnd() * ways.length)]
    const [dx, dz] = DIRS[d]
    solid[at(i * 2 + 1 + dx, j * 2 + 1 + dz)] = 0
    solid[at((i + dx) * 2 + 1, (j + dz) * 2 + 1)] = 0
    seen.add(at(i + dx, j + dz))
    stack.push([i + dx, j + dz, d])
  }

  // Open every dead end so there is always a second way out.
  const exits = (i, j) => DIRS.filter(([dx, dz]) => isOpen(i * 2 + 1 + dx, j * 2 + 1 + dz)).length
  for (let j = 0; j < nodes; j++) for (let i = 0; i < nodes; i++) {
    if (!inside(i, j)) continue
    const need = exits(i, j) < 2 ? 1 : rnd() < loops ? 1 : 0
    if (!need) continue
    const shut = DIRS.filter(([dx, dz]) => inside(i + dx, j + dz) && !isOpen(i * 2 + 1 + dx, j * 2 + 1 + dz))
    shut.sort((a, b) => exits(i + a[0], j + a[1]) - exits(i + b[0], j + b[1]))
    if (shut.length) solid[at(i * 2 + 1 + shut[0][0], j * 2 + 1 + shut[0][1])] = 0
  }

  // The well sits in a small open court.
  for (let z = -1; z <= 1; z++) for (let x = -1; x <= 1; x++) {
    if (x || z) solid[at(centre + x, centre + z)] = 0
  }

  const open = []
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) if (isOpen(x, z)) open.push([x, z])
  const inCourt = (x, z) => Math.abs(x - centre) <= 1 && Math.abs(z - centre) <= 1
  const spawn = [centre, size - 2]

  const hedge = []
  for (let z = 0; z < size; z++) for (let x = 0; x < size; x++) {
    if (isOpen(x, z) || (x === centre && z === centre)) continue
    let near = false
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) near ||= isOpen(x + a, z + b)
    if (near) hedge.push([x, z])
  }

  const flares = []
  const turn = rnd() * 0.5 + 0.5
  for (let k = 0; k < 4; k++) {
    const a = turn + k * Math.PI / 2
    const tx = centre + Math.cos(a) * size * 0.42, tz = centre + Math.sin(a) * size * 0.42
    const best = open
      .filter(([x, z]) => x % 2 && z % 2 && !(x === spawn[0] && z === spawn[1]) && !flares.some(f => f[0] === x && f[1] === z))
      .sort((p, q) => Math.hypot(p[0] - tx, p[1] - tz) - Math.hypot(q[0] - tx, q[1] - tz))[0]
    flares.push(best)
  }
  const taken = new Set(flares.map(([x, z]) => at(x, z)))
  const drops = open.filter(([x, z]) => !taken.has(at(x, z)) && !inCourt(x, z) && !(x === spawn[0] && z === spawn[1]))

  // Lamps lean out of the hedges, spread as far apart as they can be.
  const spots = []
  for (const [x, z] of hedge) for (let d = 0; d < 4; d++) {
    const [dx, dz] = DIRS[d]
    if (isOpen(x + dx, z + dz)) spots.push({ x, z, d, lx: x + dx * 0.62, lz: z + dz * 0.62 })
  }
  const lamps = [spots[Math.floor(rnd() * spots.length)]]
  while (lamps.length < (nodes === 9 ? 9 : 12)) {
    let best, far = -1
    for (const s of spots) {
      const near = Math.min(...lamps.map(l => Math.hypot(l.lx - s.lx, l.lz - s.lz)), Math.hypot(s.lx - centre, s.lz - centre) * 1.2)
      if (near + rnd() * 0.6 > far) { far = near; best = s }
    }
    lamps.push(best)
  }
  return { level, size, centre, solid, open, hedge, drops, flares, lamps, spawn, isOpen, at }
}

// Keeps only the spots of a shape that join up with the gate and have two ways out.
function trim(nodes, mid, shape) {
  const left = new Set()
  for (let j = 0; j < nodes; j++) for (let i = 0; i < nodes; i++) {
    const must = (i === mid && j >= mid) || (Math.abs(i - mid) <= 1 && Math.abs(j - mid) <= 1) || (j === nodes - 1 && Math.abs(i - mid) <= 1) || (j === nodes - 2 && Math.abs(i - mid) <= 1)
    if (!(i === mid && j === mid) && (must || shape(i, j))) left.add(j * nodes + i)
  }
  const beside = k => DIRS.map(([x, z]) => [k % nodes + x, Math.floor(k / nodes) + z]).filter(([i, j]) => i >= 0 && j >= 0 && i < nodes && j < nodes && left.has(j * nodes + i)).map(([i, j]) => j * nodes + i)
  for (let changed = true; changed;) {
    changed = false
    for (const k of left) if (beside(k).length < 2) { left.delete(k); changed = true }
  }
  const joined = new Set([(nodes - 1) * nodes + mid])
  for (const k of joined) for (const n of beside(k)) joined.add(n)
  return joined
}

// Steps from every tile to the target tile.
export function distances(garden, tx, tz) {
  const { size, isOpen, at } = garden
  const dist = new Int16Array(size * size).fill(-1)
  const queue = [[tx, tz]]
  dist[at(tx, tz)] = 0
  for (let q = 0; q < queue.length; q++) {
    const [x, z] = queue[q]
    for (const [dx, dz] of DIRS) {
      if (isOpen(x + dx, z + dz) && dist[at(x + dx, z + dz)] < 0) {
        dist[at(x + dx, z + dz)] = dist[at(x, z)] + 1
        queue.push([x + dx, z + dz])
      }
    }
  }
  return dist
}
