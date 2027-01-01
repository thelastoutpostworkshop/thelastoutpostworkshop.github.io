import type { Board, FirmwareRelease } from './firmware'
import { supportedChips } from './firmwareChips.ts'
import { romFormat, romLayout } from './romImage.ts'

interface BoardChoice {
  board: Board
  release: FirmwareRelease
  shops: { label: string; url: string }[]
}

interface ProjectRelease {
  name: string
  version: string
  description?: string
  sourceUrl?: string
  preferredVariantId?: string
  choices: BoardChoice[]
}

export interface CatalogChoice extends BoardChoice {
  photo?: string
  hardware: {
    id: string
    name: string
    chip: Board['chip']
    flashBytes: number
    display: string
    touch: string
    psram: string
    psramBytes?: number
    model?: string
    revision?: string
    touchType?: string
    details?: Record<string, string>
  }
}

export interface CatalogProject extends ProjectRelease {
  id: string
  format?: typeof romFormat
  channel: 'stable' | 'beta' | 'rc'
  category: string
  description: string
  summary?: string
  upgradeNotes?: string
  preview: string
  previewGif?: string
  youtubeUrl?: string
  releaseUrl?: string
  releaseNotes: string[]
  choices: CatalogChoice[]
}

const stores = {
  amazon: {
    name: 'Amazon',
    host: /^(?:(?:www\.)?amazon\.(?:com|ca|com\.mx|com\.br|co\.uk|ie|de|fr|it|es|nl|com\.be|pl|se|com\.tr|co\.jp|in|com\.au|sg|ae|sa|eg|co\.za)|amzn\.(?:to|eu|asia|in)|a\.co)$/
  },
  aliexpress: { name: 'AliExpress', host: /^(?:[a-z0-9-]+\.)*aliexpress\.(?:com|us)$/ }
}

function boardShops(links: FirmwareRelease['buyLinks']) {
  const shops: BoardChoice['shops'] = []
  for (const key of ['amazon', 'aliexpress'] as const) {
    const url = links?.[key]
    if (typeof url !== 'string' || /[\s\\<>"']/.test(url) || !URL.canParse(url)) continue
    const parsed = new URL(url)
    if (parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.port
        && stores[key].host.test(parsed.hostname) && parsed.pathname.length > 1) {
      shops.push({ label: stores[key].name, url })
    }
  }
  return shops
}

function githubProject(url: unknown) {
  return typeof url === 'string' && /^https:\/\/github\.com\/[\w-]+\/[\w-][\w.-]*\/?$/.test(url) ? url : undefined
}

// Match the release skill's video formats. Keep timestamps and other share parameters intact.
function youtubeVideo(url: unknown) {
  if (typeof url !== 'string' || /[\s\\<>"'\p{C}]/u.test(url)) return
  const match = /^https:\/\/(?:www\.)?((?:m\.)?youtube\.com|youtu\.be)(\/[^?#]*)/i.exec(url)
  if (!match?.[1] || !match[2]) return
  const path = match[2].replace(/\/$/, '')
  if (match[1].toLowerCase() === 'youtu.be') return /^\/[\w-]{11}$/.test(path) ? url : undefined
  if (path === '/watch') {
    const ids = new URL(url).searchParams.getAll('v')
    return ids.length === 1 && /^[\w-]{11}$/.test(ids[0] ?? '') ? url : undefined
  }
  return /^\/(?:shorts|live|embed)\/[\w-]{11}$/.test(path) ? url : undefined
}

// Keep the original objects so uploadFirmware can verify the exact board/release pairing.
export function groupReleases(boards: Board[]): ProjectRelease[] {
  const projects = new Map<string, ProjectRelease>()
  for (const board of boards) {
    for (const release of board.releases) {
      if (!release.parts.length) continue
      const { projectId, name, version, description, preferredVariantId } = release
      const sourceUrl = githubProject(release.sourceUrl)
      const key = JSON.stringify([projectId, sourceUrl, name, version])
      let project = projects.get(key)
      if (!project) {
        project = { name, version, description, sourceUrl, preferredVariantId, choices: [] }
        projects.set(key, project)
      }
      project.choices.push({ board, release, shops: boardShops(release.buyLinks) })
    }
  }
  return [...projects.values()]
}

function check(valid: unknown, field: string): asserts valid {
  if (!valid) throw new Error('Invalid firmware catalog: ' + field)
}

function record(value: unknown): Record<string, unknown> {
  check(value && typeof value === 'object' && !Array.isArray(value), 'expected an object')
  return value as Record<string, unknown>
}

function text(value: unknown): string {
  check(typeof value === 'string' && value.trim(), 'expected text')
  return value
}

function optionalText(value: unknown) {
  return value === undefined ? undefined : text(value)
}

function slug(value: unknown) {
  check(typeof value === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value), 'invalid ID')
  return value
}

function hardware(data: unknown): CatalogChoice['hardware'] {
  const { id, name, chip, flashBytes, display, touch, psram, psramBytes, model, revision, touchType, details } = record(data)
  const family = supportedChips.find(value => value === chip)
  check(family, 'unsupported chip')
  check(typeof flashBytes === 'number' && Number.isSafeInteger(flashBytes) && flashBytes >= 2 ** 20 &&
    flashBytes <= 128 * 2 ** 20 && (flashBytes & (flashBytes - 1)) === 0, 'flash capacity')
  check(psramBytes === undefined || (typeof psramBytes === 'number' && Number.isSafeInteger(psramBytes) && psramBytes >= 0), 'PSRAM')
  return {
    id: slug(id), name: text(name), chip: family, flashBytes, display: text(display), touch: text(touch),
    psram: text(psram), psramBytes, model: optionalText(model), revision: optionalText(revision), touchType: optionalText(touchType),
    details: details === undefined ? undefined : Object.fromEntries(Object.entries(record(details)).map(([k, v]) => [k, text(v)]))
  }
}

function firmwareParts(data: unknown, prefix: string, flashBytes: number, single: boolean) {
  check(Array.isArray(data) && data.length === (single ? 1 : 4), 'wrong firmware part count')
  const names = new Set<string>()
  let end = 0
  // The generator emits parts in flash order. Check the whole layout before offering an upload.
  const parts = data.map(item => {
    const { path, size, offset, sha256 } = record(item)
    check(typeof path === 'string' && path.startsWith(prefix), 'firmware folder')
    const file = path.slice(prefix.length)
    check(/^\w[\w-]*\.bin$/.test(file) && !names.has(file), 'firmware filename')
    names.add(file)
    check(typeof offset === 'number' && Number.isSafeInteger(offset) && offset >= end && offset % 4096 === 0, 'offset')
    check(typeof size === 'number' && Number.isSafeInteger(size) && size > 0 && offset + size <= flashBytes, 'size')
    check(typeof sha256 === 'string' && /^[a-f0-9]{64}$/.test(sha256), 'SHA-256 digest')
    end = offset + size
    return { path, offset, size, sha256 }
  })
  if (!single) {
    check(['bootloader.bin', 'partitions.bin', 'boot_app0.bin'].every(name => names.has(name)), 'missing system image')
  }
  return parts
}

function parseProject(data: unknown): CatalogProject {
  const raw = record(data)
  const { channel, variants, builds, preview, previewGif, releaseNotes, releaseUrl, format } = raw
  check(format === undefined || format === romFormat, 'unsupported release format')
  const id = slug(raw['id'])
  const name = text(raw['name'])
  const description = text(raw['description'])
  const version = text(raw['version'])
  const match = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(\.(?:0|[1-9]\d*))?(?:-(beta|rc)\.[1-9]\d*)?$/.exec(version)
  check(match && (match[1] || format === romFormat) && (channel === 'stable' || channel === 'beta' || channel === 'rc') &&
    channel === (match[2] ?? 'stable'), 'version or channel')
  const folder = '/firmware-releases/firmware/' + id + '/' + version + '/'
  check(preview === folder + 'preview.png' && (previewGif === undefined || previewGif === folder + 'preview.gif'), 'preview path')
  check(Array.isArray(releaseNotes), 'release notes')
  check(Array.isArray(variants) && variants.length && Array.isArray(builds), 'boards or builds')
  const sourceUrl = githubProject(raw['sourceUrl'])
  const preferredVariantId = optionalText(raw['preferredVariantId'])
  const buildsById = new Map<string, Record<string, unknown>>()
  for (const item of builds) {
    const build = record(item)
    const key = slug(build['id'])
    check(!buildsById.has(key), 'duplicate build')
    buildsById.set(key, build)
  }
  const choices = variants.map((item): CatalogChoice => {
    const { id: variantId, buildId, label, identifyBy, photo, buyLinks, board: hardwareInfo } = record(item)
    const key = slug(variantId)
    const build = buildsById.get(key)
    check(key === buildId && build, 'unmatched or duplicate board')
    check(photo === undefined || photo === folder + 'hardware/' + key + '.png', 'board photo path')
    const spec = hardware(hardwareInfo)
    const parts = firmwareParts(build['parts'], folder + 'builds/' + key + '/', spec.flashBytes, format === romFormat)
    buildsById.delete(key)
    const release: FirmwareRelease = { projectId: id, name, version, description, sourceUrl, preferredVariantId,
      identifyBy: text(identifyBy), parts, format }
    const { bootRegionBytes, settingsSectors } = build
    if (format === romFormat) {
      const layout = romLayout(spec, parts, bootRegionBytes, settingsSectors)
      check(layout, 'invalid single-image boot layout')
      Object.assign(release, layout)
    } else {
      check(bootRegionBytes === undefined && settingsSectors === undefined, 'unexpected boot image settings')
    }
    const board = { id: key, name: text(label), chip: spec.chip, flashBytes: spec.flashBytes, releases: [release] }
    const shops = boardShops(buyLinks === undefined ? undefined : record(buyLinks))
    return { board, release, shops, photo, hardware: spec }
  })
  check(!buildsById.size, 'unassigned build')
  check(!preferredVariantId || choices.some(c => c.board.id === preferredVariantId), 'unknown preferred board')
  const tagUrl = 'https://github.com/thelastoutpostworkshop/firmware-releases/releases/tag/' + id + '-v' + version
  return {
    id, name, channel, version, format, description, sourceUrl, preferredVariantId, preview, previewGif, choices,
    youtubeUrl: youtubeVideo(raw['youtubeUrl']),
    category: text(raw['category']), summary: optionalText(raw['summary']), upgradeNotes: optionalText(raw['upgradeNotes']),
    releaseNotes: releaseNotes.map(text), releaseUrl: releaseUrl === tagUrl ? tagUrl : undefined
  }
}

export function parseCatalog(data: unknown): CatalogProject[] {
  const { schemaVersion, releases } = record(data)
  check(schemaVersion === 2 && Array.isArray(releases), 'unsupported format')
  const projects = releases.map(parseProject)
  const tags = new Set(projects.map(p => p.id + '-v' + p.version))
  check(tags.size === projects.length, 'duplicate release')
  return projects
}

export async function loadCatalog(): Promise<CatalogProject[]> {
  const response = await fetch('/firmware-releases/catalog.json', {
    mode: 'same-origin', redirect: 'error', cache: 'no-cache'
  })
  if (!response.ok) throw new Error('Firmware catalog unavailable (HTTP ' + response.status + ').')
  return parseCatalog(await response.json())
}
