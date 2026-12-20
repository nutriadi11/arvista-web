const { createServer } = require('node:http')
const origin = 'https://arvista-web-studio.vercel.app'

// Reuse the studio handler's validation, database pool and response format.
function server(handler) {
  return createServer({ requestTimeout: 15000 }, async (req, res) => {
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.status = code => { res.statusCode = code; return res }
    res.json = value => {
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify(value))
    }
    if (req.url === '/healthz' && req.method === 'GET') return res.status(200).end('ok')
    if (req.url !== '/api/leads') return res.status(404).end()
    if (req.headers.origin === origin) res.setHeader('Access-Control-Allow-Origin', origin)
    if (!['GET','POST'].includes(req.method)) return res.status(405).end()
    try {
      let body
      if (req.method === 'POST') {
        if (req.headers.origin !== origin) return res.status(403).end()
        if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') {
          return res.status(415).end()
        }
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 14000) return res.status(413).end()
          chunks.push(chunk)
        }
        body = Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString()))
      }
      // The handler expects the frontend host, never a caller-provided Host.
      await handler({ method: req.method, headers: { ...req.headers, host: new URL(origin).host }, body }, res)
    } catch {
      if (!res.headersSent) res.status(503).json({error:'Service unavailable'})
      else res.end()
    }
  })
}
module.exports = server
if (require.main === module) {
  server(require('./api/leads.js')).listen(Number(process.env.PORT || 10000), '0.0.0.0')
}
