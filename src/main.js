import '@fontsource/young-serif'
import './style.css'
import * as T from 'three'
import { DIRS } from './garden.js'
import { Game } from './game.js'
import { LAMP_COLORS, LAMP_Y, shared } from './light.js'
import { buildWorld } from './world.js'
import { chunk } from './chunks.js'
import { acorn, foe, halo, lampkin, sunflower } from './cast.js'
import { Lens } from './post.js'
import { Sound } from './sound.js'
import { clearGarden, closePicker, journey, loadJourney, openPicker, picking, starText } from './picker.js'
import { pilot } from './pilot.js'

const $ = id => document.getElementById(id)
const demo = new URLSearchParams(location.search).has('demo')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
const phone = matchMedia('(pointer: coarse)').matches
const ease = (rate, dt) => 1 - Math.exp(-rate * dt)
const YAW = [Math.PI, Math.PI / 2, 0, -Math.PI / 2]

const renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance' })
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFShadowMap
renderer.toneMapping = T.NoToneMapping
renderer.outputColorSpace = T.LinearSRGBColorSpace
const lens = new Lens(renderer, phone)
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(42, 1, 0.05, 160)
const sound = new Sound()

// ---- sky and lights

const sky = new T.Mesh(new T.SphereGeometry(110, 32, 20), new T.ShaderMaterial({
  side: T.BackSide, depthWrite: false,
  uniforms: { evening: { value: 0 }, moon: { value: new T.Vector3() }, time: shared.time },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform float evening,time;uniform vec3 moon;
    float h(vec3 p){return fract(sin(dot(p,vec3(17.1,113.5,71.7)))*43758.5);}
    void main(){vec3 n=normalize(d);float y=max(n.y,0.);
      vec3 night=mix(vec3(.035,.065,.12),vec3(.006,.012,.035),smoothstep(0.,.6,y));
      vec3 cell=floor(n*95.);vec3 f=fract(n*95.)-.5;float s=h(cell);
      night+=step(.988,s)*smoothstep(.32,.0,length(f))*(.6+.4*sin(time*2.+s*900.))*smoothstep(.02,.25,y);
      float m=dot(n,moon);night+=vec3(.95,1.,1.1)*(smoothstep(.9990,.9993,m)*2.4+.10*pow(max(m,0.),90.));
      vec3 dusk=mix(vec3(1.5,.72,.36),vec3(.24,.32,.62),smoothstep(-.05,.5,y));
      dusk+=vec3(2.4,1.1,.4)*(pow(max(m,0.),40.)*.5+smoothstep(.9985,.9992,m)*4.);
      gl_FragColor=vec4(mix(night,dusk,evening),1.);}`
}))
sky.frustumCulled = false
// Drawn last, so only the bits not hidden by the garden cost anything.
sky.renderOrder = 1
scene.add(sky)

const ambient = new T.HemisphereLight(0x6f8fd0, 0x1a2414, 0.5)
const moon = new T.DirectionalLight(0x9dbcff, 1.5)
moon.castShadow = true
moon.shadow.mapSize.set(2048, 2048)
moon.shadow.bias = -0.0006
moon.shadow.normalBias = 0.02
moon.shadow.radius = 2.5
moon.shadow.autoUpdate = false
const heroLight = new T.PointLight(0xff9a4a, 4, 7.5, 1.7)
heroLight.castShadow = true
heroLight.shadow.mapSize.set(512, 512)
heroLight.shadow.bias = -0.006
heroLight.shadow.radius = 3
heroLight.shadow.camera.near = 0.06
scene.add(ambient, moon, moon.target, heroLight)

const MOODS = {
  night: { evening: 0, moon: [-7, 11, -6], light: [0.56, 0.72, 1], power: 1.35, sky: [0.32, 0.45, 0.85], ground: [0.06, 0.1, 0.07], ambient: 0.62, env: 0.55, bake: 1.35, bulbs: 9, haze: [0.022, 0.042, 0.07], mist: 0.24, exposure: 1.3, tint: [0.02, 0.1, 0.3], hero: 3.6, air: 1 },
  evening: { evening: 1, moon: [-10, 6.5, -5], light: [1, 0.62, 0.32], power: 4.6, sky: [0.5, 0.56, 0.85], ground: [0.28, 0.2, 0.12], ambient: 1.9, env: 0.6, bake: 0.4, bulbs: 4, haze: [0.42, 0.25, 0.17], mist: 0.13, exposure: 1, tint: [0.35, 0.1, 0.05], hero: 1.4, air: 0.35 }
}
let mood = localStorage.getItem('lampkin-mood') === 'evening' ? 'evening' : 'night'
const pmrem = new T.PMREMGenerator(renderer), envs = {}
function setMood(name) {
  mood = name
  const m = MOODS[name]
  sky.material.uniforms.evening.value = m.evening
  sky.material.uniforms.moon.value.set(...m.moon).normalize()
  if (!envs[name]) {
    const only = new T.Scene()
    only.add(sky)
    envs[name] = pmrem.fromScene(only, 0.03).texture
    scene.add(sky)
  }
  scene.environment = envs[name]
  scene.environmentIntensity = m.env
  moon.color.setRGB(...m.light); moon.intensity = m.power
  moon.position.set(...m.moon).multiplyScalar(1.6)
  ambient.color.setRGB(...m.sky); ambient.groundColor.setRGB(...m.ground); ambient.intensity = m.ambient
  shared.bakeGain.value = m.bake
  world?.lamps.bulbs.material.color.setScalar(m.bulbs)
  const a = lens.airMat.uniforms, g = lens.gradeMat.uniforms
  a.haze.value.setRGB(...m.haze); a.mist.value = m.mist
  g.exposure.value = m.exposure; g.tint.value.setRGB(...m.tint)
  $('light').textContent = name === 'night' ? 'Night' : 'Evening'
  localStorage.setItem('lampkin-mood', name)
  aimLamps()
}
function aimLamps() {
  if (!world) return
  const a = lens.airMat.uniforms
  a.lamps.value.forEach((v, i) => {
    const l = game.garden.lamps[i - 1]
    if (!i) return
    if (!l) { v.set(0, -99, 0); a.glow.value[i].set(0, 0, 0); return }
    v.set(l.lx - world.half, LAMP_Y, l.lz - world.half)
    a.glow.value[i].set(...LAMP_COLORS[(i - 1) % LAMP_COLORS.length]).multiplyScalar(MOODS[mood].air * 1.5)
  })
}

// ---- things that move

let world, parts, planted = 0, seeds, seedSlots, flowers = []
const hero = lampkin(), nut = acorn()
nut.visible = false
const foes = ['bristle', 'duskwing', 'grump', 'morel'].map(foe)
hero.root.scale.setScalar(1.22)
scene.add(hero.root, nut, ...foes.map(f => f.root))

const SPARKS = 260
const sparks = { life: new Float32Array(SPARKS), v: new Float32Array(SPARKS * 3), next: 0 }
const sparkGeo = new T.BufferGeometry()
sparkGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(SPARKS * 3).fill(-99), 3))
sparkGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(SPARKS * 3), 3))
const dotted = size => new T.PointsMaterial({ size, map: halo(), vertexColors: true, blending: T.AdditiveBlending, depthWrite: false, transparent: true })
const sparkCloud = new T.Points(sparkGeo, dotted(0.17))
sparkCloud.frustumCulled = false
const FLIES = 90
const flyGeo = new T.BufferGeometry()
flyGeo.setAttribute('position', new T.BufferAttribute(new Float32Array(FLIES * 3), 3))
flyGeo.setAttribute('color', new T.BufferAttribute(new Float32Array(FLIES * 3), 3))
const flies = new T.Points(flyGeo, dotted(0.13))
flies.frustumCulled = false
scene.add(sparkCloud, flies)

function burst(x, y, z, count, [r, g, b], force) {
  const p = sparkGeo.attributes.position.array, c = sparkGeo.attributes.color.array
  for (let k = 0; k < count; k++) {
    const i = sparks.next = (sparks.next + 1) % SPARKS, a = Math.random() * 6.3, s = force * (0.3 + Math.random())
    p.set([x, y, z], i * 3)
    c.set([r, g, b], i * 3)
    sparks.v.set([Math.cos(a) * s, (0.4 + Math.random()) * force, Math.sin(a) * s], i * 3)
    sparks.life[i] = 0.5 + Math.random() * 0.5
  }
}

const seedMat = new T.MeshBasicMaterial({ color: new T.Color(0.75, 1.15, 1.35) })
const seedGeo = new T.SphereGeometry(0.052, 10, 8).scale(1, 1.3, 1)
const M = new T.Matrix4()

function plant() {
  // The same level always grows the same garden, so keep the one we have.
  if (planted === game.level) return
  planted = game.level
  if (world) { scene.remove(world.group); world.dispose(); scene.remove(seeds); seeds.dispose() }
  flowers.forEach(f => scene.remove(f.mesh))
  const g = game.garden
  world = buildWorld(g)
  parts = chunk(world.group)
  thinLeaves()
  scene.add(world.group)
  seeds = new T.InstancedMesh(seedGeo, seedMat, g.drops.length)
  seeds.frustumCulled = false
  seedSlots = new Map(g.drops.map(([x, z], i) => [g.at(x, z), { i, x: x - world.half, z: z - world.half }]))
  scene.add(seeds)
  flowers = g.flares.map(([x, z]) => {
    const mesh = sunflower()
    mesh.position.set(x - world.half, 0, z - world.half)
    scene.add(mesh)
    return { mesh, key: g.at(x, z) }
  })
  const r = g.size * 0.75, s = moon.shadow.camera
  s.left = s.bottom = -r; s.right = s.top = r; s.near = 1; s.far = 50
  s.updateProjectionMatrix()
  lens.airMat.uniforms.extent.value = g.size / 2
  setMood(mood)
  drawMap(true)
}

// ---- screen text

let best = Number(localStorage.getItem('lampkin-best')) || 0
const lampIcon = '<svg viewBox="0 0 19 26"><path d="M9.5 1 17 8H2z" fill="#e08a4f"/><path d="M4 9h11l-1 11H5z" fill="#ffc46b"/><path d="M3 21h13v3H3z" fill="#e08a4f"/></svg>'
let shownLives = -1
const write = (id, text) => { if ($(id).textContent !== String(text)) $(id).textContent = text }
function hud() {
  write('score', game.score)
  if (game.score > best) { best = game.score; localStorage.setItem('lampkin-best', best) }
  write('best', best)
  write('level', game.level)
  if (shownLives !== game.lives) {
    shownLives = game.lives
    $('lives').innerHTML = lampIcon.repeat(Math.max(0, Math.min(6, game.lives)))
    $('lives').setAttribute('aria-label', `${game.lives} ${game.lives === 1 ? "life" : "lives"} left`)
  }
}
function call(text) { if (text) $('call').textContent = text; $('call').classList.toggle('on', !!text) }
function panel(title, text, button) {
  $('panel').hidden = !title
  if (!title) return
  $('title').textContent = title; $('text').textContent = text; $('go').textContent = button
  if (!demo) $('go').focus({ preventScroll: true })
}
function pop(x, z, points) {
  const p = new T.Vector3(x - world.half, 0.8, z - world.half).project(camera)
  if (p.z > 1) return
  const b = document.createElement('b')
  b.textContent = points
  b.style.left = `${(p.x * 0.5 + 0.5) * innerWidth}px`
  b.style.top = `${(0.5 - p.y * 0.5) * innerHeight}px`
  $('pops').append(b)
  setTimeout(() => b.remove(), 1100)
}

const map = $('map').getContext('2d')
let mapBase
function drawMap(fresh) {
  const g = game.garden, px = 230 / g.size
  if (fresh) {
    mapBase = document.createElement('canvas')
    mapBase.width = mapBase.height = 230
    const c = mapBase.getContext('2d')
    c.fillStyle = '#060a0ee6'
    c.beginPath(); c.roundRect(0, 0, 230, 230, 22); c.fill()
    c.fillStyle = '#2b3b45'
    g.open.forEach(([x, z]) => c.fillRect(x * px - 1, z * px - 1, px + 2, px + 2))
  }
  map.clearRect(0, 0, 230, 230)
  map.drawImage(mapBase, 0, 0)
  const dot = (x, z, r, color) => { map.fillStyle = color; map.beginPath(); map.arc((x + 0.5) * px, (z + 0.5) * px, r, 0, 7); map.fill() }
  g.drops.forEach(([x, z]) => game.items.has(g.at(x, z)) && dot(x, z, 1.3, '#9fd8e8'))
  g.flares.forEach(([x, z]) => game.items.has(g.at(x, z)) && dot(x, z, 4, '#ff7fa8'))
  if (game.acorn) dot(game.acorn.x, game.acorn.z, 5, '#ffc53d')
  const colors = { bristle: '#f0503c', duskwing: '#b48cff', grump: '#7fdca4', morel: '#58a6f0' }
  game.foes.forEach(f => { const [x, z] = game.where(f); dot(x, z, 5, f.state === 'dazed' ? '#e8f6ff' : f.state === 'home' ? '#8ab4ff66' : colors[f.kind]) })
  const [x, z] = game.where(game.hero)
  dot(x, z, 6.5, '#ffb04a')
}

// ---- game events

let flash = 0, ended = 0
const game = new Game((name, data) => {
  if (name === 'garden') { if (world) plant(); return }
  sound.play(name, data)
  const at = data && world && [data.x - world.half, data.z - world.half]
  if (name === 'drop') burst(at[0], 0.3, at[1], 3, [0.5, 1, 1.3], 0.7)
  if (name === 'flare') { burst(at[0], 0.4, at[1], 46, [2, 0.7, 1], 2.4); flash = calm ? 0.2 : 1 }
  if (name === 'catch') { burst(at[0], 0.4, at[1], 40, [0.8, 1.4, 2], 1.9); pop(data.x, data.z, data.points) }
  if (name === 'acorn') { burst(at[0], 0.4, at[1], 30, [2, 1.3, 0.4], 1.7); pop(data.x, data.z, data.points) }
  if (name === 'rise') burst(at[0], 0.3, at[1], 16, [0.7, 0.35, 1.7], 1.1)
  if (name === 'ready') { snap = true; call(`Garden ${game.level}`) }
  if (name === 'go') call('')
  if (name === 'won') { call(`Garden cleared\n${starText(clearGarden(game.level, game.lost))}`); flash = calm ? 0.2 : 0.7 }
  if (name === 'lost') { const h = hero.root.position; burst(h.x, 0.4, h.z, 34, [1.6, 0.7, 0.25], 1.5) }
  if (name === 'over') { ended = performance.now(); panel('Lights out', `You scored ${game.score} and reached garden ${game.level}.`, 'Light it again'); $('pause').hidden = true }
})

// ---- cameras

const VIEW_NAMES = { follow: 'Follow view', above: 'Top view' }
let view = localStorage.getItem('lampkin-view') === 'above' ? 'above' : 'follow'
let snap = true, shake = 0
const look = new T.Vector3(), eye = new T.Vector3(), wantEye = new T.Vector3(), wantLook = new T.Vector3()
function setView(v) {
  view = v
  $('camera').textContent = VIEW_NAMES[v]
  localStorage.setItem('lampkin-view', v)
  snap = true
  thinLeaves()
}
const nextView = () => setView(view === 'follow' ? 'above' : 'follow')
// From the top view on a phone each leaf is smaller than a dot, so draw fewer, bigger ones.
function thinLeaves() {
  const far = phone && view === 'above'
  parts.thin(far ? 0.35 : 1)
  shared.leafSize.value = far ? 1.6 : 1
}
const near = (from, to) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from))

function moveCamera(dt, time) {
  const h = hero.root.position
  const tall = innerHeight > innerWidth
  let fov = 42
  if (game.state === 'title') {
    const a = calm ? 0.7 : 0.7 + Math.sin(time * 0.07) * 0.5
    wantLook.set(h.x + (tall ? 0 : -0.75), tall ? 0 : 0.4, h.z)
    wantEye.set(h.x + Math.sin(a) * 2.9, 1.75, h.z + Math.cos(a) * 2.9)
    fov = tall ? 58 : 46
  } else if (view === 'above') {
    const room = Math.tan(21 * Math.PI / 180)
    const up = Math.max(game.garden.size * 0.53 / room, game.garden.size * 0.53 / room / camera.aspect)
    wantLook.set(0, 0, 0.3)
    wantEye.set(0, up, up * 0.16)
  } else {
    const back = tall ? 1.5 : 1.06, [dx, dz] = DIRS[game.hero.dir]
    // Stop at the garden's edge, but a narrow screen sees less, so it must go further to keep the hero in view.
    const wide = Math.tan(21 * Math.PI / 180) * Math.hypot(7, 4) * back * innerWidth / innerHeight
    const keep = (v, room) => { const limit = Math.max(0, game.garden.size / 2 - room); return Math.max(-limit, Math.min(limit, v)) }
    wantLook.set(keep(h.x + dx * 0.55, Math.min(3.6, wide)), 0.1, keep(h.z + dz * 0.55, 3.6))
    wantEye.set(wantLook.x, 7.1 * back, wantLook.z + 4 * back)
  }
  const rate = snap ? 1 : ease(5.5, dt)
  eye.lerp(wantEye, rate); look.lerp(wantLook, rate)
  camera.position.copy(eye)
  if (shake > 0 && !calm) { shake -= dt; camera.position.x += Math.sin(time * 71) * shake * 0.12; camera.position.y += Math.sin(time * 83) * shake * 0.12 }
  camera.lookAt(look)
  if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix() }
  $('map').hidden = game.state === 'title' || view === 'above'
  snap = false
}

// ---- controls

let paused = false
function pause(on) {
  if (on && !['play', 'ready'].includes(game.state)) return
  paused = on
  $('pause').textContent = on ? 'Resume' : 'Pause'
  if (on) panel('Paused', 'The garden is holding its breath.', 'Keep going'); else panel()
}
function go() {
  sound.wake()
  if (paused) { pause(false); return }
  if (game.state !== 'title' && game.state !== 'over') return
  if (performance.now() - ended < 500) return
  begin(game.level)
}
function begin(level) {
  sound.wake()
  ended = 0; paused = false
  $('pause').textContent = 'Pause'
  panel()
  $('hud').hidden = $('pause').hidden = false
  game.start(level)
}
const KEYS = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 }
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  if (picking()) { if (e.code === 'Escape') closePicker(); return }
  if (e.code in KEYS) { e.preventDefault(); if (!e.repeat && !paused) game.steer(KEYS[e.code]) }
  if (e.repeat) return
  if (e.code === 'KeyC') nextView()
  if (e.code === 'KeyT') setMood(mood === 'night' ? 'evening' : 'night')
  if (e.code === 'KeyM') mute()
  if (e.code === 'KeyP' || e.code === 'Escape') { if (paused) go(); else pause(true) }
  if ((e.code === 'Enter' || e.code === 'Space') && e.target.tagName !== 'BUTTON') { e.preventDefault(); go() }
})
const mute = () => { $('sound').textContent = sound.toggle() ? 'Sound off' : 'Sound on' }
const tool = (id, f) => { $(id).onclick = () => { f(); $(id).blur() } }
$('go').onclick = go
$('pick').onclick = () => openPicker(begin)
$('shut').onclick = closePicker
tool('camera', nextView)
tool('light', () => setMood(mood === 'night' ? 'evening' : 'night'))
tool('sound', mute)
tool('pause', () => (paused ? go() : pause(true)))
let touch = null
$('view').addEventListener('pointerdown', e => { touch = [e.clientX, e.clientY] })
addEventListener('pointermove', e => {
  if (!touch) return
  const dx = e.clientX - touch[0], dy = e.clientY - touch[1]
  if (Math.hypot(dx, dy) < 26) return
  touch = [e.clientX, e.clientY]
  game.steer(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0)
})
for (const end of ['pointerup', 'pointercancel']) addEventListener(end, () => { touch = null })
addEventListener('blur', () => { if (!demo) pause(true) })
document.addEventListener('visibilitychange', () => { if (document.hidden && !demo) pause(true) })

// ---- frame

let quality = Math.min(devicePixelRatio, phone ? 1.5 : 2)
function resize() {
  renderer.setPixelRatio(quality)
  renderer.setSize(innerWidth, innerHeight, false)
  lens.resize(Math.round(innerWidth * quality), Math.round(innerHeight * quality))
  camera.aspect = innerWidth / innerHeight
  camera.updateProjectionMatrix()
}
addEventListener('resize', () => { resize(); snap = true })

const flyColor = new T.Color()
function animate(dt, time) {
  const h = world.half
  shared.time.value = time
  const [hx, hz] = game.where(game.hero), p = hero.root.position
  const follow = snap ? 1 : ease(26, dt)
  p.x += (hx - h - p.x) * follow; p.z += (hz - h - p.z) * follow
  hero.root.rotation.y = near(hero.root.rotation.y, hero.root.rotation.y + (near(hero.root.rotation.y, game.state === 'title' ? 0.6 : YAW[game.hero.dir]) - hero.root.rotation.y) * ease(16, dt))
  const dying = game.state === 'lost' ? Math.min(1, (2.2 - game.timer) / 0.8) : game.state === 'over' ? 1 : 0
  const flare = Math.min(1, Math.max(0, game.flare) / 0.6)
  const flame = hero.pose(dt, time, { moving: game.hero.moving && game.state === 'play', speed: game.heroSpeed, flare, dying })
  const m = MOODS[mood]
  heroLight.position.set(p.x, 0.62, p.z)
  heroLight.intensity = m.hero * flame * (1 + flare * 1.7)
  heroLight.distance = 7.5 + flare * 3
  heroLight.color.setRGB(1, 0.52 + flare * 0.02, 0.2 + flare * 0.14)
  const a = lens.airMat.uniforms
  a.lamps.value[0].set(p.x, 0.38, p.z)
  a.glow.value[0].set(1, 0.42, 0.13).multiplyScalar(flame * m.air * (0.22 + flare * 1.6))
  a.time.value = time

  game.foes.forEach((f, i) => {
    const o = foes[i], [x, z] = game.where(f), r = o.root
    const jump = Math.hypot(x - h - r.position.x, z - h - r.position.z) > 2
    const k = jump || snap ? 1 : ease(24, dt)
    r.position.x += (x - h - r.position.x) * k; r.position.z += (z - h - r.position.z) * k
    const out = f.state === 'well' ? 1 - Math.min(1, Math.max(0, f.wait) / 0.6) : 1
    r.scale.setScalar(Math.max(0.001, out * 1.3))
    r.visible = out > 0.01 && game.state !== 'title'
    r.rotation.y = near(r.rotation.y, r.rotation.y + (near(r.rotation.y, YAW[f.dir]) - r.rotation.y) * ease(12, dt))
    o.pose(game.state === 'lost' ? 0 : dt, time + i * 0.7, f.state, game.flare < 2, game.foeSpeed)
  })

  for (const [key, s] of seedSlots) {
    const on = game.items.has(key)
    const bob = Math.sin(time * 2.2 + s.x * 1.7 + s.z * 1.3)
    M.makeScale(on ? 1 : 0, on ? 1 : 0, on ? 1 : 0).setPosition(s.x, 0.24 + bob * 0.025, s.z)
    seeds.setMatrixAt(s.i, M)
  }
  seeds.instanceMatrix.needsUpdate = true
  flowers.forEach((f, i) => {
    f.mesh.visible = game.items.has(f.key)
    f.mesh.spin.rotation.z = time * 0.5
    f.mesh.scale.setScalar(1.1 + Math.sin(time * 3.4 + i) * 0.08)
  })
  nut.visible = !!game.acorn && (game.acorn.left > 3 || Math.sin(time * 14) > -0.2)
  if (game.acorn) { nut.position.set(game.acorn.x - h, 0.12 + Math.sin(time * 2.5) * 0.04, game.acorn.z - h); nut.rotation.y = time * 1.6 }
  world.court.water.material.uniforms.time.value = time

  const sp = sparkGeo.attributes.position.array, sc = sparkGeo.attributes.color.array
  for (let i = 0; i < SPARKS; i++) {
    if (sparks.life[i] <= 0) { sp[i * 3 + 1] = -99; continue }
    sparks.life[i] -= dt
    sparks.v[i * 3 + 1] -= dt * 3.2
    for (let k = 0; k < 3; k++) { sp[i * 3 + k] += sparks.v[i * 3 + k] * dt; sc[i * 3 + k] *= 1 - dt * 2 }
    if (sp[i * 3 + 1] < 0.03) { sp[i * 3 + 1] = 0.03; sparks.v[i * 3 + 1] *= -0.35 }
  }
  sparkGeo.attributes.position.needsUpdate = sparkGeo.attributes.color.needsUpdate = true

  const fp = flyGeo.attributes.position.array, fc = flyGeo.attributes.color.array, R = game.garden.size * 0.52
  for (let i = 0; i < FLIES; i++) {
    const s = i * 12.9898, t = time * 0.16
    fp[i * 3] = Math.sin(s * 3.1 + t * (1 + (i % 5) * 0.2)) * R
    fp[i * 3 + 1] = 0.75 + Math.sin(s + time * 0.7) * 0.3 + (i % 7) * 0.09
    fp[i * 3 + 2] = Math.cos(s * 1.7 + t * (1 + (i % 4) * 0.23)) * R
    flyColor.setRGB(0.9, 1.1, 0.3).multiplyScalar(Math.max(0, Math.sin(time * 1.3 + s)) ** 3 * (mood === 'night' ? 1.6 : 0.5))
    flyColor.toArray(fc, i * 3)
  }
  flyGeo.attributes.position.needsUpdate = flyGeo.attributes.color.needsUpdate = true
}

let last = 0, slow = 0, frames = 0
function frame(now) {
  requestAnimationFrame(frame)
  const real = (now - last) / 1000, dt = Math.min(0.05, real)
  last = now
  if (!paused) {
    if (demo && game.state === 'play') pilot(game)
    for (let left = dt; left > 0; left -= 1 / 120) game.update(Math.min(left, 1 / 120))
  }
  const time = now / 1000
  animate(paused ? 0 : dt, time)
  moveCamera(dt, time)
  flash = Math.max(0, flash - dt * 1.8)
  lens.gradeMat.uniforms.flash.value = flash
  lens.gradeMat.uniforms.time.value = calm ? 0 : time
  // Phones redraw the moon's shadows every second frame.
  moon.shadow.needsUpdate = !phone || frames % 2 === 0
  lens.draw(scene, camera, dt)
  if (game.state !== 'title') { hud(); if (frames % 3 === 0) drawMap() }
  // Drop the resolution a little if this device cannot keep up.
  frames++
  if (frames > 60 && real < 0.2) {
    slow = slow * 0.97 + real * 0.03
    if (slow > 1 / (phone ? 50 : 42) && quality > 0.8) { quality = Math.max(0.8, quality * 0.82); slow = 1 / 60; frames = 0; resize() }
  }
}

$('sound').textContent = sound.muted ? 'Sound off' : 'Sound on'
if (!demo) $('go').focus({ preventScroll: true })
loadJourney()
game.load(journey.open)
if (journey.open > 1) $('go').textContent = `Play garden ${journey.open}`
plant()
setView(view)
resize()
if (demo) window.lampkin = { game, setView, setMood }
requestAnimationFrame(frame)
