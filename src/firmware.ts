/// <reference types="w3c-web-serial" />
import * as esp from 'tasmota-webserial-esptool'
import type { supportedChips } from './firmwareChips'
import type { UploadContext } from './uploadReport'
import { checkRomImage, romFormat, romLayout } from './romImage.ts'

const chipFamilies = {
  ESP8266: esp.CHIP_FAMILY_ESP8266,
  ESP32: esp.CHIP_FAMILY_ESP32,
  'ESP32-S2': esp.CHIP_FAMILY_ESP32S2,
  'ESP32-S3': esp.CHIP_FAMILY_ESP32S3,
  'ESP32-S31': esp.CHIP_FAMILY_ESP32S31,
  'ESP32-C2': esp.CHIP_FAMILY_ESP32C2,
  'ESP32-C3': esp.CHIP_FAMILY_ESP32C3,
  'ESP32-C5': esp.CHIP_FAMILY_ESP32C5,
  'ESP32-C6': esp.CHIP_FAMILY_ESP32C6,
  'ESP32-C61': esp.CHIP_FAMILY_ESP32C61,
  'ESP32-H2': esp.CHIP_FAMILY_ESP32H2,
  'ESP32-H4': esp.CHIP_FAMILY_ESP32H4,
  'ESP32-H21': esp.CHIP_FAMILY_ESP32H21,
  'ESP32-P4': esp.CHIP_FAMILY_ESP32P4
} satisfies Record<(typeof supportedChips)[number], number>

export interface FirmwareRelease {
  projectId?: string
  format?: typeof romFormat
  bootRegionBytes?: number
  settingsSectors?: number[]
  name: string
  version: string
  description?: string
  sourceUrl?: string
  preferredVariantId?: string
  identifyBy?: string
  buyLinks?: { amazon?: string; aliexpress?: string }
  parts: { path: string; offset: number; sha256: string; size?: number }[]
}

export interface Board {
  id: string
  name: string
  chip: keyof typeof chipFamilies
  flashBytes?: number
  releases: FirmwareRelease[]
}

const maxFlashBytes = 256 * 1024 ** 2
const catalogPart = /^\/firmware-releases\/firmware\/([a-z0-9-]+)\/(\d+\.\d+(?:\.\d+)?(?:-(?:beta|rc)\.\d+)?)\/builds\/([a-z0-9-]+)\/[\w-]+\.bin$/
// The release skill still stages its offline simulation under /firmware/.
const localPart = /^\/firmware\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.bin$/

async function downloadRelease(board: Board, release: FirmwareRelease, context: UploadContext) {
  const images: { file: string; offset: number; data: ArrayBuffer }[] = []
  const limit = board.flashBytes ?? maxFlashBytes
  if (!Number.isSafeInteger(limit) || limit <= 0 || limit > maxFlashBytes) {
    throw new Error('Invalid board flash capacity.')
  }
  const catalog = release.parts.some(part => part.path.startsWith('/firmware-releases/'))
  const single = release.format === romFormat
  if (single) {
    if (!romLayout(board, release.parts, release.bootRegionBytes, release.settingsSectors)) {
      throw new Error('Invalid single-image boot layout or protected settings sectors.')
    }
  } else if (release.format !== undefined || release.bootRegionBytes !== undefined ||
      release.settingsSectors !== undefined || (catalog && (release.parts.length !== 4 || !/^\d+\.\d+\.\d+/.test(release.version)))) {
    throw new Error('Invalid Workshop firmware format or layout.')
  }
  for (const { path } of release.parts) {
    if (!catalog && localPart.test(path)) continue
    const match = catalogPart.exec(path)
    if (!match || match[1] !== release.projectId || match[2] !== release.version || match[3] !== board.id) {
      throw new Error('Invalid Workshop firmware path for this board and release.')
    }
  }
  let end = 0
  // Flash erases entire 4 KiB sectors. Keep parts in distinct sectors even for short images.
  for (const { path, offset, sha256, size } of [...release.parts].sort((a, b) => a.offset - b.offset)) {
    const file = path.slice(path.lastIndexOf('/') + 1)
    context.file = file
    context.offset = offset
    if (!Number.isSafeInteger(offset) || offset % 4096 !== 0 || offset < end || offset >= limit) {
      throw new Error('The firmware layout contains overlapping or invalid offsets.')
    }

    const response = await fetch(path, { mode: 'same-origin', redirect: 'error' }).catch(cause => {
      throw new Error(`Could not download ${path}. Check your connection and try again.`, { cause })
    })
    if (!response.ok) throw new Error(`Could not download ${path} (HTTP ${response.status}).`)
    const data = await response.arrayBuffer()
    end = offset + data.byteLength
    if (data.byteLength === 0 || end > limit || (size !== undefined && size !== data.byteLength)) {
      throw new Error(`Invalid firmware size for ${path}.`)
    }

    const hash = await crypto.subtle.digest('SHA-256', data)
    const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
    if (hex !== sha256.toLowerCase()) throw new Error(`Firmware integrity check failed for ${path}.`)
    if (single) await checkRomImage(board, data)
    images.push({ file, offset, data })
  }
  delete context.file
  delete context.offset
  return { images, end }
}

// Check the ROM before loading the RAM stub. A native USB reset on the S3 can
// leave that stub answering with two status bytes when the loader expects four.
async function canResetS3FromStub(port: SerialPort, loader: esp.ESPLoader) {
  if (loader.chipFamily !== esp.CHIP_FAMILY_ESP32S3) return false
  try {
    const { usbVendorId, usbProductId } = port.getInfo()
    if (usbVendorId !== 0x303a || usbProductId !== 0x1001) return false
    const { flags } = await loader.getSecurityInfo()
    const secureDownloadMode = 1 << 2
    return Number.isInteger(flags) && (flags & secureDownloadMode) === 0
  } catch {
    // Leave the decision to the standard reset routine if the mode is unknown.
    return false
  }
}

export async function uploadFirmware(
  port: SerialPort,
  board: Board,
  release: FirmwareRelease,
  report: (message: string, percent: number) => void,
  context: UploadContext = { stage: 'prepare' }
): Promise<void> {
  if (!board.releases.includes(release) || !release.parts.length ||
      !Object.hasOwn(chipFamilies, board.chip) || chipFamilies[board.chip] == null) {
    throw new Error('Choose an available Workshop release for this board.')
  }

  // Finish all network and integrity checks before entering the bootloader.
  context.stage = 'download'
  report('Downloading and checking firmware…', 0)
  const { images, end } = await downloadRelease(board, release, context)
  context.stage = 'connect'
  report('Opening the USB serial port…', 10)
  let manualReset = false
  let loader = await esp.connectWithPort(port, {
    // Some chips report a manual reset through the library logger only.
    log(message, ...args) {
      if (context.stage === 'restart' && /still in download mode.*press.*reset/i.test(message)) manualReset = true
      console.log(message, ...args)
    },
    debug: console.debug,
    error: console.error
  })
  let initialized = false
  try {
    context.stage = 'identify'
    report('Identifying the board…', 12)
    await loader.initialize()
    initialized = true
    context.detectedChip = loader.chipName ?? undefined
    if (loader.chipFamily !== chipFamilies[board.chip]) {
      throw new Error(`Detected ${loader.chipName ?? 'a different chip'}. ${board.name} requires ${board.chip}.`)
    }
    const resetFromStub = await canResetS3FromStub(port, loader)
    context.stage = 'capacity'
    report('Checking flash capacity…', 15)
    loader = await loader.runStub()
    context.detectedFlash = loader.flashSize ?? undefined
    const size = loader.flashSize?.match(/^(\d+)(KB|MB)$/)
    if (!size) throw new Error('Could not determine the flash capacity of this board.')
    const capacity = Number(size[1]) * (size[2] === 'MB' ? 1024 ** 2 : 1024)
    if (end > capacity || (board.flashBytes !== undefined && capacity < board.flashBytes)) {
      throw new Error(`This release exceeds the board’s ${loader.flashSize} flash capacity.`)
    }

    const total = images.reduce((sum, image) => sum + image.data.byteLength, 0)
    let complete = 0
    context.stage = 'write'
    report('Writing firmware…', 20)
    for (const { file, offset, data } of images) {
      context.file = file
      context.offset = offset
      await loader.flashData(data, (written, paddedLength) => {
        const bytes = complete + data.byteLength * (written / paddedLength)
        report(`Writing ${file}…`, 20 + Math.round(78 * bytes / total))
      }, offset, true)
      complete += data.byteLength
    }
    delete context.file
    delete context.offset
    context.written = true
    context.stage = 'restart'
    report('Restarting the board…', 99)
    if (resetFromStub && loader.IS_STUB && typeof loader.rtcWdtResetChipSpecific === 'function') {
      // Request a full reset while the stub is still active, before any RTS pulse.
      context.restartMethod = 'ESP32-S3 USB Serial/JTAG watchdog'
      await loader.rtcWdtResetChipSpecific()
    } else if (typeof loader.resetToFirmwareMode === 'function') {
      // This releases native USB streams and checks for a stuck bootloader.
      // The return value indicates USB re-enumeration, not whether the reset worked.
      context.restartMethod = 'Automatic firmware mode'
      await loader.resetToFirmwareMode(true)
    } else {
      // The release skill's offline loader implements the older API.
      context.restartMethod = 'Hardware reset'
      await loader.hardReset(false)
    }
    if (manualReset) throw new Error('The board is still in download mode.')
  } catch (error) {
    // Preserve the first error even if recovery or closing the port also fails.
    // Only restart the old firmware if no write has begun.
    context.cleanupErrors = []
    if (initialized && (context.stage === 'identify' || context.stage === 'capacity')) {
      try { await loader.hardReset(false) } catch (resetError) { context.cleanupErrors.push(resetError) }
    }
    try { await loader.disconnect() } catch (closeError) { context.cleanupErrors.push(closeError) }
    throw error
  }
  context.stage = 'disconnect'
  await loader.disconnect()
  context.stage = 'done'
  report('Firmware uploaded. Automatic restart requested.', 100)
}
