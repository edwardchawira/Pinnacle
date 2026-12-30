import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join } from 'node:path'
import { createApi } from './booking-api.js'

const database = process.env.SUPABASE_URL || process.env.SUPABASE_SECRET_KEY
  ? { store: (await import('./supabase-store.js')).createStore(process.env.SUPABASE_URL, process.env.SUPABASE_SECRET_KEY) }
  : await import('./local-store.js')
const handleApi = createApi(database.store, process.env.ADMIN_PASSWORD || database.password)

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }
const server = createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Cache-Control', 'no-store')
  try {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname.startsWith('/api/')) {
      return handleApi(req, res)
    }
    const path = url.pathname === '/' ? '/index.html' : url.pathname === '/admin' ? '/admin.html' : url.pathname
    const upload = database.uploads && path.match(/^\/uploads\/([\w-]+\.(?:jpeg|png|webp))$/)?.[1]
    if (!upload && !['GET', 'HEAD'].includes(req.method) || !upload && !/^\/(?:assets\/)?[a-z0-9-]+\.(?:html|css|js|jpeg|png|webp)$/.test(path)) {
      res.writeHead(404).end()
      return
    }
    const content = await readFile(upload ? join(database.uploads, upload) : new URL('./dist' + path, import.meta.url))
    res.setHeader('Content-Type', types[extname(path)])
    res.end(content)
  } catch (error) {
    res.statusCode = typeof error.code === 'number' ? error.code : error.code === 'ENOENT' ? 404 : error instanceof SyntaxError ? 400 : 500
    if (res.statusCode === 500) console.error(error)
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: res.statusCode === 500 ? 'Server error. Please try again.' : error.message }))
  }
})
server.listen(Number(process.env.PORT || 8000), '127.0.0.1', () => console.log('Pinnacle Studios running at http://127.0.0.1:' + server.address().port))
