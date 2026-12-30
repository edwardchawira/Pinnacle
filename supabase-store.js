import { createClient } from '@supabase/supabase-js'

export function createStore(url, key) {
  if (!url || !key) throw new Error('Set SUPABASE_URL and SUPABASE_SECRET_KEY.')
  const db = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
  })
  const slots = () => db.from('pinnacle_slots')
  const sessions = () => db.from('pinnacle_sessions')
  const attempts = () => db.from('pinnacle_login_attempts')
  const now = () => new Date().toISOString()

  async function query(statement) {
    const { data, error } = await statement
    if (error) throw new Error('Supabase query failed: ' + error.code)
    return data
  }

  return {
    availability(date) {
      return query(slots().select('room,start,end').eq('date', date).neq('status', 'released'))
    },
    list() {
      return query(slots().select('*').neq('status', 'released').order('date').order('start').order('room'))
    },
    get(id) {
      return query(slots().select('*').eq('id', id).maybeSingle())
    },
    async reserve(slot) {
      const { error } = await slots().insert(slot)
      if (error?.code === '23P01') return false
      if (error) throw new Error('Could not reserve room: ' + error.code)
      return true
    },
    async update(slot, changes) {
      let statement = slots().update(changes).eq('id', slot.id).eq('status', slot.status)
      statement = slot.delivery ? statement.eq('delivery', slot.delivery) : statement.is('delivery', null)
      return Boolean(await query(statement.select('id').maybeSingle()))
    },
    async loginAttempts(ip) {
      const cutoff = new Date(Date.now() - 60000).toISOString()
      await query(attempts().delete().lt('attempted_at', cutoff))
      const rows = await query(attempts().select('ip_hash').eq('ip_hash', ip).limit(5))
      return rows.length
    },
    failLogin(ip) {
      return query(attempts().insert({ ip_hash: ip }))
    },
    async createSession(token, expires) {
      await query(sessions().delete().lt('expires_at', now()))
      await query(sessions().insert({ token_hash: token, expires_at: expires }))
    },
    async validSession(token) {
      return Boolean(await query(sessions().select('token_hash').eq('token_hash', token).gt('expires_at', now()).maybeSingle()))
    },
    logout(token) {
      return query(sessions().delete().eq('token_hash', token))
    }
  }
}
