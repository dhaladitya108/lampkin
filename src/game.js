import { DIRS, distances, growGarden, opposite, random } from './garden.js'

export const POINTS = { drop: 5, flare: 25, acorn: 250, catch: 100 }
const FOES = ['bristle', 'duskwing', 'grump', 'morel']
const CALM = 5, HUNT = 17

export class Game {
  constructor(emit = () => {}) {
    this.emit = emit
    this.state = 'title'
    this.autoBend = false
    this.load(1)
  }

  start() {
    this.score = 0
    this.lives = 3
    this.bonusLife = 5000
    this.load(1)
    this.ready()
  }

  load(level) {
    this.level = level
    this.garden = growGarden(level)
    this.rnd = random(level * 31 + 7)
    const { at, drops, flares } = this.garden
    this.items = new Map()
    drops.forEach(([x, z]) => this.items.set(at(x, z), 'drop'))
    flares.forEach(([x, z]) => this.items.set(at(x, z), 'flare'))
    this.total = this.items.size
    this.acorn = null
    this.acornsLeft = 2
    this.place()
    this.emit('garden')
  }

  place() {
    const { spawn, centre } = this.garden
    this.hero = { x: spawn[0], z: spawn[1], dir: 1, want: -1, t: 0, moving: false }
    this.foes = FOES.map((kind, i) => ({
      kind, i, x: centre + DIRS[i][0], z: centre + DIRS[i][1], dir: i, t: 0,
      state: 'well', wait: 0.6 + i * (this.level > 2 ? 2 : 3.2), goal: null
    }))
    this.flare = 0
    this.chain = 0
    this.clock = 0
  }

  ready() { this.state = 'ready'; this.timer = 1.8; this.emit('ready') }

  get hunting() { return this.clock % (CALM + HUNT) > CALM }
  get flareTime() { return Math.max(3, 7.5 - this.level * 0.5) }
  get heroSpeed() { return Math.min(5.2, 4.5 + this.level * 0.08) }
  get foeSpeed() { return Math.min(4.9, 3.55 + this.level * 0.17) }

  steer(dir) { this.hero.want = dir }
  turn(quarter) { this.hero.want = (this.hero.dir + quarter + 4) % 4 }

  can(e, d) { return this.garden.isOpen(e.x + DIRS[d][0], e.z + DIRS[d][1]) }
  where(e) { return [e.x + DIRS[e.dir][0] * e.t, e.z + DIRS[e.dir][1] * e.t] }

  update(dt) {
    if (this.state === 'ready' || this.state === 'lost' || this.state === 'won') {
      this.timer -= dt
      if (this.timer > 0) return
      if (this.state === 'ready') { this.state = 'play'; this.emit('go') }
      else if (this.state === 'won') { this.load(this.level + 1); this.ready() }
      else if (this.lives > 0) { this.place(); this.ready() }
      else { this.state = 'over'; this.emit('over') }
      return
    }
    if (this.state !== 'play') return
    this.clock += dt
    if (this.flare > 0) {
      this.flare -= dt
      if (this.flare <= 0) {
        this.chain = 0
        this.foes.forEach(f => { if (f.state === 'dazed') f.state = 'roam' })
        this.emit('flareEnd')
      }
    }
    this.moveHero(dt)
    if (this.state !== 'play') return
    this.foes.forEach(f => this.moveFoe(f, dt))
    this.touch()
    if (this.acorn && (this.acorn.left -= dt) <= 0) { this.acorn = null; this.emit('acornGone') }
  }

  moveHero(dt) {
    const h = this.hero
    if (h.want >= 0 && h.want !== h.dir) {
      if (h.want === opposite(h.dir) && h.t > 0) {
        h.x += DIRS[h.dir][0]; h.z += DIRS[h.dir][1]
        h.dir = h.want; h.t = 1 - h.t; h.want = -1
      } else if (h.t < 0.3 && this.can(h, h.want)) {
        // Small grace window: a turn pressed just late still counts.
        h.dir = h.want; h.want = -1; h.moving = true
      }
    } else if (h.want === h.dir) {
      h.want = -1
      if (this.can(h, h.dir)) h.moving = true
    }
    if (!h.moving) return
    if (h.t === 0 && !this.can(h, h.dir)) { h.moving = false; return }
    h.t += this.heroSpeed * dt
    if (h.t < 1) return
    h.x += DIRS[h.dir][0]; h.z += DIRS[h.dir][1]; h.t -= 1
    this.collect()
    if (h.want >= 0 && this.can(h, h.want)) { h.dir = h.want; h.want = -1; return }
    if (this.can(h, h.dir)) return
    const bends = [1, 3].map(q => (h.dir + q) % 4).filter(d => this.can(h, d))
    if (this.autoBend && bends.length === 1) h.dir = bends[0]
    else { h.t = 0; h.moving = false }
  }

  add(points) {
    this.score += points
    if (this.score >= this.bonusLife) { this.lives++; this.bonusLife += 10000; this.emit('life') }
  }

  collect() {
    const { at } = this.garden, h = this.hero, key = at(h.x, h.z)
    const item = this.items.get(key)
    if (this.acorn && this.acorn.x === h.x && this.acorn.z === h.z) {
      this.add(POINTS.acorn); this.acorn = null; this.emit('acorn', { x: h.x, z: h.z, points: POINTS.acorn })
    }
    if (!item) return
    this.items.delete(key)
    this.add(POINTS[item])
    this.emit(item, { x: h.x, z: h.z, key })
    if (item === 'flare') {
      this.flare = this.flareTime
      this.chain = 0
      this.foes.forEach(f => { if (f.state === 'roam') { f.state = 'dazed'; f.turnBack = true } })
    }
    const eaten = this.total - this.items.size
    if (this.acornsLeft && eaten >= this.total * (this.acornsLeft === 2 ? 0.35 : 0.7)) {
      this.acornsLeft--
      const spots = this.garden.open.filter(([x, z]) => !this.items.has(at(x, z)) && Math.hypot(x - h.x, z - h.z) > 4)
      if (spots.length) {
        const [x, z] = spots[Math.floor(this.rnd() * spots.length)]
        this.acorn = { x, z, left: 12 }
        this.emit('acornShown')
      }
    }
    if (!this.items.size) { this.state = 'won'; this.timer = 3; this.emit('won') }
  }

  // Each foe has its own idea of where to go.
  aim(f) {
    const { open, isOpen } = this.garden, h = this.hero
    const pick = () => open[Math.floor(this.rnd() * open.length)]
    if (!f.goal || (f.x === f.goal[0] && f.z === f.goal[1])) f.goal = pick()
    if (!this.hunting) return f.goal
    if (f.kind === 'bristle') return [h.x, h.z]
    if (f.kind === 'duskwing') {
      let x = h.x, z = h.z
      for (let k = 0; k < 5 && isOpen(x + DIRS[h.dir][0], z + DIRS[h.dir][1]); k++) { x += DIRS[h.dir][0]; z += DIRS[h.dir][1] }
      return f.x === x && f.z === z ? [h.x, h.z] : [x, z]
    }
    if (f.kind === 'grump') {
      // Guards the flower closest to the hero, and lunges when the hero is near.
      if (Math.hypot(f.x - h.x, f.z - h.z) < 5) return [h.x, h.z]
      const left = this.garden.flares.filter(([x, z]) => this.items.has(this.garden.at(x, z)))
      left.sort((a, b) => Math.hypot(a[0] - h.x, a[1] - h.z) - Math.hypot(b[0] - h.x, b[1] - h.z))
      const g = left[0]
      return g && !(g[0] === f.x && g[1] === f.z) ? g : [h.x, h.z]
    }
    return this.sees(f, h) ? [h.x, h.z] : f.goal
  }

  sees(f, h) {
    if (f.x !== h.x && f.z !== h.z) return false
    const dx = Math.sign(h.x - f.x), dz = Math.sign(h.z - f.z)
    for (let x = f.x, z = f.z; x !== h.x || z !== h.z; x += dx, z += dz) if (!this.garden.isOpen(x, z)) return false
    return true
  }

  choose(f) {
    const back = opposite(f.dir)
    let ways = [0, 1, 2, 3].filter(d => this.can(f, d) && (d !== back || f.state === 'home'))
    if (!ways.length) ways = [back]
    if (ways.length === 1) return ways[0]
    const h = this.hero
    const [tx, tz] = f.state === 'dazed' ? [h.x, h.z] : f.state === 'home' ? f.home : this.aim(f)
    const dist = distances(this.garden, tx, tz)
    const sign = f.state === 'dazed' ? -1 : 1
    const cost = d => sign * dist[this.garden.at(f.x + DIRS[d][0], f.z + DIRS[d][1])]
    return ways.sort((a, b) => cost(a) - cost(b))[0]
  }

  moveFoe(f, dt) {
    if (f.state === 'well') {
      f.wait -= dt
      if (f.wait <= 0) { f.state = 'roam'; f.dir = this.choose(f); this.emit('rise', f) }
      return
    }
    if (f.turnBack) {
      f.turnBack = false
      if (f.t > 0) { f.x += DIRS[f.dir][0]; f.z += DIRS[f.dir][1]; f.dir = opposite(f.dir); f.t = 1 - f.t }
    }
    const speed = f.state === 'home' ? 11 : f.state === 'dazed' ? this.foeSpeed * 0.58 : this.foeSpeed
    f.t += speed * dt
    while (f.t >= 1) {
      f.x += DIRS[f.dir][0]; f.z += DIRS[f.dir][1]; f.t -= 1
      if (f.state === 'home' && f.x === f.home[0] && f.z === f.home[1]) { f.state = 'well'; f.wait = 2; f.t = 0; return }
      f.dir = this.choose(f)
    }
  }

  touch() {
    const [hx, hz] = this.where(this.hero)
    for (const f of this.foes) {
      if (f.state !== 'roam' && f.state !== 'dazed') continue
      const [x, z] = this.where(f)
      if (Math.hypot(x - hx, z - hz) > 0.55) continue
      if (f.state === 'dazed') {
        this.chain++
        const points = POINTS.catch * this.chain
        this.add(points)
        f.state = 'home'
        const { centre } = this.garden
        f.home = [centre + DIRS[f.i][0], centre + DIRS[f.i][1]]
        this.emit('catch', { x, z, points })
      } else {
        this.lives--
        this.state = 'lost'; this.timer = 2.2
        this.emit('lost')
        return
      }
    }
  }
}
