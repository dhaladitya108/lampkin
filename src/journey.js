// The 100 gardens: ten walks of ten, each walk with its own set of shapes.
import { growGarden } from './garden.js'

// Each shape says if spot (x, z) is part of the garden. Both run from -1 to 1, and z = 1 is the gate.
const SHAPES = {
  diamond: (x, z) => Math.abs(x) + Math.abs(z) <= 1.25,
  square: () => true,
  round: (x, z) => Math.hypot(x, z) <= 1.08,
  plus: (x, z) => Math.abs(x) <= 0.5 || Math.abs(z) <= 0.5,
  bell: (x, z) => Math.abs(x) <= 0.55 + 0.5 * z || Math.hypot(x, z + 0.2) <= 0.72,
  hourglass: (x, z) => Math.abs(x) <= 0.4 + 0.7 * Math.abs(z),
  ring: (x, z) => Math.hypot(x, z) <= 1.1 && (Math.hypot(x, z) >= 0.62 || Math.abs(x) <= 0.2 || Math.abs(z) <= 0.2),
  clover: (x, z) => Math.hypot(Math.abs(x) - 0.55, Math.abs(z) - 0.55) <= 0.6 || Math.abs(x) <= 0.2 || Math.abs(z) <= 0.2,
  steps: (x, z) => Math.abs(x) <= 0.45 + 0.3 * Math.round((z + 1) * 1.5),
  butterfly: (x, z) => Math.abs(z) <= 0.4 + 0.65 * Math.abs(x) || Math.abs(x) <= 0.2
}
const ORDER = [
  ['diamond', 'square', 'round'], ['clover', 'round', 'diamond'], ['round', 'ring', 'bell'], ['plus', 'square', 'hourglass'], ['bell', 'steps', 'clover'],
  ['ring', 'butterfly', 'round'], ['plus', 'hourglass', 'square'], ['butterfly', 'clover', 'steps'], ['square', 'ring', 'plus'], ['steps', 'butterfly', 'hourglass', 'ring', 'clover']
]

// Every fifth garden is a small breather. The rest grow slowly.
const breather = level => level % 5 === 0 && level % 10 !== 0
function layout(level) {
  const walk = Math.min(9, Math.floor((level - 1) / 10)), shapes = ORDER[walk]
  const nodes = level < 3 || breather(level) ? 9 : level < 25 || level % 3 ? 11 : 13
  return { nodes, shape: SHAPES[shapes[(level - 1) % shapes.length]],
    // Garden 85 came out as one long winding path, so it gets a few more shortcuts.
    loops: level === 85 ? 0.34 : 0.1 + (level * 7 % 5) * 0.06, straight: 0.3 + (level * 3 % 4) * 0.13 }
}

export const grow = level => growGarden(level, layout(level))

// How far along the climb a garden is, from 0 to nearly 1.
const climb = level => (1 - Math.exp(-(level - 1) / 28)) * (breather(level) ? 0.7 : 1)
export const rules = {
  flareTime: level => 7.5 - 4 * climb(level),
  heroSpeed: level => 4.6 + 0.6 * climb(level),
  foeSpeed: level => 3.6 + 1.3 * climb(level)
}
