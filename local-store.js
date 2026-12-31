import { DatabaseSync } from 'node:sqlite'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { randomBytes } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'

const folder = process.env.PINNACLE_DATA || join(homedir(), '.pinnacle-studios')
mkdirSync(folder, { recursive: true, mode: 0o700 })
export const uploads = join(folder, 'uploads')
mkdirSync(uploads, { recursive: true })
const secretFile = join(folder, 'admin-password')
if (!process.env.ADMIN_PASSWORD && !existsSync(secretFile)) {
  writeFileSync(secretFile, randomBytes(18).toString('base64url') + '\n', { mode: 0o600, flag: 'wx' })
}
export const password = process.env.ADMIN_PASSWORD || readFileSync(secretFile, 'utf8').trim()
const sessions = new Map()
const attempts = new Map()
const db = new DatabaseSync(join(folder, 'bookings.sqlite'))
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS slots (
    id TEXT PRIMARY KEY, room TEXT NOT NULL, date TEXT NOT NULL,
    start INTEGER NOT NULL, end INTEGER NOT NULL, status TEXT NOT NULL,
    name TEXT, email TEXT, delivery TEXT,
    CHECK (start >= 8 AND end <= 24 AND start < end)
  );
  CREATE TABLE IF NOT EXISTS content (
    version INTEGER PRIMARY KEY, data TEXT NOT NULL, saved_at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS schedule ON slots(date, room, start);
  UPDATE slots SET delivery = 'failed' WHERE delivery = 'sending';
`)
if (!db.prepare('PRAGMA table_info(slots)').all().some(column => column.name === 'requirements')) {
  db.exec('ALTER TABLE slots ADD COLUMN requirements TEXT')
}
const fields = 'id,room,date,start,end,status,name,email,delivery,requirements'
export const store = {
  availability(date) {
    return db.prepare("SELECT room,start,end FROM slots WHERE date=? AND status!='released'").all(date)
  },
  list() {
    return db.prepare("SELECT " + fields + " FROM slots WHERE status!='released' ORDER BY date,start,room").all()
  },
  get(id) {
    return db.prepare('SELECT ' + fields + ' FROM slots WHERE id=?').get(id)
  },
  reserve({ id, room, date, start, end, status, name, email, delivery, requirements = null }) {
    return db.prepare(`
      INSERT INTO slots (id,room,date,start,end,status,name,email,delivery,requirements)
      SELECT ?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (
        SELECT 1 FROM slots WHERE room=? AND date=? AND status!='released' AND start < ? AND end > ?
      )`).run(id, room, date, start, end, status, name, email, delivery, requirements, room, date, end, start).changes
  },
  update(slot, changes) {
    return db.prepare('UPDATE slots SET status=?, delivery=? WHERE id=? AND status=? AND delivery IS ?')
      .run(changes.status ?? slot.status, changes.delivery ?? slot.delivery, slot.id, slot.status, slot.delivery).changes
  },
  loginAttempts(ip) {
    const recent = (attempts.get(ip) || []).filter(time => Date.now() - time < 60000)
    attempts.set(ip, recent)
    return recent.length
  },
  failLogin(ip) { attempts.get(ip).push(Date.now()) },
  createSession(token, expires) { sessions.set(token, Date.parse(expires)) },
  validSession(token) { return sessions.get(token) > Date.now() },
  logout(token) { sessions.delete(token) },
  content() {
    const row = db.prepare('SELECT version,data FROM content ORDER BY version DESC LIMIT 1').get()
    return { ready: true, version: row?.version ?? 0, data: row && JSON.parse(row.data) }
  },
  contentHistory() {
    return db.prepare('SELECT version,saved_at FROM content ORDER BY version DESC LIMIT 30').all()
  },
  contentVersion(version) {
    const row = db.prepare('SELECT data FROM content WHERE version=?').get(version)
    return row && JSON.parse(row.data)
  },
  saveContent(version, data) {
    return db.prepare('INSERT OR IGNORE INTO content (version,data,saved_at) VALUES (?,?,?)')
      .run(version, JSON.stringify(data), new Date().toISOString()).changes
  },
  saveImage(name, type, bytes) {
    writeFileSync(join(uploads, name), bytes, { flag: 'wx' })
    return 'uploads/' + name
  }
}
