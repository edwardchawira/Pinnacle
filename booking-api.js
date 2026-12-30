import { randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { studioData, sessionPrice } from './dist/rooms.js'
import { paymentRequest, transport } from './mail.js'

const digest = value => createHash('sha256').update(value).digest('hex')
const rooms = new Map()
for (const type of Object.values(studioData)) {
  for (const room of type.rooms) {
    const choice = { ...room, durations: type.durations }
    rooms.set(room.name, choice)
    if (room.storageName) rooms.set(room.storageName, choice)
  }
}

function displaySlot(slot) {
  return { ...slot, room: rooms.get(slot.room)?.name ?? slot.room }
}
const validEmail = value => typeof value === 'string' && value.length <= 254 && /^[\w.+-]+@[\w-]+(?:\.[\w-]+)+$/.test(value)
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/London' })
function check(ok, message, code = 400) {
  if (!ok) throw Object.assign(new Error(message), { code })
}
function checkDate(date) {
  check(typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date, 'Choose a valid date.')
}

function mailSettings() {
  const settings = {
    account: process.env.BANK_ACCOUNT_NAME,
    sortCode: process.env.BANK_SORT_CODE?.replace(/[- ]/g, ''),
    number: process.env.BANK_ACCOUNT_NUMBER,
    host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER, password: process.env.SMTP_PASSWORD,
    from: process.env.SMTP_FROM
  }
  if (!settings.account || !/^\d{6}$/.test(settings.sortCode) || !/^\d{8}$/.test(settings.number) ||
      !settings.host || !settings.user || !settings.password || !validEmail(settings.from) ||
      !Number.isInteger(settings.port) || settings.port < 1 || settings.port > 65535) return null
  settings.sortCode = settings.sortCode.match(/../g).join('-')
  return settings
}

export function createApi(store, password) {
  if (!password || password.length < 12) throw new Error('Set ADMIN_PASSWORD to at least 12 characters.')
  const salt = randomBytes(16)
  const passwordHash = scryptSync(password, salt, 32)
  const settings = mailSettings()
  async function reserve(data, booking) {
    const { room, date, start, end } = data
    checkDate(date)
    const choice = rooms.get(room)
    check(choice, 'Choose a studio.')
    check(Number.isInteger(start) && Number.isInteger(end) && start >= 8 && start < end && end <= 24, 'Choose a time between 08:00 and midnight.')
    const now = new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour12: false })
    check(date > today() || (date === today() && start > Number(now.slice(0, 2))), 'Choose a future time.')
    const name = booking && typeof data.name === 'string' ? data.name.trim() : null
    if (booking) {
      check(name && name.length <= 100 && !/[\r\n]/.test(name) && validEmail(data.email), 'Enter your name and a valid email address.')
      check(choice.durations.includes(end - start), choice.packagePrice
        ? 'Podcast bookings are for two episodes in three hours.'
        : 'Choose a session of ' + choice.durations[0] + ' to four hours.')
    }
    const id = 'PS-' + randomBytes(5).toString('hex').toUpperCase()

    const slot = { id, room: choice.storageName ?? choice.name, date, start, end, name, email: booking ? data.email : null,
      status: booking ? 'pending' : 'blocked', delivery: booking ? 'queued' : null }
    check(await store.reserve(slot), 'This room is already held or blocked for that time.', 409)
    return displaySlot(slot)
  }

  async function deliver(slot) {
    if (!settings) return 'queued'
    check(['queued', 'failed'].includes(slot.delivery) && await store.update(slot, { delivery: 'sending' }),
      'This request has already been sent or is unavailable.', 409)
    let delivery = 'failed'
    try {
      const choice = rooms.get(slot.room)
      const total = sessionPrice(choice, slot.end - slot.start)
      const result = await transport(settings).sendMail(paymentRequest({ ...displaySlot(slot), total, session: choice.session }, settings))
      if (result.accepted.length) delivery = 'sent'
    } catch (error) {
      console.error('Email delivery failed', slot.id, error.code || 'SMTP error')
    }
    await store.update({ ...slot, delivery: 'sending' }, { delivery })
    return delivery
  }

  async function api(req, res, url) {
    const path = url.pathname
    const post = req.method === 'POST'
    let data = {}
    if (post) {
      check(req.headers['content-type'] === 'application/json' && (!req.headers.origin || new URL(req.headers.origin).host === req.headers.host), 'Invalid request.', 403)
      let body = ''
      if (req.body !== undefined) {
        body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
      } else {
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          check(body.length <= 8192, 'Request too large.', 413)
        }
      }
      check(body.length <= 8192, 'Request too large.', 413)
      data = JSON.parse(body)
      check(data && typeof data === 'object', 'Invalid request.')
    }

    if (path === '/api/availability' && req.method === 'GET') {
      const date = url.searchParams.get('date')
      checkDate(date)
      return { slots: (await store.availability(date)).map(displaySlot) }
    }
    if (path === '/api/book' && post) {
      const slot = await reserve(data, true)
      return { id: slot.id, delivery: await deliver(slot) }
    }
    const cookie = req.headers.cookie?.match(/(?:^|; )pinnacle=([a-f0-9]{64})(?:;|$)/)?.[1]
    const secure = process.env.VERCEL || req.socket.encrypted ? '; Secure' : ''
    const cookieOptions = '; HttpOnly; SameSite=Strict; Path=/api' + secure
    if (path === '/api/login' && post) {
      const ip = digest(process.env.VERCEL ? req.headers['x-real-ip'] || req.socket.remoteAddress : req.socket.remoteAddress)
      check(await store.loginAttempts(ip) < 5, 'Try again in one minute.', 429)
      const valid = typeof data.password === 'string' && timingSafeEqual(scryptSync(data.password, salt, 32), passwordHash)
      if (!valid) {
        await store.failLogin(ip)
        check(false, 'Incorrect password.', 401)
      }
      const token = randomBytes(32).toString('hex')
      await store.createSession(digest(token), new Date(Date.now() + 28800000).toISOString())
      res.setHeader('Set-Cookie', 'pinnacle=' + token + cookieOptions + '; Max-Age=28800')
      return { ok: true }
    }
    check(cookie && await store.validSession(digest(cookie)), 'Sign in to access the portal.', 401)
    if (path === '/api/logout' && post) {
      await store.logout(digest(cookie))
      res.setHeader('Set-Cookie', 'pinnacle=' + cookieOptions + '; Max-Age=0')
      return { ok: true }
    }
    if (path === '/api/admin' && req.method === 'GET') {
      return { slots: (await store.list()).map(displaySlot), emailReady: Boolean(settings), today: today() }
    }
    if (path === '/api/block' && post) return reserve(data, false)
    if (path === '/api/action' && post) {
      check(typeof data.id === 'string', 'Choose a booking.')
      const slot = await store.get(data.id)
      check(slot && slot.status !== 'released', 'Slot unavailable.', 404)
      if (data.action === 'send') {
        check(slot.email && settings, 'Configure bank transfer and email settings first.')
        return { delivery: await deliver(slot) }
      }
      check(slot.delivery !== 'sending', 'Email is being sent. Try again shortly.', 409)
      check(data.action === 'release' || (data.action === 'block' && slot.status === 'pending'), 'Unknown action.')
      const status = data.action === 'block' ? 'blocked' : 'released'
      check(await store.update(slot, { status }), 'Slot already updated.', 409)
      return { ok: true }
    }
    check(false, 'Page not found.', 404)
  }

  return async function handleApi(req, res) {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    try {
      res.end(JSON.stringify(await api(req, res, new URL(req.url, 'http://localhost'))))
    } catch (error) {
      res.statusCode = typeof error.code === 'number' ? error.code : error instanceof SyntaxError ? 400 : 500
      if (res.statusCode === 500) console.error(error.message)
      res.end(JSON.stringify({ error: res.statusCode === 500 ? 'Server error. Please try again.' : error.message }))
    }
  }
  }
