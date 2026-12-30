import { api, clock, hours, dateLabel } from './booking.js'
import { studioData } from './rooms.js?v=7560cb2a'

const find = selector => document.querySelector(selector)
const login = find('#login')
const portal = find('#portal')
const logout = find('#logout')
const block = find('#block')
const notice = find('#notice')
const filter = find('#filter')
const list = find('#slots')
const field = name => block.elements.namedItem(name)
let schedule

for (const type of Object.values(studioData)) {
  for (const { name } of type.rooms) field('room').add(new Option(name, name))
}
hours(field('start'), 8, 23)
field('start').onchange = () => hours(field('end'), Number(field('start').value) + 1, 24)
field('start').onchange()

function showLogin() {
  portal.hidden = logout.hidden = true
  login.hidden = false
  schedule = null
  list.replaceChildren()
}

function renderSchedule() {
  list.replaceChildren()
  const visible = schedule.slots.filter(slot => filter.value === 'all' ||
    (slot.date >= schedule.today && (filter.value !== 'pending' || slot.status === 'pending')))
  if (!visible.length) list.textContent = 'No bookings or blocks to display.'
  for (const slot of visible) {
    const card = document.createElement('article')
    card.className = 'schedule-card'
    const title = document.createElement('h3')
    title.textContent = slot.room + ' · ' + dateLabel(slot.date) + ' · ' + clock(slot.start) + '–' + clock(slot.end)
    card.append(title)
    const info = document.createElement('p')
    const state = slot.status === 'pending' ? 'Held for review' : 'Blocked'
    info.textContent = slot.email
      ? [state, slot.name, slot.email, slot.id, 'Email ' + slot.delivery].join(' · ')
      : state
    card.append(info)
    function action(label, action) {
      const button = document.createElement('button')
      button.className = 'button button-light'
      button.textContent = label
      button.onclick = async () => {
        if (action === 'release' && !confirm('Release this time and make it available for booking?')) return
        await run(button, async () => {
          const result = await api('action', { id: slot.id, action })
          await refresh()
          return result.delivery ? 'Payment email ' + result.delivery + '.' : 'Schedule updated.'
        })
      }
      card.append(button)
    }
    if (slot.status === 'pending') action('BLOCK BOOKED TIME', 'block')
    if (['queued', 'failed'].includes(slot.delivery) && schedule.emailReady) action('SEND PAYMENT REQUEST', 'send')
    action('RELEASE', 'release')
    list.append(card)
  }
}

async function refresh() {
  schedule = await api('admin')
  login.hidden = true
  portal.hidden = logout.hidden = false
  field('date').min = schedule.today
  if (!field('date').value) field('date').value = schedule.today
  find('#email-status').hidden = schedule.emailReady
  renderSchedule()
}

async function run(button, work) {
  button.disabled = true
  notice.textContent = 'Working…'
  try {
    notice.textContent = await work() || ''
  } catch (error) {
    if (error.status === 401) showLogin()
    notice.textContent = error.message
  } finally {
    button.disabled = false
    if (notice.textContent && !notice.textContent.includes('Check')) {
      const message = notice.textContent
      setTimeout(() => {
        if (notice.textContent === message) notice.textContent = ''
      }, 6000)
    }
  }
}
function submit(form, work) {
  form.onsubmit = event => {
    event.preventDefault()
    run(form.querySelector('button'), () => work(Object.fromEntries(new FormData(form))))
  }
}
submit(login, async data => {
  await api('login', data)
  login.reset()
  await refresh()
})
submit(block, async data => {
  await api('block', { ...data, start: Number(data.start), end: Number(data.end) })
  await refresh()
  return 'Time blocked.'
})
filter.onchange = renderSchedule
find('#refresh').onclick = () => run(find('#refresh'), refresh)
logout.onclick = () => run(logout, async () => {
  await api('logout', {})
  showLogin()
})
refresh().catch(error => {
  showLogin()
  if (error.status !== 401) notice.textContent = error.message
})
