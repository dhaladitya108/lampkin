import test from 'node:test'
import assert from 'node:assert/strict'
import { DIRS, distances, growGarden } from '../src/garden.js'
import { Game } from '../src/game.js'
import { pilot } from '../src/pilot.js'

test('gardens are connected and have no dead ends', () => {
  for (let level = 1; level <= 40; level++) {
    const g = growGarden(level)
    const dist = distances(g, ...g.spawn)
    for (const [x, z] of g.open) {
      assert.ok(dist[g.at(x, z)] >= 0, `level ${level} tile ${x},${z} is cut off`)
      assert.ok(DIRS.filter(([a, b]) => g.isOpen(x + a, z + b)).length >= 2, `level ${level} dead end at ${x},${z}`)
    }
    assert.equal(new Set(g.flares.map(f => f.join())).size, 4)
  }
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
