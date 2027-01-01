import test from 'node:test'
import assert from 'node:assert/strict'
import { DIRS, distances } from '../src/garden.js'
import { Game } from '../src/game.js'
import { grow } from '../src/journey.js'
import { pilot } from '../src/pilot.js'

test('all the gardens are joined up, have no dead ends and all differ', () => {
  const seen = new Set()
  for (let level = 1; level <= 130; level++) {
    const g = grow(level), dist = distances(g, ...g.spawn)
    assert.ok(g.isOpen(...g.spawn), `garden ${level} has no gate`)
    for (const [x, z] of g.open) {
      assert.ok(dist[g.at(x, z)] >= 0, `garden ${level} tile ${x},${z} is cut off`)
      assert.ok(DIRS.filter(([a, b]) => g.isOpen(x + a, z + b)).length >= 2, `garden ${level} dead end at ${x},${z}`)
    }
    assert.equal(new Set(g.flares.map(f => f.join())).size, 4)
    assert.ok(g.lamps.length <= 13 && g.lamps.every(Boolean))
    assert.ok(g.drops.length > 60, `garden ${level} has only ${g.drops.length} seeds`)
    seen.add(g.solid.join(''))
  }
  assert.equal(seen.size, 130)
})

test('a careful player can clear gardens', () => {
  const seen = {}
  const game = new Game(e => { seen[e] = (seen[e] || 0) + 1 })
  game.start()
  game.lives = 60
  for (let i = 0; i < 60 * 60 * 25 && game.level < 5 && game.state !== 'over'; i++) {
    if (game.state === 'play') pilot(game)
    game.update(1 / 60)
  }
  console.log('level', game.level, 'lives left', game.lives, 'score', game.score, JSON.stringify(seen))
  assert.ok(game.level >= 5)
  assert.ok(seen.catch > 0 && seen.flare > 0 && seen.acorn > 0)
})

test('losing every life ends the game', () => {
  const game = new Game()
  game.start()
  for (let i = 0; i < 60 * 300 && game.state !== 'over'; i++) game.update(1 / 60)
  assert.equal(game.state, 'over')
})

test('every garden can be cleared', () => {
  const lost = []
  for (let level = 1; level <= 100; level++) {
    const game = new Game(() => {})
    game.start(level); game.lives = 500
    for (let i = 0; i < 60 * 60 * 15 && game.level === level; i++) { if (game.state === 'play') pilot(game); game.update(1 / 40); if (game.state === 'won') { lost.push(game.lost); break } }
    assert.equal(game.state, 'won', `garden ${level} was not cleared`)
  }
  const part = (a, b) => (lost.slice(a, b).reduce((x, y) => x + y) / (b - a)).toFixed(1)
  console.log('lives the computer lost per garden, by walk:', Array.from({ length: 10 }, (_, k) => part(k * 10, k * 10 + 10)).join(' '))
})
