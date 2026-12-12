import { expect, mock, test } from 'bun:test'

const disk = new Map<string, unknown>()
let fail = false
mock.module('idb-keyval', () => ({
  get: async (key: string) => disk.get(key),
  keys: async () => [...disk.keys()],
  set: async (key: string, value: unknown) => { if (fail) throw new Error('storage full'); disk.set(key, structuredClone(value)) },
}))

const { discard, enqueue, drain, initOutbox, putBack, rejected, syncState, waiting } = await import('./store')

test('outbox persists rejected writes and continues with later writes', async () => {
  await initOutbox()
  await Promise.all([enqueue('POST', '/a', { note: 'keep' }), enqueue('POST', '/b', {})])
  await drain(async it => it.path === '/a' ? { failed: '422: invalid' } : 'ok')
  expect(disk.get('outbox')).toMatchObject([{ path: '/a', body: { note: 'keep' }, failed: '422: invalid' }])
  expect(syncState()).toMatchObject({ queued: 1, failed: 1 })
})

test('a rejected save waits for nothing, and can be discarded and put back while another one is on its way', async () => {
  expect(waiting()).toBe(0)
  const [bad] = await rejected(), sent: string[] = []
  await enqueue('POST', '/d', {}); await enqueue('POST', '/e', {})
  await drain(async it => { sent.push(it.path); if (it.path === '/d') expect(await discard([bad.id])).toMatchObject([{ path: '/a' }]); return 'ok' })
  expect(sent).toEqual(['/d', '/e']); expect(disk.get('outbox')).toEqual([])
  await putBack([bad]); expect(disk.get('outbox')).toMatchObject([{ path: '/a', failed: '422: invalid' }])
  expect(await discard(['other'])).toEqual([]); expect(syncState()).toMatchObject({ queued: 1, failed: 1 })
})

test('outbox reports a failed durable write', async () => {
  fail = true
  await expect(enqueue('POST', '/c', {})).rejects.toThrow('storage full')
  fail = false
})
