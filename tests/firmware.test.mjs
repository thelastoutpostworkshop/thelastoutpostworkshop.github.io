import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mock, test } from 'node:test'

mock.module('tasmota-webserial-esptool', {
  namedExports: { CHIP_FAMILY_ESP32: 50, connectWithPort: async port => port }
})
const { uploadFirmware } = await import('../src/firmware.ts')

function setup(t) {
  const bytes = new Uint8Array(4097)
  const sha256 = createHash('sha256').update(bytes).digest('hex')
  const download = t.mock.method(globalThis, 'fetch', async () => new Response(bytes))
  const parts = [
    { path: '/firmware/demo/app.bin', offset: 0x10000, sha256 },
    { path: '/firmware/demo/boot.bin', offset: 0x1000, sha256 }
  ]
  const release = { name: 'Demo', version: '1.0', parts }
  const board = { id: 'demo', name: 'Test board', chip: 'ESP32', releases: [release] }
  const calls = []
  const stub = {
    flashSize: '4MB',
    async flashData(data, report, offset, compress) {
      assert.deepEqual(new Uint8Array(data), bytes)
      assert.equal(compress, true)
      calls.push(offset)
      report(4100, 4100)
    },
    async hardReset(bootloader) { calls.push(bootloader ? 'bootloader' : 'restart') },
    async disconnect() { calls.push('disconnect') }
  }
  const port = {
    ...stub,
    chipFamily: 50,
    async initialize() { calls.push('init') },
    async runStub() {
      calls.push('stub')
      return stub
    }
  }
  const progress = []
  const upload = () => uploadFirmware(port, board, release, (_, percent) => progress.push(percent))
  return { board, parts, download, port, stub, calls, progress, upload }
}

test('writes checked images in offset order, restarts and disconnects', async t => {
  const { upload, calls, progress, download } = setup(t)
  await upload()
  assert.equal(download.mock.callCount(), 2)
  assert.deepEqual(calls, ['init', 'stub', 0x1000, 0x10000, 'restart', 'disconnect'])
  assert.equal(progress[0], 0)
  assert.equal(progress.at(-1), 100)
  assert.deepEqual(progress, [...progress].sort((a, b) => a - b))
})

test('rejects a release outside the selected board’s catalog', async t => {
  const { board, download, upload } = setup(t)
  board.releases = []
  await assert.rejects(upload, /available Workshop release/)
  assert.equal(download.mock.callCount(), 0)
})

test('rejects unsafe paths, overlap, unaligned offsets and bad checksums before connecting', async t => {
  const { upload, parts, calls } = setup(t)
  const app = parts[0]
  for (const [change, error] of [
    [{ path: '/firmware/../other.bin' }, /path/],
    [{ path: 'https://other.invalid/firmware/app.bin' }, /path/],
    [{ offset: 0x2000 }, /overlapping/],
    [{ offset: 0x3010 }, /invalid offsets/],
    [{ sha256: '0'.repeat(64) }, /integrity/]
  ]) {
    parts[0] = { ...app, ...change }
    await assert.rejects(upload, error)
  }
  assert.deepEqual(calls, [])
})

test('restores the original firmware on chip or capacity mismatch', async t => {
  const { upload, calls, port, stub } = setup(t)
  port.chipFamily = 12883
  await assert.rejects(upload, /requires ESP32/)
  assert.deepEqual(calls, ['init', 'restart', 'disconnect'])
  port.chipFamily = 50
  stub.flashSize = '64KB'
  await assert.rejects(upload, /capacity/)
  assert.deepEqual(calls.slice(3), ['init', 'stub', 'restart', 'disconnect'])
})

test('disconnects without starting partially written firmware', async t => {
  const { upload, calls, stub, progress } = setup(t)
  stub.flashData = async () => { throw new Error('Unplugged') }
  await assert.rejects(upload, /Unplugged/)
  assert.deepEqual(calls, ['init', 'stub', 'disconnect'])
  assert.ok(!progress.includes(100))
})
