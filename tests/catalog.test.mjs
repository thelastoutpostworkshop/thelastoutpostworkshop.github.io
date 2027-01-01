import assert from 'node:assert/strict'
import { test } from 'node:test'
import { loadCatalog, parseCatalog } from '../src/firmwareCatalog.ts'
import { boardImages } from '../src/boardImages.ts'
import { boardOptions, filterFirmware } from '../src/firmwareFilters.ts'
import { firmwarePath, pageAt } from '../src/pages.ts'

function project(id = 'demo', version = '1.0.0', channel = 'stable') {
  const base = '/firmware-releases/firmware/' + id + '/' + version + '/'
  const variants = ['capacitive', 'resistive'].map((key, i) => ({
    id: key, label: 'Display ' + key, buildId: key, identifyBy: 'Check for ' + key + ' touch.',
    board: { id: 'same-family', name: 'Display', chip: 'ESP32-S3', flashBytes: 4194304, psram: 'OPI',
      display: 'NV3041A', touch: i ? 'XPT2046' : 'GT911', details: { Panel: 'IPS' } }
  }))
  variants[0].buyLinks = { aliexpress: 'https://s.click.aliexpress.com/e/_example?ref=1' }
  variants[0].photo = base + 'hardware/capacitive.png'
  const builds = variants.map(({ id }) => ({
    id,
    parts: ['bootloader', 'partitions', 'boot_app0', 'app'].map((file, index) => ({
      path: base + 'builds/' + id + '/' + file + '.bin', size: 1024,
      offset: [0, 32768, 57344, 65536][index], sha256: 'f'.repeat(64)
    }))
  })).reverse()
  return {
    id, name: 'Demo', version, channel, category: 'Games', description: 'Test project',
    preview: base + 'preview.png', previewGif: base + 'preview.gif', releaseNotes: ['First release'],
    sourceUrl: 'https://github.com/example/demo',
    releaseUrl: 'https://github.com/thelastoutpostworkshop/firmware-releases/releases/tag/' + id + '-v' + version,
    preferredVariantId: 'capacitive', variants, builds
  }
}

const catalog = (...releases) => ({ schemaVersion: 2, releases })

test('filters by hardware model across titles without changing the installer choices', () => {
  const [both, single] = parseCatalog(catalog(project(), project('another')))
  const [cap, res] = both.choices
  cap.hardware.model = 'Display-C'
  res.hardware.model = 'Display-R'
  single.choices = [single.choices[0]]
  single.choices[0].hardware.model = 'Display-C'
  single.choices[0].board.name = 'Different variant label'
  single.choices[0].board.id = 'another-build'
  const projects = [both, single]
  const options = boardOptions(projects)
  assert.deepEqual(options.map(([, label]) => label), ['Display-C', 'Display-R'])
  const [[capacitive], [resistive]] = options
  assert.deepEqual(filterFirmware(projects, '', ''), projects)
  assert.deepEqual(filterFirmware(projects, capacitive, 'games GT911'), projects)
  assert.deepEqual(filterFirmware(projects, resistive, 'demo'), [both])
  assert.deepEqual(filterFirmware(projects, resistive, 'GT911'), [])
  assert.deepEqual(both.choices, [cap, res])
})

test('distinguishes touch controllers when a board family has no model numbers', () => {
  const projects = parseCatalog(catalog(project(), project('other')))
  assert.deepEqual(boardOptions(projects).map(([, label]) => label), ['Display · GT911', 'Display · XPT2046'])
})

test('stable firmware URLs survive upgrades and prerelease URLs identify the exact version', () => {
  const stable = firmwarePath(project('sugar-rush'))
  assert.equal(stable, '/firmware/sugar-rush/')
  assert.equal(firmwarePath(project('sugar-rush', '2.0.0')), stable)
  assert.equal(firmwarePath(project('sugar-rush', '2.1.0-beta.1', 'beta')), stable + '2.1.0-beta.1/')
  assert.equal(firmwarePath(singleProject('0.6-rc.1', 'rc')), '/firmware/timer/0.6-rc.1/')
  for (const path of [stable, stable.slice(0, -1), stable + 'index.html']) {
    assert.equal(pageAt(path).id, 'firmware')
    assert.equal(pageAt(path).path, stable)
  }
  assert.equal(pageAt('/firmware').path, '/firmware/')
  assert.equal(pageAt('/firmware-releases/').id, 'missing')
  assert.equal(pageAt('/makertools/').id, 'tools')
  assert.equal(pageAt('/about/index.html').id, 'about')
})

test('unsafe catalog segments cannot become output paths', () => {
  for (const id of ['..', '/about', 'a/b', 'a%2fb', 'a\\b']) {
    assert.throws(() => firmwarePath(project(id)), /Invalid firmware path/)
  }
  assert.throws(() => firmwarePath(project('demo', '../other', 'rc')), /Invalid firmware path/)
})

function singleProject(version = '0.5', channel = 'stable') {
  const row = project('timer', version, channel)
  row.format = 'esp32-rom-single-image'
  for (const build of row.builds) {
    build.bootRegionBytes = 0x10000
    build.settingsSectors = [0x3fe000, 0x3ff000]
    build.parts = [{ ...build.parts.at(-1), offset: 0 }]
  }
  return row
}

test('keeps single-image metadata and version paths for each variant alongside split releases', () => {
  const [split, stable, rc, beta] = parseCatalog(catalog(project(), singleProject(),
    singleProject('0.6-rc.1', 'rc'), singleProject('0.6.1-beta.2', 'beta')))
  assert.equal(split.choices[0].release.parts.length, 4)
  for (const item of [stable, rc, beta]) {
    assert.equal(item.format, 'esp32-rom-single-image')
    for (const { release, board } of item.choices) {
      assert.equal(release.format, item.format)
      assert.equal(release.bootRegionBytes, 65536)
      assert.deepEqual(release.settingsSectors, [0x3fe000, 0x3ff000])
      assert.equal(release.parts.length, 1)
      assert.equal(release.parts[0].path, '/firmware-releases/firmware/timer/' + item.version + '/builds/' + board.id + '/app.bin')
      assert.equal(release.parts[0].offset, 0)
    }
  }
  const row = singleProject()
  for (const variant of row.variants) variant.board.chip = 'ESP32'
  for (const build of row.builds) {
    build.parts[0].offset = 0x1000
    build.settingsSectors = [0, 0x11000]
  }
  assert.equal(parseCatalog(catalog(row))[0].choices[0].release.parts[0].offset, 0x1000)
})

test('rejects ambiguous formats, mixed layouts, wrong boot offsets and unsafe reserved sectors', () => {
  assert.throws(() => parseCatalog(catalog(project('demo', '1.0'))), /version/)
  assert.throws(() => parseCatalog(catalog({ ...project(), format: 'unknown' })), /format/)
  assert.throws(() => parseCatalog(catalog({ ...project(), format: 'esp32-rom-single-image' })), /part count/)
  for (const change of [
    row => { delete row.format },
    row => { row.format = null },
    row => { row.variants[0].board.chip = 'ESP8266' },
    (_, build) => { build.parts.push(build.parts[0]) },
    (_, build) => { build.bootRegionBytes = 4097 },
    (_, build) => { build.bootRegionBytes = 0x401000 },
    (_, build) => { delete build.bootRegionBytes },
    (_, build) => { delete build.settingsSectors },
    (_, build) => { build.settingsSectors = [0x400000] },
    (_, build) => { build.settingsSectors = [0x11000, 0x11000] },
    (_, build) => { build.settingsSectors = [0x10001] },
    (_, build) => { build.settingsSectors = [0xf000] },
    (_, build) => { build.settingsSectors = [-4096] },
    (_, build) => { build.settingsSectors = ['65536'] },
    (_, build, part) => { part.offset = 4096 },
    (_, build, part) => { part.size = build.bootRegionBytes + 1 },
    ...['bootloader', 'partitions', 'boot_app0', 'merged', 'timer_flashed'].map(file =>
      (_, build, part) => { part.path = part.path.replace('app.bin', file + '.bin') })
  ]) {
    const row = singleProject('1.0.0')
    change(row, row.builds[0], row.builds[0].parts[0])
    assert.throws(() => parseCatalog(catalog(row)), /Invalid firmware catalog/, String(change))
  }
})

test('matches local board views by hardware across releases and preserves the variant photo', () => {
  const files = { './same-family/front.webp': 'front', './same-family/back.webp': 'back' }
  for (const entry of parseCatalog(catalog(project(), project('another')))) {
    const { shared } = boardImages(entry.choices, files)
    assert.deepEqual(shared, { name: 'Display', front: 'front', back: 'back' })
    assert.ok(entry.choices[0].photo.endsWith('capacitive.png'))
    assert.equal(boardImages(entry.choices, {}).shared, undefined)
  }
})

test('uses complete model pairs before family views and never shares them with a different board', () => {
  const row = project()
  row.variants[0].board.model = 'Display-C'
  const [entry] = parseCatalog(catalog(row))
  const files = {
    './same-family/front.webp': 'front', './same-family/back.webp': 'back',
    './same-family/display-c/front.webp': 'front-c'
  }
  assert.equal(boardImages(entry.choices, files).shared.front, 'front')
  files['./same-family/display-c/back.webp'] = 'back-c'
  const { shared, variants } = boardImages(entry.choices, files)
  assert.equal(shared, undefined)
  assert.deepEqual(variants[0], { name: 'Display-C', front: 'front-c', back: 'back-c' })
  assert.equal(variants[1].front, 'front')
  entry.choices[1].hardware.id = 'unrelated'
  const mixed = boardImages(entry.choices, files)
  assert.equal(mixed.shared, undefined)
  assert.equal(mixed.variants[1], undefined)
})

test('matches variants by build ID within each project and version, never by array position', () => {
  const data = [project(), project('demo', '1.1.0-rc.1', 'rc'), project('other')]
  const projects = parseCatalog(catalog(...data))
  assert.deepEqual(projects.map(item => item.channel), ['stable', 'rc', 'stable'])
  for (const [index, entry] of projects.entries()) {
    const [cap, res] = entry.choices
    assert.equal(entry.preferredVariantId, cap.board.id)
    assert.equal(cap.hardware.touch, 'GT911')
    assert.equal(cap.hardware.details.Panel, 'IPS')
    assert.equal(cap.board.flashBytes, 4194304)
    assert.equal(cap.release, cap.board.releases[0])
    assert.deepEqual(cap.release.parts, data[index].builds[1].parts)
    assert.deepEqual(res.release.parts, data[index].builds[0].parts)
    assert.equal(cap.shops[0].url, data[index].variants[0].buyLinks.aliexpress)
    assert.deepEqual(res.shops, [])
    assert.equal(entry.previewGif, data[index].previewGif)
    assert.equal(entry.releaseUrl, data[index].releaseUrl)
  }
})

test('rejects ambiguous boards, incorrect versions, cross-build assets and invalid flash metadata', () => {
  for (const change of [
    p => { p.channel = 'beta' },
    p => { p.preferredVariantId = 'other' },
    p => { p.variants[0].buildId = 'resistive' },
    p => { p.variants[0].board.chip = 'other' },
    p => { p.builds[0].id = 'capacitive' },
    p => { p.builds[0].parts[0].path = p.builds[1].parts[0].path },
    p => { p.builds[0].parts[0].path = p.builds[0].parts[0].path.replace('1.0.0', '2.0.0') },
    p => { p.builds[0].parts[0].sha256 = 'xxx' },
    p => { p.builds[0].parts[0].size = 32769 },
    p => { p.builds[0].parts[1].offset = 32769 },
    p => { p.builds[0].parts.pop() },
    p => { p.preview = 'https://example.org/preview.png' },
    p => { p.variants[0].photo = '/firmware-releases/other.png' }
  ]) {
    const row = project()
    change(row)
    assert.throws(() => parseCatalog(catalog(row)), /Invalid firmware catalog/, String(change))
  }
  assert.throws(() => parseCatalog(catalog(project(), project())), /duplicate release/)
  assert.throws(() => parseCatalog({ schemaVersion: 1, releases: [] }), /unsupported format/)
})

test('omits unsafe external links and allows projects without a recommendation or GIF', () => {
  const row = project()
  delete row.preferredVariantId
  delete row.previewGif
  row.sourceUrl = 'https://github.com.example.org/name/repo'
  row.releaseUrl = 'javascript:alert(1)'
  row.variants[0].buyLinks.aliexpress = 'https://aliexpress.com@other.example.org/test'
  const [entry] = parseCatalog(catalog(row))
  assert.equal(entry.preferredVariantId, undefined)
  assert.equal(entry.previewGif, undefined)
  assert.equal(entry.sourceUrl, undefined)
  assert.equal(entry.releaseUrl, undefined)
  assert.deepEqual(entry.choices[0].shops, [])
})

test('keeps the YouTube demo and its timestamp on the matching release, even without a GIF', () => {
  for (const youtubeUrl of [
    'https://www.youtube.com/watch?v=AbC_def-123&t=65s',
    'https://youtu.be/AbC_def-123?si=share&t=65',
    'https://m.youtube.com/watch?list=demo&v=AbC_def-123',
    'https://youtube.com/shorts/AbC_def-123/',
    'https://youtube.com/live/AbC_def-123',
    'https://youtube.com/embed/AbC_def-123?start=65'
  ]) {
    const row = { ...project(), youtubeUrl }
    delete row.previewGif
    const [entry, other] = parseCatalog(catalog(row, project('demo', '1.1.0-rc.1', 'rc')))
    assert.equal(entry.youtubeUrl, youtubeUrl)
    assert.equal(entry.choices.length, 2)
    assert.equal(other.youtubeUrl, undefined)
  }
})

test('ignores missing or invalid YouTube demos without hiding the GIF or board choices', () => {
  for (const youtubeUrl of [
    undefined, null, '', [], 'javascript:alert(1)', 'http://youtu.be/AbC_def-123',
    'https://youtube.com.example.org/watch?v=AbC_def-123',
    'https://example.org@youtube.com/watch?v=AbC_def-123',
    'https://youtube.com:443/watch?v=AbC_def-123',
    'https://youtube.com/watch?v=AbC_def-123&v=',
    'https://youtube.com/@channel', 'https://youtube.com/playlist?list=demo',
    'https://youtu.be/short', 'https://youtu.be/AbC_def-123?x=bad value'
  ]) {
    const row = { ...project(), youtubeUrl }
    const [entry] = parseCatalog(catalog(row))
    assert.equal(entry.youtubeUrl, undefined)
    assert.equal(entry.previewGif, row.previewGif)
    assert.equal(entry.choices.length, 2)
  }
})

test('loads the same-origin catalog and distinguishes an empty list from a failed request', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => Response.json(catalog()))
  assert.deepEqual(await loadCatalog(), [])
  assert.deepEqual(request.mock.calls[0].arguments, [
    '/firmware-releases/catalog.json', { mode: 'same-origin', redirect: 'error', cache: 'no-cache' }
  ])
  request.mock.mockImplementation(async () => new Response(null, { status: 404 }))
  await assert.rejects(loadCatalog, /404/)
})
