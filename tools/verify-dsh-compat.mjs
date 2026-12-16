import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
const script = '/dsh-gptniang/widget.js'
const previousHome = process.env.DSH_HOME
const home = mkdtempSync(join(tmpdir(), 'gptniang-dsh-compat-'))
process.env.DSH_HOME = home
async function dispatch(route, peer, method = 'GET') {
  let status = 200, body
  const req = Object.assign(Readable.from([Buffer.from('{}')]), {
    url: route.path, method, headers: { host: '127.0.0.1:3080' },
  })
  const res = { writeHead(code) { status = code }, end(value) { body = value }, set statusCode(code) { status = code } }
  await route.handler(req, res, peer)
  return { status, body }
}
try {
  const { default: plugin } = await import('../lib/gptniang-index.js')
  const owner = { principal: { kind: 'owner' } }
  const modernAdmission = () => { throw new Error('不应对已准入的请求重复调用 admit') }
  for (const [connection, injectPeer, routePeer] of [
    [{}, false, false],
    [{ requestRejection: () => null }, false, false],
    [{ requestRejection: () => null, admit: modernAdmission }, true, false],
    [{ admit: modernAdmission }, true, true],
  ]) {
    const routes = [], injections = [], taps = []
    const webServer = {
      register(route) { routes.push(route); return () => {} },
      tapIndex(tap) { taps.push(tap); return () => {} },
    }
    const credentials = { resolve: async () => null, set: async () => {}, delete: async () => {} }
    const services = { webServer, credentials, connection }
    const ctx = {
      ...services, get: name => services[name],
      on(evt, cb) { if (evt === 'webserver/index-inject') injections.push(cb); return () => {} },
      effect() {}, inject(_deps, cb) { cb(ctx) },
    }
    plugin.apply(ctx)
    assert.equal(routes.length, 23)
    assert.equal(injections.length, 1)
    assert.equal(taps.length, 1)
    const table = []
    const args = injectPeer ? [table, owner] : [table]
    injections[0](...args)
    injections[0](...args)
    assert.equal(table.length, 1)
    assert.equal(table[0].kind, 'script')
    assert.ok(table[0].text.includes(script))
    const html = taps[0]('<html><body></body></html>')
    assert.ok(html.includes(script))
    assert.equal(taps[0](html), html)
    const route = routes.find(entry => entry.path === script)
    assert.equal(route.auth, routePeer ? 'required' : undefined)
    const response = await dispatch(route, routePeer ? owner : undefined)
    assert.equal(response.status, 200)
    assert.ok(response.body?.length)
    if (routePeer) {
      const viewer = { principal: { kind: 'share-viewer' } }
      assert.ok(routes.every(entry => entry.auth === 'required'))
      assert.equal((await dispatch(route, viewer)).status, 200)
      const settings = routes.find(entry => entry.path === '/dsh-gptniang/size.json')
      assert.equal((await dispatch(settings, undefined, 'POST')).status, 403)
      assert.equal((await dispatch(settings, viewer, 'POST')).status, 403)
      assert.equal((await dispatch(settings, owner, 'POST')).status, 400)
    }
  }
  console.log('✓ 旧版、过渡版、新版宿主契约夹具通过（不是实机测试）')
} finally {
  if (previousHome === undefined) delete process.env.DSH_HOME
  else process.env.DSH_HOME = previousHome
  rmSync(home, { recursive: true, force: true })
}
