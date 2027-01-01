// The garden picker, and what the player has done so far, kept in the browser.
const GARDENS = 100
const WALKS = ['Lantern Lane', 'Clover Court', 'Moonwell', 'Thistle Row', 'Foxglove Rise', 'Owl Hollow', 'Ivy Crossing', 'Silver Orchard', 'Bramble Keep', 'The Long Night']
const KEY = 'lampkin-journey'
const $ = id => document.getElementById(id)

export const journey = { open: 1, stars: {} }
export function loadJourney() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY))
    if (saved?.open >= 1) Object.assign(journey, { open: Math.floor(saved.open), stars: saved.stars || {} })
  } catch { /* a broken save starts over */ }
}

// Three stars for a garden cleared without losing a life, two for one lost, one for the rest.
export function clearGarden(level, lost) {
  const stars = Math.max(1, 3 - lost)
  journey.open = Math.max(journey.open, level + 1)
  journey.stars[level] = Math.max(journey.stars[level] || 0, stars)
  localStorage.setItem(KEY, JSON.stringify(journey))
  return stars
}
export const starText = n => '★'.repeat(n) + '☆'.repeat(3 - n)

export const picking = () => !$('gardens').hidden
export function closePicker() {
  $('gardens').hidden = true
  $('pick').focus({ preventScroll: true })
}
export function openPicker(visit) {
  const got = Object.values(journey.stars).reduce((a, b) => a + b, 0)
  $('stars').textContent = `★ ${got} of ${GARDENS * 3}`
  $('walks').replaceChildren(...WALKS.flatMap((name, w) => {
    const title = document.createElement('h3'), row = document.createElement('div')
    title.textContent = name
    row.className = 'walk'
    for (let level = w * 10 + 1; level <= w * 10 + 10; level++) {
      const b = document.createElement('button'), n = journey.stars[level]
      b.textContent = level
      b.append(Object.assign(document.createElement('small'), { textContent: n ? starText(n) : '' }))
      b.disabled = level > journey.open
      b.setAttribute('aria-label', `Garden ${level}${b.disabled ? ', locked' : n ? `, ${n} of 3 stars` : ''}`)
      if (level === journey.open) b.className = 'next'
      b.onclick = () => { $('gardens').hidden = true; visit(level) }
      row.append(b)
    }
    return [title, row]
  }))
  $('gardens').hidden = false
  const next = $('walks').querySelector('.next')
  next?.scrollIntoView({ block: 'center' })
  ;(next || $('shut')).focus({ preventScroll: true })
}
