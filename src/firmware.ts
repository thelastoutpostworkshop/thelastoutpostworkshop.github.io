/// <reference types="w3c-web-serial" />
import * as esp from 'tasmota-webserial-esptool'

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
}

export interface FirmwareRelease {
  name: string
  version: string
  description?: string
  parts: { path: string; offset: number; sha256: string }[]
}

export interface Board {
  id: string
  name: string
  chip: keyof typeof chipFamilies
  releases: FirmwareRelease[]
}

const maxFlashBytes = 256 * 1024 ** 2

async function downloadRelease(release: FirmwareRelease) {
  const images: { offset: number; data: ArrayBuffer }[] = []
  let end = 0
  // Flash erases entire 4 KiB sectors. Keep parts in distinct sectors even for short images.
  for (const { path, offset, sha256 } of [...release.parts].sort((a, b) => a.offset - b.offset)) {
    if (!/^\/firmware\/(?:[\w-][\w.-]*\/)*[\w-][\w.-]*\.bin$/.test(path)) {
      throw new Error('Invalid Workshop firmware path.')
    }
    if (!Number.isSafeInteger(offset) || offset % 4096 !== 0 || offset < end || offset >= maxFlashBytes) {
      throw new Error('The firmware layout contains overlapping or invalid offsets.')
    }

    const response = await fetch(path, { mode: 'same-origin', redirect: 'error' }).catch(cause => {
      throw new Error(`Could not download ${path}. Check your connection and try again.`, { cause })
    })
    if (!response.ok) throw new Error(`Could not download ${path} (HTTP ${response.status}).`)
    const data = await response.arrayBuffer()
    end = offset + data.byteLength
    if (data.byteLength === 0 || end > maxFlashBytes) throw new Error(`Invalid firmware size for ${path}.`)

    const hash = await crypto.subtle.digest('SHA-256', data)
    const hex = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
    if (hex !== sha256.toLowerCase()) throw new Error(`Firmware integrity check failed for ${path}.`)
    images.push({ offset, data })
  }
  return { images, end }
}

export async function uploadFirmware(
  port: SerialPort,
  board: Board,
  release: FirmwareRelease,
  report: (message: string, percent: number) => void
): Promise<void> {
  if (!board.releases.includes(release) || !release.parts.length || !chipFamilies[board.chip]) {
    throw new Error('Choose an available Workshop release for this board.')
  }

  // Finish all network and integrity checks before entering the bootloader.
  report('Downloading and checking firmware…', 0)
  const { images, end } = await downloadRelease(release)
  report('Identifying the board…', 10)
  let loader = await esp.connectWithPort(port, console)
  let restartOnError = false
  try {
    await loader.initialize()
    restartOnError = true
    if (loader.chipFamily !== chipFamilies[board.chip]) {
      throw new Error(`Detected ${loader.chipName ?? 'a different chip'}. ${board.name} requires ${board.chip}.`)
    }
    report('Checking flash capacity…', 15)
    loader = await loader.runStub()
    const size = loader.flashSize?.match(/^(\d+)(KB|MB)$/)
    if (!size) throw new Error('Could not determine the flash capacity of this board.')
    const capacity = Number(size[1]) * (size[2] === 'MB' ? 1024 ** 2 : 1024)
    if (end > capacity) throw new Error(`This release exceeds the board’s ${loader.flashSize} flash capacity.`)

    const total = images.reduce((sum, image) => sum + image.data.byteLength, 0)
    let complete = 0
    report('Writing firmware…', 20)
    restartOnError = false
    for (const { offset, data } of images) {
      await loader.flashData(data, (written, paddedLength) => {
        const bytes = complete + data.byteLength * (written / paddedLength)
        report('Writing firmware…', 20 + Math.round(78 * bytes / total))
      }, offset, true)
      complete += data.byteLength
    }
    report('Restarting the board…', 99)
    await loader.hardReset(false).catch(cause => {
      throw new Error('Firmware written. Press the board’s reset button to restart it.', { cause })
    })
  } finally {
    // Exit the bootloader on a mismatch, but never boot a partially written image.
    if (restartOnError) await loader.hardReset(false).catch(error => console.warn('Reset failed', error))
    await loader.disconnect()
  }
  report('Firmware uploaded.', 100)
}
