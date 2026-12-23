import { DIRS, distances, opposite } from './garden.js'

// Simple computer player, used by the tests and by ?demo in the address bar.
export function pilot(game) {
  const h = game.hero, g = game.garden
  if (h.moving && h.t >= 0.25) return
  const fields = game.foes
    .filter(f => f.state === 'roam')
    .map(f => distances(g, f.x, f.z))
  const prey = game.foes.filter(f => f.state === 'dazed' && game.flare > 1.5)
  let best = -1, top = -Infinity
  for (let d = 0; d < 4; d++) {
    if (!game.can(h, d)) continue
    const x = h.x + DIRS[d][0], z = h.z + DIRS[d][1]
    const dist = distances(g, x, z)
    let near = 99
    for (const key of game.items.keys()) near = Math.min(near, dist[key])
    let value = -near + (d === opposite(h.dir) ? -0.6 : 0)
    if (game.acorn) value += Math.max(0, 24 - dist[g.at(game.acorn.x, game.acorn.z)]) * 1.6
    for (const f of prey) value += Math.max(0, 9 - dist[g.at(f.x, f.z)])
    for (const f of fields) {
      const gap = f[g.at(x, z)]
      if (gap < 6) value -= (6 - gap) ** 2 * 3
    }
    if (value > top) { top = value; best = d }
  }
  if (best >= 0) game.steer(best)
}
