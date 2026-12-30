import { studioData, sessionPrice } from './rooms.js?v=7560cb2a'
import { api, clock, dateLabel, hours } from './booking.js'

const find = selector => document.querySelector(selector)
const date = find('#date')
const time = find('#time')
const duration = find('#duration')
const results = find('#room-results')
const availability = find('#availability-copy')
const dialog = find('#confirm-dialog')
const request = find('#request')
const status = find('#result')
let activeType = 'rehearsal'
let selected
let search = 0

const london = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/London' })
date.min = london
date.value = new Date(Date.parse(london) + 86400000).toISOString().slice(0, 10)
hours(time, 8, 21)
time.value = 10

async function renderRooms() {
  const version = ++search
  const type = studioData[activeType]
  find('#room-name').textContent = type.name
  find('#room-description').textContent = type.description
  find('#room-kit').innerHTML = type.kit.map(item => `<li>${item}</li>`).join('')
  const current = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/London' })
  const first = date.value === current.slice(0, 10) ? Math.max(8, Number(current.slice(11, 13)) + 1) : 8
  hours(time, first, 24 - Number(duration.value))
  results.replaceChildren()
  if (!date.validity.valid || !time.value) {
    availability.textContent = 'CHOOSE ANOTHER DATE OR DURATION'
    return
  }
  availability.textContent = 'CHECKING AVAILABILITY'
  const start = Number(time.value)
  const end = start + Number(duration.value)
  try {
    const { slots } = await api('availability?date=' + date.value)
    if (version !== search) return
    let count = 0
    results.innerHTML = type.rooms.map(({ name, description, rate, packagePrice, session }, index) => {
      const price = packagePrice ? `£${packagePrice} for ${session}`
        : `£${rate}/hour${activeType === 'recording' ? ' · 2-hour minimum' : ''}`
      const busy = slots.some(slot => slot.room === name && slot.start < end && slot.end > start)
      if (!busy) count++
      return `<article class="room-card">
        <div class="room-art ${activeType}" role="img" aria-label="${name}"></div>
        <div class="room-card-copy"><h3>${name}</h3><p>${description || session}</p><strong>${price}</strong></div>
        <button type="button" class="select-room" data-room="${index}" ${busy ? 'disabled' : ''}>${busy ? 'UNAVAILABLE' : 'SELECT'}</button>
      </article>`
    }).join('')
    availability.textContent = count + (count === 1 ? ' ROOM AVAILABLE' : ' ROOMS AVAILABLE')
  } catch (error) {
    if (version !== search) return
    availability.textContent = error.status === 503
      ? 'Online bookings are temporarily unavailable. Email info@pinnaclessa.co.uk to enquire.'
      : 'Could not check availability. Please refresh.'
  }
}

function chooseType(type) {
  activeType = type
  const previous = Number(duration.value) || 3
  const options = studioData[type].durations
  duration.replaceChildren(...options.map(hours => new Option(
    hours === 1 ? '1 hour' : hours + ' hours', hours
  )))
  duration.value = options.includes(previous) ? previous : options[0]
  duration.disabled = options.length === 1
  document.querySelectorAll('.booking-tabs button').forEach(button => {
    const active = button.dataset.type === type
    button.classList.toggle('active', active)
    button.setAttribute('aria-selected', active)
  })
  renderRooms()
}
document.querySelectorAll('.booking-tabs button').forEach(button => {
  button.onclick = () => chooseType(button.dataset.type)
})
document.querySelectorAll('[data-book-type]').forEach(button => {
  button.onclick = () => {
    chooseType(button.dataset.bookType)
    location.hash = 'book'
  }
})
find('#booking-form').onsubmit = event => event.preventDefault()
for (const input of [date, time, duration]) input.onchange = renderRooms
results.onclick = event => {
  const button = event.target.closest('.select-room')
  if (!button || button.disabled) return
  const choice = studioData[activeType].rooms[button.dataset.room]
  const room = choice.name
  const start = Number(time.value)
  const end = start + Number(duration.value)
  selected = { room, start, end, date: date.value }
  find('#chosen-room').textContent = room
  const total = sessionPrice(choice, end - start)
  const session = choice.session
  find('#summary').innerHTML = `<dt>Date</dt><dd>${dateLabel(date.value)}</dd>
    ${session ? `<dt>Session</dt><dd>${session}</dd>` : ''}
    <dt>Time</dt><dd>${clock(start)}–${clock(end)}</dd><dt>Total</dt><dd>£${total}</dd>`
  request.hidden = false
  status.textContent = ''
  dialog.showModal()
}
request.onsubmit = async event => {
  event.preventDefault()
  const button = request.querySelector('button')
  button.disabled = true
  find('.dialog-close').disabled = true
  status.textContent = 'Saving your request…'
  try {
    const result = await api('book', { ...selected, ...Object.fromEntries(new FormData(request)) })
    request.hidden = true
    status.textContent = 'Booking request ' + result.id + ' received. ' + (result.delivery === 'sent'
      ? 'Check your email for bank transfer instructions.'
      : 'Your payment email is pending. The studio will need to send it before you pay.')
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
toggle.onclick = () => toggle.setAttribute('aria-expanded', menu.classList.toggle('open'))
menu.querySelectorAll('a').forEach(link => {
  link.onclick = () => {
    menu.classList.remove('open')
    toggle.setAttribute('aria-expanded', 'false')
  }
})
chooseType(activeType)
