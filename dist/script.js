import { defaults, pounds, sessionPrice, withDefaults } from './content.js?v=336e1da9'
import { api, clock, dateLabel, hours } from './booking.js'

const find = selector => document.querySelector(selector)
const date = find('#date')
const time = find('#time')
const finish = find('#finish')
const results = find('#room-results')
const availability = find('#availability-copy')
const dialog = find('#confirm-dialog')
const request = find('#request')
const status = find('#result')
const tabs = find('.booking-tabs')
const cards = find('.type-grid')
let content = defaults
let service
let selected
let search = 0

function element(tag, text, props) {
  const node = Object.assign(document.createElement(tag), props)
  if (text !== undefined) node.textContent = text
  return node
}
function setImage(node, src, alt) {
  node.alt = alt
  if (node.getAttribute('src') === src) return
  node.removeAttribute('srcset')
  node.src = src
}

function render(next) {
  content = next
  const { header, hero, location: place, collaboration, colors } = content
  document.title = content.search.title
  find('meta[name=description]').content = content.search.description
  for (const [name, value] of Object.entries(colors)) document.documentElement.style.setProperty('--' + name, value)
  for (const node of document.querySelectorAll('[data-text]')) {
    const [section, key] = node.dataset.text.split('.')
    node.textContent = content[section][key]
  }
  for (const node of document.querySelectorAll('[data-logo]')) setImage(node, header.logo, header.logoAlt)
  document.querySelectorAll('.hero-collage img').forEach((node, index) => setImage(node, hero.photos[index].src, hero.photos[index].alt))
  const query = encodeURIComponent(place.map)
  find('#directions').href = 'https://www.google.com/maps/dir/?api=1&destination=' + query
  const map = 'https://www.google.com/maps?q=' + query + '&output=embed'
  if (decodeURIComponent(find('#map').src.replaceAll('+', ' ')) !== decodeURIComponent(map)) find('#map').src = map
  find('#map').title = place.address.replaceAll('\n', ' ')
  find('#contact').href = 'mailto:' + collaboration.email
  find('.faq-list').replaceChildren(...content.support.faqs.map(({ question, answer }) => {
    const item = element('details')
    item.append(element('summary', question), element('p', answer))
    return item
  }))
  cards.replaceChildren(...content.services.map((item, index) => {
    const card = element('button', undefined, { type: 'button', className: 'type-card ' + ['orange', 'pink', 'lime'][index % 3] })
    card.append(element('span', String(index + 1).padStart(2, '0')), element('strong', item.cardTitle), element('small', item.cardText))
    card.onclick = () => {
      chooseService(item.id)
      location.hash = 'book'
      // Setting the same hash again does not scroll.
      find('#book').scrollIntoView()
    }
    return card
  }))
  tabs.replaceChildren(...content.services.map(item => {
    const tab = element('button', item.tab, { type: 'button' })
    tab.setAttribute('role', 'tab')
    tab.dataset.type = item.id
    tab.onclick = () => chooseService(item.id)
    return tab
  }))
  request.elements.requirements.placeholder = content.booking.requirementsHint
  chooseService(service?.id)
}

const london = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/London' })
date.min = london
date.value = new Date(Date.parse(london) + 86400000).toISOString().slice(0, 10)
function roomCard(room, busy) {
  const price = room.pricing === 'package' ? pounds(room.price) + ' for ' + room.session
    : pounds(room.price) + '/hour · ' + service.minHours + '-hour minimum'
  const card = element('article', undefined, { className: 'room-card' })
  const art = element('div', undefined, { className: 'room-art' })
  art.setAttribute('role', 'img')
  art.setAttribute('aria-label', room.name)
  art.style.backgroundImage = 'url("' + room.photo + '")'
  const copy = element('div', undefined, { className: 'room-card-copy' })
  copy.append(element('h3', room.name), element('p', room.description || room.session), element('strong', price))
  const button = element('button', busy ? content.booking.unavailable : content.booking.select,
    { type: 'button', className: 'select-room', disabled: busy })
  button.onclick = () => chooseRoom(room)
  card.append(art, copy, button)
  return card
}

async function renderRooms() {
  const version = ++search
  const { open, close } = content.booking
  const { minHours, maxHours, rooms } = service
  find('#room-name').textContent = service.name
  find('#room-description').textContent = service.description
  find('#room-count').textContent = rooms.length
  find('#room-kit').replaceChildren(...service.kit.map(item => element('li', item)))
  const current = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/London' })
  const first = date.value === current.slice(0, 10) ? Math.max(open, Number(current.slice(11, 13)) + 1) : open
  hours(time, first, close - minHours)
  const start = Number(time.value)
  hours(finish, start + minHours, time.value ? Math.min(close, start + maxHours) : 0)
  finish.disabled = minHours === maxHours
  results.replaceChildren()
  if (!date.validity.valid || !time.value) {
    availability.textContent = 'CHOOSE ANOTHER DATE'
    return
  }
  availability.textContent = 'CHECKING AVAILABILITY'
  const end = Number(finish.value)
  try {
    const { slots } = await api('availability?date=' + date.value)
    if (version !== search) return
    const busy = room => slots.some(slot => slot.room === room.id && slot.start < end && slot.end > start)
    results.replaceChildren(...rooms.map(room => roomCard(room, busy(room))))
    const count = rooms.filter(room => !busy(room)).length
    availability.textContent = count + (count === 1 ? ' ROOM AVAILABLE' : ' ROOMS AVAILABLE')
  } catch (error) {
    if (version !== search) return
    if (error.status === 503) {
      const { email } = content.collaboration
      availability.replaceChildren('Online bookings are temporarily unavailable. Email ',
        element('a', email, { href: 'mailto:' + email }), ' to enquire.')
    } else {
      availability.textContent = 'Could not check availability. Please refresh.'
    }
  }
}

function chooseService(id) {
  service = content.services.find(item => item.id === id) ?? content.services[0]
  for (const tab of tabs.children) {
    const active = tab.dataset.type === service.id
    tab.classList.toggle('active', active)
    tab.setAttribute('aria-selected', active)
  }
  renderRooms()
}

function chooseRoom(room) {
  const start = Number(time.value)
  const end = Number(finish.value)
  selected = { room: room.id, start, end, date: date.value }
  find('#chosen-room').textContent = room.name
  const rows = [['Date', dateLabel(date.value)], ...(room.session ? [['Session', room.session]] : []),
    ['Time', clock(start) + '–' + clock(end)], ['Total', pounds(sessionPrice(room, end - start))]]
  find('#summary').replaceChildren(...rows.flatMap(([label, value]) => [element('dt', label), element('dd', value)]))
  request.hidden = false
  status.textContent = ''
  dialog.showModal()
}

find('#booking-form').onsubmit = event => event.preventDefault()
for (const input of [date, time, finish]) input.onchange = renderRooms
request.onsubmit = async event => {
  event.preventDefault()
  const button = request.querySelector('button')
  button.disabled = true
  find('.dialog-close').disabled = true
  status.textContent = 'Saving your request…'
  try {
    const result = await api('book', { ...selected, ...Object.fromEntries(new FormData(request)) })
    request.hidden = true
    request.elements.requirements.value = ''
    status.textContent = 'Booking request ' + result.id + ' received. ' + content.booking[result.delivery === 'sent' ? 'sent' : 'queued']
    renderRooms()
  } catch (error) {
    status.textContent = error.message
    if (error.status === 409) renderRooms()
  } finally {
    button.disabled = false
    find('.dialog-close').disabled = false
  }
}
find('.dialog-close').onclick = () => dialog.close()
dialog.oncancel = event => {
  if (request.querySelector('button').disabled) event.preventDefault()
}
const menu = find('.main-nav')
const toggle = find('.menu-toggle')
function setMenu(open) {
  menu.classList.toggle('open', open)
  toggle.setAttribute('aria-expanded', open)
}
toggle.onclick = () => setMenu(!menu.classList.contains('open'))
menu.onclick = event => {
  if (event.target.closest('a')) setMenu(false)
}
document.addEventListener('click', event => {
  if (!event.target.closest('.site-header')) setMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.classList.contains('open')) {
    setMenu(false)
    toggle.focus()
  }
})
matchMedia('(max-width: 1000px)').addEventListener('change', () => setMenu(false))

// Show the last content this browser saw straight away, then check for newer edits.
const storageKey = 'pinnacle-content'
let shown
function show(next, json = JSON.stringify(next)) {
  if (json === shown) return
  render(next)
  shown = json
}
const ready = () => document.documentElement.classList.remove('loading')
hours(time, 8, 22)
time.value = 10
try {
  const saved = localStorage.getItem(storageKey)
  if (saved) {
    show(withDefaults(JSON.parse(saved)), saved)
    ready()
  }
} catch { /* Storage can be blocked or out of date. */ }
try {
  const latest = (await api('content')).content
  show(latest)
  try { localStorage.setItem(storageKey, shown) } catch { /* The site works without storage. */ }
} catch {
  if (!shown) show(defaults)
}
ready()
