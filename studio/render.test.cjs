const test = require('node:test')
const assert = require('node:assert/strict')
const server = require('./render.cjs')

test('only accepts bounded, form-encoded submissions from Arvista', async t => {
  const origin = 'https://arvista-web-studio.vercel.app'
  const app = server((req, res) => {
    if (req.method === 'GET') return res.json({ready:true})
    assert.equal('https://' + req.headers.host, origin)
    assert.equal(req.body.name, 'Test & Co')
    res.status(201).json({id:'test'})
  })
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve))
  t.after(() => app.close())
  const base = 'http://127.0.0.1:' + app.address().port
  const url = base + '/api/leads'
  const post = (body, from = origin) => fetch(url,{method:'POST',headers:{origin:from},body})
  assert.equal((await fetch(base+'/healthz')).status,200)
  assert.equal((await fetch(base+'/.env')).status,404)
  assert.deepEqual(await (await fetch(url)).json(),{ready:true})
  const form = new URLSearchParams({name:'Test & Co'})
  assert.equal((await post(form,'https://example.org')).status,403)
  assert.equal((await post('text')).status,415)
  assert.equal((await post(new URLSearchParams({name:'x'.repeat(15000)}))).status,413)
  const ok = await post(form)
  assert.equal(ok.status,201)
  assert.equal(ok.headers.get('access-control-allow-origin'),origin)
})
