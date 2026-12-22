import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createHandler } from './handler.mjs'
import { cleanCommand, createMemoryRooms } from './remote.mjs'

const ROOM = 'abcdef123456'
const post = (path, body, origin) => new Request(`https://proxy.test${path}`, {
  method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}) },
})

test('phone commands reach the display once, newest after its cursor', async () => {
  let t = 1000
  const handle = createHandler({ remote: createMemoryRooms(), now: () => t })
  // Display's first sync: no cursor, so it starts from now and gets nothing old.
  let r = await (await handle(post(`/remote/${ROOM}/sync`, { state: { name: 'Team 1', page: 1, pages: 2 } }))).json()
  assert.deepEqual(r, { seq: 0, cmds: [], phoneAt: 0, now: 1000 })

  const view = await handle(new Request(`https://proxy.test/remote/${ROOM}`))
  assert.equal(view.headers.get('cache-control'), 'no-store')
  assert.deepEqual((await view.json()).state, { name: 'Team 1', page: 1, pages: 2 })

  t = 2000
  assert.equal((await handle(post(`/remote/${ROOM}/cmd`, { cmd: 'next' }))).status, 200)
  assert.equal((await handle(post(`/remote/${ROOM}/cmd`, { cmd: 'message', text: '  Back in\n5 min  ' }))).status, 200)
  r = await (await handle(post(`/remote/${ROOM}/sync`, { after: 0 }))).json()
  assert.deepEqual(r.cmds.map(c => [c.seq, c.cmd, c.text]), [[1, 'next', undefined], [2, 'message', 'Back in 5 min']])
  assert.equal(r.phoneAt, 2000)
  r = await (await handle(post(`/remote/${ROOM}/sync`, { after: 2 }))).json()
  assert.deepEqual(r.cmds, [])

  // Commands expire after a minute, so a display that was off doesn't replay them.
  t = 2000 + 61_000
  r = await (await handle(post(`/remote/${ROOM}/sync`, { after: 0 }))).json()
  assert.deepEqual(r.cmds, [])
})

test('the relay rejects bad rooms, commands, bodies and methods', async () => {
  const handle = createHandler({ remote: createMemoryRooms(), allowedOrigins: 'https://site.example' })
  // Not a room code: not the relay, and other paths are GET only.
  assert.equal((await handle(post('/remote/short/cmd', { cmd: 'next' }))).status, 405)
  assert.equal((await handle(post('/remote/ABCDEF123456/cmd', { cmd: 'next' }))).status, 405)
  assert.equal((await handle(post(`/remote/${ROOM}/cmd`, { cmd: 'eval', code: 'x' }))).status, 400)
  assert.equal((await handle(post(`/remote/${ROOM}/cmd`, 'not json'))).status, 400)
  assert.equal((await handle(post(`/remote/${ROOM}/cmd`, { cmd: 'message', text: 'x'.repeat(5000) }))).status, 413)
  assert.equal((await handle(new Request(`https://proxy.test/remote/${ROOM}/cmd`))).status, 405)
  assert.equal((await handle(post(`/remote/${ROOM}/cmd`, { cmd: 'next' }, 'https://evil.example'))).status, 403)
  const ok = await handle(post(`/remote/${ROOM}/cmd`, { cmd: 'next' }, 'https://site.example'))
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://site.example')
  // POST is only for the relay.
  assert.equal((await handle(post('/v2.0/2026/events', {}))).status, 405)
  // Without a relay configured the endpoints say so.
  assert.equal((await createHandler({})(post(`/remote/${ROOM}/cmd`, { cmd: 'next' }))).status, 501)
})

test('the relay rate-limits a noisy room', async () => {
  const handle = createHandler({ remote: createMemoryRooms(), now: () => 5 })
  const codes = []
  for (let i = 0; i < 65; i++) codes.push((await handle(post(`/remote/${ROOM}/cmd`, { cmd: 'next' }))).status)
  assert.equal(codes.filter(c => c === 429).length, 5)
})

test('cleanCommand only allows the remote’s commands', () => {
  assert.deepEqual(cleanCommand({ cmd: 'page', n: 2, extra: 1 }), { cmd: 'page', n: 2 })
  assert.equal(cleanCommand({ cmd: 'page', n: 9 }), null)
  assert.deepEqual(cleanCommand({ cmd: 'theme', value: 'contrast' }), { cmd: 'theme', value: 'contrast' })
  assert.equal(cleanCommand({ cmd: 'theme', value: 'neon' }), null)
  assert.deepEqual(cleanCommand({ cmd: 'rotate', on: false }), { cmd: 'rotate', on: false })
  assert.deepEqual(cleanCommand({ cmd: 'message', text: '   ' }), { cmd: 'clear' })
  assert.equal(cleanCommand(null), null)
})

test('video commands from the phone are checked', () => {
  assert.deepEqual(cleanCommand({ cmd: 'video', action: 'play', value: 3 }), { cmd: 'video', action: 'play' })
  assert.deepEqual(cleanCommand({ cmd: 'video', action: 'volume', value: 42.4 }), { cmd: 'video', action: 'volume', value: 42 })
  assert.equal(cleanCommand({ cmd: 'video', action: 'volume', value: 400 }), null)
  assert.equal(cleanCommand({ cmd: 'video', action: 'seek' }), null)
})
