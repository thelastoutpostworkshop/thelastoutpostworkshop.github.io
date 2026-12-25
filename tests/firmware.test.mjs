import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { mock, test } from 'node:test'

mock.module('tasmota-webserial-esptool', {
  namedExports: { CHIP_FAMILY_ESP32: 50, CHIP_FAMILY_ESP32S3: 12883, connectWithPort: async (port, logger) => {
    port.logger = logger
    return port
  } }
})
const { uploadFirmware } = await import('../src/firmware.ts')
const { groupReleases, parseCatalog } = await import('../src/firmwareCatalog.ts')
const { uploadFailure } = await import('../src/uploadReport.ts')

test('shows stores per physical board and a preferred board per project, independent of availability', () => {
  const parts = [{ path: '/firmware/example.bin', offset: 0, sha256: 'a'.repeat(64) }]
  const sourceUrl = 'https://github.com/example/sample'
  const sample = { projectId: 'sample', sourceUrl, name: 'Demo', version: '1.0', parts, preferredVariantId: 'b' }
  const other = { ...sample, projectId: 'other', preferredVariantId: 'a' }
  const amazon = 'https://www.amazon.ca/dp/EXAMPLE?tag=fixture-20&ref=test'
  const aliexpress = 'https://s.click.aliexpress.com/e/_example'
  const boards = [
    { id: 'a', releases: [{ ...sample, buyLinks: { amazon, aliexpress } }, other] },
    { id: 'b', releases: [sample, { ...other, buyLinks: { amazon } }] },
    { id: 'c', releases: [{ ...sample, parts: [] }] }
  ]
  const [first, second] = groupReleases(boards)
  assert.equal(first.sourceUrl, sourceUrl)
  assert.equal(first.preferredVariantId, 'b')
  assert.equal(first.choices.length, 2)
  assert.deepEqual(first.choices[0].shops.map(shop => shop.url), [amazon, aliexpress])
  assert.deepEqual(first.choices[1].shops, [])
  assert.equal(first.choices[1].board, boards[1])
  assert.equal(first.choices[1].release, sample)
  assert.equal(second.preferredVariantId, 'a')
  assert.deepEqual(second.choices[1].shops, [{ label: 'Amazon', url: amazon }])
})

test('omits unsafe or absent links and keeps legacy releases selectable', () => {
  const legacy = { name: 'Legacy', version: '1.0', parts: [{}] }
  const unsafe = { ...legacy, version: '2.0', sourceUrl: 'https://github.com.example.org/X/Y',
    buyLinks: { amazon: 'https://amazon.com@bad.example/product', aliexpress: 'javascript:alert(1)' } }
  const groups = groupReleases([{ id: 'a', releases: [legacy, unsafe] }])
  assert.equal(groups.length, 2)
  for (const group of groups) {
    assert.equal(group.sourceUrl, undefined)
    assert.equal(group.preferredVariantId, undefined)
    assert.deepEqual(group.choices[0].shops, [])
  }
})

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
  return { board, parts, download, port, stub, calls, progress, upload, size: bytes.length, sha256 }
}

function catalogChoice({ sha256, size }) {
  const base = '/firmware-releases/firmware/demo/1.0.0/'
  const filenames = ['bootloader', 'partitions', 'boot_app0', 'app']
  const parts = filenames.map((file, i) => ({
    path: base + 'builds/cap/' + file + '.bin', size, sha256, offset: [0, 0x8000, 0xe000, 0x10000][i]
  }))
  const board = { id: 'test', name: 'Test', chip: 'ESP32', flashBytes: 4194304, psram: 'None',
    display: 'TFT', touch: 'GT911' }
  const [project] = parseCatalog({ schemaVersion: 2, releases: [{
    id: 'demo', name: 'Demo', version: '1.0.0', category: 'Demo', channel: 'stable', description: 'Test',
    preview: base + 'preview.png', releaseNotes: [], builds: [{ id: 'cap', parts }],
    variants: [{ id: 'cap', buildId: 'cap', label: 'Cap', identifyBy: 'Capacitive', board }]
  }] })
  return project.choices[0]
}

test('uploads the four same-origin images bound to the selected catalog variant', async t => {
  const device = setup(t)
  const { board, release } = catalogChoice(device)
  await uploadFirmware(device.port, board, release, () => {})
  assert.deepEqual(device.download.mock.calls.map(call => call.arguments),
    release.parts.map(part => [part.path, { mode: 'same-origin', redirect: 'error' }]))
  assert.deepEqual(device.calls, ['init', 'stub', 0, 0x8000, 0xe000, 0x10000, 'restart', 'disconnect'])
})

test('refuses mixed or redirected catalog paths and mismatched declared image sizes', async t => {
  const device = setup(t)
  const { board, release } = catalogChoice(device)
  const upload = () => uploadFirmware(device.port, board, release, () => {})
  const part = release.parts.at(-1)
  const path = part.path
  for (const bad of [path.replace('/demo/', '/other/'), path.replace('/1.0.0/', '/1.1.0/'),
    path.replace('/cap/', '/res/'), path + '?redirect=1', path.replace('/cap/', '/cap/../'),
    '/firmware/demo/app.bin']) {
    part.path = bad
    await assert.rejects(upload, /path/)
  }
  assert.equal(device.download.mock.callCount(), 0)
  part.path = path
  part.size = device.size + 1
  await assert.rejects(upload, /firmware size/)
  assert.deepEqual(device.calls, [])
})

test('rejects smaller flash than the catalog board requires even when the images fit', async t => {
  const device = setup(t)
  const { board, release } = catalogChoice(device)
  device.stub.flashSize = '2MB'
  await assert.rejects(uploadFirmware(device.port, board, release, () => {}), /capacity/)
  assert.deepEqual(device.calls, ['init', 'stub', 'restart', 'disconnect'])
})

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

function trackedUpload(t) {
  const device = setup(t)
  const { port, board, progress } = device
  const context = { stage: 'prepare' }
  const run = () => uploadFirmware(port, board, board.releases[0], (_, percent) => progress.push(percent), context)
  return { ...device, context, run }
}

function nativeS3(t) {
  const device = trackedUpload(t)
  const { board, port, stub, calls } = device
  board.chip = port.chipName = 'ESP32-S3'
  port.chipFamily = 12883
  port.getInfo = () => ({ usbVendorId: 0x303a, usbProductId: 0x1001 })
  port.getSecurityInfo = async () => {
    calls.push('security')
    return { flags: 0 }
  }
  stub.IS_STUB = true
  stub.rtcWdtResetChipSpecific = async () => calls.push('watchdog')
  stub.resetToFirmwareMode = async () => calls.push('normal')
  return device
}

test('restarts ESP32-S3 USB Serial/JTAG from the active stub after all writes', async t => {
  const { calls, context, progress, run } = nativeS3(t)
  await run()
  assert.deepEqual(calls, ['init', 'security', 'stub', 0x1000, 0x10000, 'watchdog', 'disconnect'])
  assert.match(context.restartMethod, /watchdog/)
  assert.equal(progress.at(-1), 100)
})

test('keeps the standard restart outside a confirmed native S3 stub session', async t => {
  for (const change of [
    ({ port }) => { port.getInfo = () => ({ usbVendorId: 0x303a, usbProductId: 9 }) },
    ({ port }) => { port.getInfo = () => ({ usbVendorId: 0x10c4, usbProductId: 0x1001 }) },
    ({ port }) => { port.getInfo = () => { throw new Error('USB info unavailable') } },
    ({ port }) => { port.getSecurityInfo = async () => ({ flags: 4 }) },
    ({ port }) => { port.getSecurityInfo = async () => ({}) },
    ({ port }) => { port.getSecurityInfo = async () => { throw new Error('Unknown mode') } },
    ({ stub }) => { stub.IS_STUB = false },
    ({ stub }) => { delete stub.rtcWdtResetChipSpecific },
    ({ board, port }) => { board.chip = port.chipName = 'ESP32'; port.chipFamily = 50 }
  ]) {
    const device = nativeS3(t)
    change(device)
    await device.run()
    assert.deepEqual(device.calls.slice(-3), [0x10000, 'normal', 'disconnect'])
    assert.ok(!device.calls.includes('watchdog'))
    device.download.mock.restore()
  }
})

test('keeps a short status reply in the restart report without another reset or upload', async t => {
  const { port, board, stub, calls, context, run, progress } = nativeS3(t)
  stub.rtcWdtResetChipSpecific = async () => {
    calls.push('watchdog')
    throw new Error("Didn't get enough status bytes")
  }
  await assert.rejects(run, error => {
    const { report, hint } = uploadFailure(error, context, board, board.releases[0], progress.at(-1), port)
    assert.match(report, /Restart board \(99%\)/)
    assert.match(report, /Write = completed/)
    assert.match(report, /Restart method = ESP32-S3 USB Serial\/JTAG watchdog/)
    assert.match(report, /Didn't get enough status bytes/)
    assert.match(hint, /RESET or EN/)
    return true
  })
  assert.deepEqual(calls, ['init', 'security', 'stub', 0x1000, 0x10000, 'watchdog', 'disconnect'])
})

test('a short status reply during an S3 write never triggers a reset', async t => {
  const { stub, calls, context, run } = nativeS3(t)
  stub.flashData = async () => { throw new Error("Didn't get enough status bytes") }
  await assert.rejects(run, /status bytes/)
  assert.equal(context.stage, 'write')
  assert.equal(context.written, undefined)
  assert.deepEqual(calls, ['init', 'security', 'stub', 'disconnect'])
})

for (const portChanged of [true, false]) {
  test(`requests one firmware-mode restart after all writes (port changed: ${portChanged})`, async t => {
    const { stub, calls, progress, context, run } = trackedUpload(t)
    stub.resetToFirmwareMode = async clearFlag => {
      calls.push(['firmware', clearFlag])
      return portChanged
    }
    await run()
    assert.deepEqual(calls, ['init', 'stub', 0x1000, 0x10000, ['firmware', true], 'disconnect'])
    assert.equal(context.stage, 'done')
    assert.equal(progress.at(-1), 100)
  })
}

test('reports a failed restart as a completed write and still disconnects', async t => {
  const { stub, calls, progress, context, run } = trackedUpload(t)
  stub.resetToFirmwareMode = async () => { throw new Error('Reset unavailable') }
  await assert.rejects(run)
  assert.equal(context.stage, 'restart')
  assert.equal(context.written, true)
  assert.deepEqual(calls, ['init', 'stub', 0x1000, 0x10000, 'disconnect'])
  assert.ok(!progress.includes(100))
})

test('keeps the failed write and its file when disconnect also fails, without rebooting', async t => {
  const { stub, calls, progress, context, run } = trackedUpload(t)
  const writeError = new Error('Write interrupted')
  const closeError = new Error('Port gone')
  stub.flashData = async (_, report, offset) => {
    calls.push(offset)
    if (offset === 0x10000) throw writeError
    report(4097, 4097)
  }
  stub.resetToFirmwareMode = async () => calls.push('unexpected reset')
  stub.disconnect = async () => { throw closeError }
  await assert.rejects(run, error => error === writeError)
  assert.deepEqual(calls, ['init', 'stub', 0x1000, 0x10000])
  assert.deepEqual([context.stage, context.file, context.offset], ['write', 'app.bin', 0x10000])
  assert.deepEqual(context.cleanupErrors, [closeError])
  assert.ok(!context.written && !progress.includes(100))
})

test('reports a USB close failure separately after a successful restart', async t => {
  const { stub, progress, context, run } = trackedUpload(t)
  stub.disconnect = async () => { throw new Error('Could not close port') }
  await assert.rejects(run)
  assert.equal(context.stage, 'disconnect')
  assert.equal(context.written, true)
  assert.ok(!progress.includes(100))
})

test('identifies the failing download before opening the board', async t => {
  const { download, calls, progress, context, run } = trackedUpload(t)
  download.mock.mockImplementation(async () => new Response(null, { status: 404 }))
  await assert.rejects(run, /404/)
  assert.deepEqual([context.stage, context.file], ['download', 'boot.bin'])
  assert.deepEqual(calls, [])
  assert.ok(!progress.includes(100))
})

test('handles a manual-reset warning from the loader without retrying the write', async t => {
  const { port, board, stub, context, calls, run } = trackedUpload(t)
  stub.resetToFirmwareMode = async () => {
    port.logger.log('ESP32-S3 is still in download mode. Press the EN/RESET button or replug the board.')
    return false
  }
  await assert.rejects(run, error => {
    const failure = uploadFailure(error, context, board, board.releases[0], 99, port)
    assert.match(failure.title, /Firmware written/)
    assert.match(failure.hint, /RESET or EN/)
    assert.match(failure.report, /Write = completed/)
    return true
  })
  assert.deepEqual(calls, ['init', 'stub', 0x1000, 0x10000, 'disconnect'])
})

test('support report includes actionable context, causes and cleanup without copying private data', t => {
  const { board, release } = catalogChoice(setup(t))
  const port = { getInfo: () => ({ usbVendorId: 0x303a, usbProductId: 0x1001, serialNumber: 'PRIVATE' }) }
  const context = { stage: 'write', detectedChip: 'ESP32', detectedFlash: '4MB', file: 'app.bin',
    offset: 65536, cleanupErrors: [new Error('Close failed at C:\\Users\\PRIVATE\\temp')] }
  const error = new Error('Port disconnected aa:12:34:56:78:90', {
    cause: new Error('NetworkError https://example.org/?token=PRIVATE')
  })
  const { report, hint } = uploadFailure(error, context, board, release, 57, port)
  for (const part of ['Demo v1.0.0', 'Cap (cap)', '303a:1001', '4MB', '57%', 'app.bin', '0x10000',
    'Port disconnected', 'NetworkError', 'Close failed', 'possibly incomplete']) assert.ok(report.includes(part), part)
  assert.doesNotMatch(report, /PRIVATE|aa:12:34|https:|\.test\.mjs/)
  assert.match(hint, /retry the complete upload/)
})

test('support report still works after loss of the USB port', t => {
  const { board, release } = catalogChoice(setup(t))
  const port = { getInfo() { throw new Error('Gone') } }
  const { report } = uploadFailure(new DOMException('Access denied', 'SecurityError'),
    { stage: 'connect' }, board, release, 10, port)
  assert.match(report, /SecurityError/)
  assert.match(report, /Write = not started/)
  assert.doesNotMatch(report, /USB VID/)
})
