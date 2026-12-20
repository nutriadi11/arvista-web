const { MongoClient } = require('mongodb')
const { randomUUID } = require('node:crypto')

let connecting
async function leads() {
  if (!connecting) {
    const uri = process.env.MONGODB_URI?.trim()
    if (!uri || /<[^>]+>/.test(uri)) throw new Error('configuration')
    const client = new MongoClient(uri, {
      maxPoolSize: 5, maxIdleTimeMS: 60000, serverSelectionTimeoutMS: 5000,
      connectTimeoutMS: 4000, socketTimeoutMS: 8000
    })
    connecting = client.connect().catch(async error => {
      connecting = undefined
      await client.close()
      throw error
    })
  }
  return (await connecting).db('arvista_web').collection('leads')
}

function report(error) {
  // Never log driver messages, request bodies or credentials.
  const category = error.message === 'configuration' ? 'configuration'
    : error.code === 18 || error.code === 8000 ? 'authentication'
    : error.code === 13 ? 'permissions'
    : error.name === 'MongoServerSelectionError' ? 'unreachable'
    : error.name === 'MongoParseError' ? 'uri-format'
    : ['ENOTFOUND','ECONNREFUSED','ETIMEOUT','ESERVFAIL'].includes(error.code) ? 'dns'
    : 'driver'
  console.error('Atlas check:', category)
}

async function originalService(body, res) {
  const origin = 'https://arvista-web-studio.navycat2.chatgpt.site'
  try {
    const response = await fetch(origin + '/api/leads', {
      method: 'POST', headers: { origin }, body, redirect: 'error', signal: AbortSignal.timeout(8000)
    })
    if (response.ok) {
      const { id } = await response.json()
      if (id) return res.status(201).json({ id })
    }
  } catch {}
  return res.status(503).json({ error: 'Please email the studio directly.' })
}

let check, expires = 0
module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'GET') {
    if (!check || Date.now() > expires) {
      expires = Date.now() + 30000
      check = leads().then(collection => collection.findOne(
        { _id: 'readiness' }, { projection: { _id: 1 }, maxTimeMS: 2000 }
      )).then(() => true).catch(error => { report(error); return false })
    }
    return res.status(await check ? 200 : 503).json({ ready: await check })
  }
  if (req.method !== 'POST') return res.status(405).end()
  if (req.headers.origin !== 'https://' + req.headers.host) return res.status(403).end()
  if (req.headers['content-type']?.split(';')[0] !== 'application/x-www-form-urlencoded') return res.status(415).end()
  const body = new URLSearchParams()
  for (const key of ['name','email','company','brief','package','nickname']) {
    body.set(key, typeof req.body?.[key] === 'string' ? req.body[key].trim() : '')
  }
  if (body.toString().length > 14000) return res.status(413).end()
  const { name, email, company, brief, nickname } = Object.fromEntries(body)
  if (nickname || !name || name.length > 100 || !company || company.length > 140 ||
      !brief || brief.length > 1500 || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: 'Invalid enquiry' })
  }
  const selected = body.get('package')
  const plan = ['Agency Build','Custom Launch','Business Website'].includes(selected) ? selected : ''
  let collection
  try {
    collection = await leads()
  } catch (error) {
    report(error)
    return originalService(body, res)
  }
  const id = randomUUID()
  try {
    const result = await collection.insertOne({
      _id: id, created_at: new Date(), name, email, company, brief, package: plan
    }, { writeConcern: { w: 'majority' } })
    if (result.acknowledged) return res.status(201).json({ id })
  } catch (error) {
    report(error)
    if (error.code === 13 || error.name === 'MongoServerSelectionError') return originalService(body, res)
  }
  return res.status(503).json({ error: 'Please email the studio directly.' })
}
