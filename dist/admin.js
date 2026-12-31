import { api, clock, hours, dateLabel } from './booking.js'
import { createEditor } from './editor.js?v=d975776a'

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

const tabs = find('#tabs')
const editor = createEditor(run)
let view = 'portal'

async function showView(next) {
  view = next
  for (const button of tabs.children) button.setAttribute('aria-pressed', button.dataset.view === view)
  portal.hidden = view !== 'portal'
  find('#editor').hidden = view !== 'editor'
  if (view === 'editor') await editor.open()
}
for (const button of tabs.children) {
  button.onclick = () => run(button, () => {
    if (button.dataset.view === 'editor') return showView('editor')
    view = 'portal'
    return refresh()
  })
}
hours(field('start'), 8, 23)
field('start').onchange = () => hours(field('end'), Number(field('start').value) + 1, 24)
field('start').onchange()

function showLogin() {
  portal.hidden = logout.hidden = tabs.hidden = find('#editor').hidden = true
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
    if (slot.requirements) {
      const requirements = document.createElement('p')
      requirements.className = 'requirements'
      requirements.textContent = 'Additional requirements: ' + slot.requirements
      card.append(requirements)
    }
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
  logout.hidden = tabs.hidden = false
  await showView(view)
  const room = field('room').value
  field('room').replaceChildren(...schedule.rooms.map(({ id, name }) => new Option(name, id)))
  if (schedule.rooms.some(({ id }) => id === room)) field('room').value = room
  field('date').min = schedule.today
  if (!field('date').value) field('date').value = schedule.today
  find('#email-status').hidden = schedule.emailReady
  find('#email-status').textContent = 'Payment emails are not being sent yet. Missing or invalid settings in Vercel: ' +
    schedule.emailProblems.join(', ') + '.'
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
  if (!editor.canLeave()) return
  await api('logout', {})
  editor.reset()
  showLogin()
})
refresh().catch(error => {
  showLogin()
  if (error.status !== 401) notice.textContent = error.message
})
