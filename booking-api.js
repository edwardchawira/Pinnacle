import { randomBytes, randomUUID, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { defaults, emailPattern, sessionPrice, validate, withDefaults } from './dist/content.js'
import { paymentRequest, transport } from './mail.js'

const digest = value => createHash('sha256').update(value).digest('hex')
// Rooms are stored by ID, so renaming one keeps its bookings.
function findRoom(content, key) {
  const rooms = content.services.flatMap(service => service.rooms.map(room => ({ ...room, service })))
  return rooms.find(room => room.id === key) ?? rooms.find(room => room.name === key)
}
const imageTypes = [
  ['webp', bytes => bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP'],
  ['jpeg', bytes => bytes.toString('hex', 0, 3) === 'ffd8ff'],
  ['png', bytes => bytes.toString('hex', 0, 8) === '89504e470d0a1a0a']
]
const validEmail = value => typeof value === 'string' && value.length <= 254 && emailPattern.test(value)
const clock = hour => String(hour % 24).padStart(2, '0') + ':00'
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/London' })
function check(ok, message, code = 400) {
  if (!ok) throw Object.assign(new Error(message), { code })
}
function checkDate(date) {
  check(typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
    Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date, 'Choose a valid date.')
}

function mailSettings() {
  const env = name => process.env[name]?.trim()
  const settings = {
    account: env('BANK_ACCOUNT_NAME'),
    sortCode: env('BANK_SORT_CODE')?.replace(/[- ]/g, ''),
    number: env('BANK_ACCOUNT_NUMBER')?.replace(/ /g, ''),
    host: env('SMTP_HOST'), port: Number(env('SMTP_PORT') || 587),
    user: env('SMTP_USER'), password: env('SMTP_PASSWORD'),
    from: env('SMTP_FROM')
  }
  const problems = Object.entries({
    BANK_ACCOUNT_NAME: settings.account,
    BANK_SORT_CODE: /^\d{6}$/.test(settings.sortCode),
    BANK_ACCOUNT_NUMBER: /^\d{8}$/.test(settings.number),
    SMTP_HOST: settings.host,
    SMTP_PORT: Number.isInteger(settings.port) && settings.port > 0 && settings.port <= 65535,
    SMTP_USER: settings.user,
    SMTP_PASSWORD: settings.password,
    SMTP_FROM: validEmail(settings.from)
  }).filter(([, valid]) => !valid).map(([name]) => name)
  if (problems.length) return { settings: null, problems }
  settings.sortCode = settings.sortCode.match(/../g).join('-')
  return { settings, problems }
}

export function createApi(store, password) {
  password = password?.trim()
  if (!password || password.length < 12) throw new Error('Set ADMIN_PASSWORD to at least 12 characters.')
  const salt = randomBytes(16)
  const passwordHash = scryptSync(password, salt, 32)
  const { settings, problems } = mailSettings()
  async function currentContent() {
    const saved = await store.content()
    return { ...saved, content: saved.data ? withDefaults(saved.data) : defaults }
  }
  async function reserve(data, booking, content) {
    const { room, date, start, end } = data
    checkDate(date)
    const choice = findRoom(content, room)
    check(choice, 'Choose a studio.')
    const { open, close } = booking ? content.booking : { open: 8, close: 24 }
    check(Number.isInteger(start) && Number.isInteger(end) && start >= open && start < end && end <= close,
      'Choose a time between ' + clock(open) + ' and ' + clock(close) + '.')
    const now = new Date().toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour12: false })
    check(date > today() || (date === today() && start > Number(now.slice(0, 2))), 'Choose a future time.')
    const name = booking && typeof data.name === 'string' ? data.name.trim() : null
    const requirements = booking && typeof data.requirements === 'string' ? data.requirements.replaceAll('\r', '').trim() : ''
    if (booking) {
      check(name && name.length <= 100 && !/[\r\n]/.test(name) && validEmail(data.email), 'Enter your name and a valid email address.')
      const { minHours, maxHours } = choice.service
      check(end - start >= minHours && end - start <= maxHours, minHours === maxHours
        ? 'This session is ' + minHours + ' hours.'
        : 'Choose a session of ' + minHours + ' to ' + maxHours + ' hours.')
    }
    check(requirements.length <= 1000, 'Keep your additional requirements to 1,000 characters.')
    const id = 'PS-' + randomBytes(5).toString('hex').toUpperCase()

    const slot = { id, room: choice.id, date, start, end, name, email: booking ? data.email : null,
      status: booking ? 'pending' : 'blocked', delivery: booking ? 'queued' : null,
      ...(requirements && { requirements }) }
    check(await store.reserve(slot), 'This room is already held or blocked for that time.', 409)
    return slot
  }

  async function deliver(slot, content) {
    if (!settings) return 'queued'
    check(['queued', 'failed'].includes(slot.delivery) && await store.update(slot, { delivery: 'sending' }),
      'This request has already been sent or is unavailable.', 409)
    let delivery = 'failed'
    try {
      const choice = findRoom(content, slot.room)
      if (!choice) throw new Error('Room removed')
      const total = sessionPrice(choice, slot.end - slot.start)
      const result = await transport(settings).sendMail(paymentRequest({ ...slot, room: choice.name, total, session: choice.session }, settings, content.email))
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
      const limit = { '/api/upload': 4300000, '/api/save': 200000 }[path] ?? 8192
      if (req.body !== undefined) {
        body = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
      } else {
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          check(body.length <= limit, 'Request too large.', 413)
        }
      }
      check(body.length <= limit, 'Request too large.', 413)
      data = JSON.parse(body)
      check(data && typeof data === 'object', 'Invalid request.')
    }

    if (path === '/api/availability' && req.method === 'GET') {
      const date = url.searchParams.get('date')
      checkDate(date)
      return { slots: await store.availability(date) }
    }
    if (path === '/api/content' && req.method === 'GET') return { content: (await currentContent()).content }
    if (path === '/api/book' && post) {
      const { content } = await currentContent()
      const slot = await reserve(data, true, content)
      return { id: slot.id, delivery: await deliver(slot, content) }
    }
    const cookie = req.headers.cookie?.match(/(?:^|; )pinnacle=([a-f0-9]{64})(?:;|$)/)?.[1]
    const secure = process.env.VERCEL || req.socket.encrypted ? '; Secure' : ''
    const cookieOptions = '; HttpOnly; SameSite=Strict; Path=/api' + secure
    if (path === '/api/login' && post) {
      const ip = digest(process.env.VERCEL ? req.headers['x-real-ip'] || req.socket.remoteAddress : req.socket.remoteAddress)
      check(await store.loginAttempts(ip) < 5, 'Try again in one minute.', 429)
      const valid = typeof data.password === 'string' && timingSafeEqual(scryptSync(data.password.trim(), salt, 32), passwordHash)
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
      const [{ content }, slots] = await Promise.all([currentContent(), store.list()])
      return { slots: slots.map(slot => ({ ...slot, room: findRoom(content, slot.room)?.name ?? slot.room })),
        rooms: content.services.flatMap(service => service.rooms.map(({ id, name }) => ({ id, name }))), emailReady: Boolean(settings), emailProblems: problems, today: today() }
    }
    if (path === '/api/editor' && req.method === 'GET') {
      const { content, version, ready } = await currentContent()
      const wanted = url.searchParams.get('version')
      if (wanted === null) return { content, version, ready, history: ready ? await store.contentHistory() : [] }
      const earlier = wanted === '0' ? defaults : /^\d{1,9}$/.test(wanted) && await store.contentVersion(Number(wanted))
      check(earlier, 'Version not found.', 404)
      return { content: withDefaults(earlier) }
    }
    if (path === '/api/save' && post) {
      const { content: previous, version, ready } = await currentContent()
      check(ready, 'Run the content migration in Supabase before saving.', 409)
      check(data.version === version, 'Someone else saved changes while you were editing. Reload the page before saving.', 409)
      const content = validate(data.content)
      const kept = new Set(content.services.flatMap(service => service.rooms.map(room => room.id)))
      const removed = previous.services.flatMap(service => service.rooms).filter(room => !kept.has(room.id))
      if (removed.length) {
        const slots = await store.list()
        const busy = removed.find(room => slots.some(slot => slot.room === room.id && slot.date >= today()))
        check(!busy, busy?.name + ' has upcoming bookings or blocked times. Release them before removing the room.', 409)
      }
      check(await store.saveContent(version + 1, content), 'Someone else saved changes while you were editing. Reload the page before saving.', 409)
      return { content, version: version + 1, history: await store.contentHistory() }
    }
    if (path === '/api/upload' && post) {
      check(typeof data.image === 'string' && /^[A-Za-z0-9+/]+={0,2}$/.test(data.image), 'Choose a photo.')
      const bytes = Buffer.from(data.image, 'base64')
      check(bytes.length <= 3145728, 'Choose a smaller photo.', 413)
      const type = imageTypes.find(([, matches]) => matches(bytes))?.[0]
      check(type, 'Use a JPG, PNG or WebP photo.')
      check((await store.content()).ready, 'Run the content migration in Supabase before adding photos.', 409)
      return { src: await store.saveImage(randomUUID() + '.' + type, 'image/' + type, bytes) }
    }
    if (path === '/api/block' && post) {
      return reserve(data, false, (await currentContent()).content)
    }
    if (path === '/api/action' && post) {
      check(typeof data.id === 'string', 'Choose a booking.')
      const slot = await store.get(data.id)
      check(slot && slot.status !== 'released', 'Slot unavailable.', 404)
      if (data.action === 'send') {
        check(slot.email && settings, 'Configure bank transfer and email settings first.')
        return { delivery: await deliver(slot, (await currentContent()).content) }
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
