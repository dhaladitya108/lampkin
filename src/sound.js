// Every sound is made on the fly; there are no audio files.
const SCALE = [0, 2, 5, 7, 9]
const pitch = n => 293.66 * 2 ** ((SCALE[((n % 5) + 5) % 5] + 12 * Math.floor(n / 5)) / 12)

export class Sound {
  constructor() { this.muted = localStorage.getItem('lampkin-muted') === '1'; this.step = 0 }

  wake() {
    if (this.ctx) { this.ctx.resume(); return }
    const c = (this.ctx = new AudioContext())
    this.out = c.createGain()
    this.out.gain.value = this.muted ? 0 : 0.55
    const squeeze = c.createDynamicsCompressor()
    this.out.connect(squeeze).connect(c.destination)
    const len = c.sampleRate * 1.8, echo = c.createBuffer(2, len, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) { const d = echo.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3 }
    this.room = c.createConvolver()
    this.room.buffer = echo
    const wet = c.createGain()
    wet.gain.value = 0.28
    this.room.connect(wet).connect(this.out)
    this.hiss = echo
    this.night()
  }

  toggle() {
    this.muted = !this.muted
    localStorage.setItem('lampkin-muted', this.muted ? '1' : '0')
    if (this.ctx) this.out.gain.setTargetAtTime(this.muted ? 0 : 0.55, this.ctx.currentTime, 0.05)
    return this.muted
  }

  tone(freq, { at = 0, long = 0.2, loud = 0.1, type = 'sine', to = freq, attack = 0.006 } = {}) {
    if (!this.ctx) return
    const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain()
    o.type = type
    o.frequency.setValueAtTime(freq, t)
    o.frequency.exponentialRampToValueAtTime(to, t + long)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(loud, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    o.connect(g)
    g.connect(this.out)
    g.connect(this.room)
    o.start(t)
    o.stop(t + long + 0.05)
  }

  puff(from, to, long, loud) {
    if (!this.ctx) return
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
    s.buffer = this.hiss
    f.type = 'bandpass'
    f.Q.value = 1.2
    f.frequency.setValueAtTime(from, t)
    f.frequency.exponentialRampToValueAtTime(to, t + long)
    g.gain.setValueAtTime(loud, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + long)
    s.connect(f).connect(g).connect(this.out)
    s.start(t)
    s.stop(t + long)
  }

  // Crickets, and now and then a slow soft chord.
  night() {
    const chirp = () => {
      if (!document.hidden && this.ctx.state === 'running') {
        const f = 4100 + Math.random() * 500
        for (let k = 0; k < 4; k++) this.tone(f, { at: k * 0.055, long: 0.04, loud: 0.006 })
      }
      setTimeout(chirp, 700 + Math.random() * 2200)
    }
    const chord = () => {
      if (!document.hidden && this.ctx.state === 'running') {
        const root = -5 + Math.floor(Math.random() * 4)
        for (const k of [0, 2, 4]) this.tone(pitch(root + k) / 2, { at: k * 0.35, long: 6, loud: 0.022, type: 'triangle', attack: 1.8 })
      }
      setTimeout(chord, 5500 + Math.random() * 2500)
    }
    chirp(); chord()
  }

  play(name, data) {
    if (name === 'drop') {
      this.step += [1, 1, -1, 2, -2, -1][Math.floor(Math.random() * 6)]
      this.step = Math.max(0, Math.min(9, this.step))
      this.tone(pitch(this.step + 5), { long: 0.16, loud: 0.07, type: 'triangle' })
      this.tone(pitch(this.step + 10), { long: 0.07, loud: 0.02 })
    }
    if (name === 'flare') { this.puff(300, 3800, 0.7, 0.5); for (let k = 0; k < 5; k++) this.tone(pitch(k + 2), { at: k * 0.05, long: 0.7, loud: 0.07, type: 'triangle' }) }
    if (name === 'catch') { const n = Math.min(8, data.points / 100); this.puff(2400, 500, 0.35, 0.35); [0, 2, 5].forEach((k, i) => this.tone(pitch(k + n + 5), { at: i * 0.07, long: 0.4, loud: 0.1 })) }
    if (name === 'acorn') [4, 9, 7, 12].forEach((k, i) => this.tone(pitch(k), { at: i * 0.08, long: 0.5, loud: 0.09, type: 'triangle' }))
    if (name === 'life') [0, 5, 10].forEach((k, i) => this.tone(pitch(k + 4), { at: i * 0.12, long: 0.8, loud: 0.09 }))
    if (name === 'lost') { this.puff(1800, 160, 1.1, 0.7); this.tone(330, { long: 1.1, loud: 0.13, type: 'triangle', to: 82 }) }
    if (name === 'ready') [0, 3, 1, 5].forEach((k, i) => this.tone(pitch(k), { at: i * 0.24, long: 0.8, loud: 0.09, type: 'triangle' }))
    if (name === 'won') [0, 2, 3, 6, 5, 8, 10].forEach((k, i) => this.tone(pitch(k), { at: i * 0.13, long: 1, loud: 0.09, type: 'triangle' }))
    if (name === 'over') [5, 3, 2, -2].forEach((k, i) => this.tone(pitch(k), { at: i * 0.38, long: 1.3, loud: 0.09, type: 'triangle' }))
  }
}
