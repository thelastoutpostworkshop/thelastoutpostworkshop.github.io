import type { Board, FirmwareRelease } from './firmware'

export const romFormat = 'esp32-rom-single-image'

// ESP image header IDs and the flash offsets read by the ROM, as in the release helper.
const targets: Partial<Record<Board['chip'], { id: number; offset: number }>> = {
  ESP32: { id: 0, offset: 0x1000 },
  'ESP32-S2': { id: 2, offset: 0x1000 },
  'ESP32-C3': { id: 5, offset: 0 },
  'ESP32-S3': { id: 9, offset: 0 },
  'ESP32-C2': { id: 12, offset: 0 },
  'ESP32-C6': { id: 13, offset: 0 },
  'ESP32-H2': { id: 16, offset: 0 },
  'ESP32-P4': { id: 18, offset: 0x2000 },
  'ESP32-C61': { id: 20, offset: 0 },
  'ESP32-C5': { id: 23, offset: 0x2000 }
}

// Use the same checks when reading the catalog and just before an upload.
export function romLayout(
  { chip, flashBytes }: Pick<Board, 'chip' | 'flashBytes'>,
  parts: FirmwareRelease['parts'],
  bootRegionBytes: unknown,
  settingsSectors: unknown
) {
  const target = targets[chip]
  const [part] = parts
  if (!target || !part || parts.length !== 1 || part.offset !== target.offset ||
      !flashBytes || !Number.isSafeInteger(flashBytes) || flashBytes < 2 ** 20 || flashBytes > 128 * 2 ** 20 ||
      (flashBytes & (flashBytes - 1)) !== 0) return
  const file = part.path.slice(part.path.lastIndexOf('/') + 1)
  if (!/^\w[\w-]*\.bin$/.test(file) || /^(?:bootloader|partitions|boot_app0|merged|.*_flashed)\.bin$/i.test(file)) return
  if (typeof bootRegionBytes !== 'number' || !Number.isSafeInteger(bootRegionBytes) ||
      bootRegionBytes <= 0 || bootRegionBytes % 4096 !== 0 || part.offset + bootRegionBytes > flashBytes ||
      !part.size || !Number.isSafeInteger(part.size) || part.size < 80 || part.size > bootRegionBytes) return
  if (!Array.isArray(settingsSectors) || new Set(settingsSectors).size !== settingsSectors.length ||
      !settingsSectors.every(offset => Number.isSafeInteger(offset) && offset >= 0 && offset % 4096 === 0 &&
        offset < flashBytes && (offset < part.offset || offset >= part.offset + bootRegionBytes))) return
  return { bootRegionBytes, settingsSectors: settingsSectors as number[] }
}

// A standalone boot image must end at its own checksum and appended SHA-256.
// Reject truncated, concatenated or padded flash dumps even with a matching download digest.
export async function checkRomImage(board: Board, data: ArrayBuffer) {
  const header = new DataView(data)
  const bytes = new Uint8Array(data)
  const hashStart = bytes.length - 32
  const count = header.getUint8(1)
  if (bytes[0] !== 0xe9 || count < 1 || count > 16 || bytes[23] !== 1 ||
      header.getUint8(2) > 3 || ![0, 1, 2, 15].includes(header.getUint8(3) & 15) ||
      header.getUint16(12, true) !== targets[board.chip]?.id ||
      2 ** (20 + (header.getUint8(3) >> 4)) !== board.flashBytes) {
    throw new Error('The boot image header does not match this board.')
  }

  // ESP-IDF app partitions have an app descriptor at the first segment's data offset.
  if (header.getUint32(32, true) === 0xabcd5432) {
    throw new Error('An app partition cannot be used as a standalone boot image.')
  }
  const entry = header.getUint32(4, true)
  const segments: { start: number; stop: number }[] = []
  let cursor = 24
  let checksum = 0xef
  for (let i = 0; i < count; i++) {
    if (cursor + 8 > hashStart) throw new Error('Missing boot image segment.')
    const address = header.getUint32(cursor, true)
    const length = header.getUint32(cursor + 4, true)
    cursor += 8
    const end = cursor + length
    if (!address || !length || length % 4 !== 0 || end >= hashStart || address + length > 2 ** 32 ||
        segments.some(({ start, stop }) => address < stop && address + length > start)) {
      throw new Error('Invalid boot image segment.')
    }
    segments.push({ start: address, stop: address + length })
    for (const byte of bytes.subarray(cursor, end)) checksum ^= byte
    cursor = end
  }
  if (!segments.some(({ start, stop }) => entry >= start && entry < stop) ||
      Math.ceil((cursor + 1) / 16) * 16 !== hashStart ||
      bytes.subarray(cursor, hashStart - 1).some(value => value !== 0) || checksum !== bytes[hashStart - 1]) {
    throw new Error('Invalid boot image entry point, padding or checksum.')
  }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes.subarray(0, hashStart)))
  if (!digest.every((byte, index) => bytes[hashStart + index] === byte)) {
    throw new Error('The boot image embedded SHA-256 check failed.')
  }
}
