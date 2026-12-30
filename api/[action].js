import { createApi } from '../booking-api.js'
import { createStore } from '../supabase-store.js'

const { SUPABASE_URL, SUPABASE_SECRET_KEY, ADMIN_PASSWORD } = process.env
const configured = SUPABASE_URL && SUPABASE_SECRET_KEY && ADMIN_PASSWORD?.trim().length >= 12

export default configured
  ? createApi(createStore(SUPABASE_URL, SUPABASE_SECRET_KEY), ADMIN_PASSWORD)
  : function unavailable(req, res) {
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Content-Type', 'application/json')
      res.statusCode = 503
      res.end(JSON.stringify({ error: 'Online bookings are temporarily unavailable.' }))
    }
