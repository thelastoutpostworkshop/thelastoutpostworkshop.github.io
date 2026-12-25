import type { Board, FirmwareRelease } from './firmware'

const stages = {
  select: 'Choose USB serial port',
  prepare: 'Prepare uploader',
  download: 'Download and verify firmware',
  connect: 'Open USB serial port',
  identify: 'Identify chip',
  capacity: 'Check flash capacity',
  write: 'Write firmware',
  restart: 'Restart board',
  disconnect: 'Close USB serial port',
  done: 'Complete'
}

export interface UploadContext {
  stage: keyof typeof stages
  file?: string
  offset?: number
  detectedChip?: string
  detectedFlash?: string
  written?: boolean
  restartMethod?: string
  cleanupErrors?: unknown[]
}

function advice(stage: UploadContext['stage']) {
  switch (stage) {
    case 'download': return 'No firmware was written. Check your connection and refresh the catalog before retrying.'
    case 'select':
    case 'connect': return 'Close other serial monitors, check the USB data cable and select the board’s port again.'
    case 'identify':
    case 'capacity': return 'No firmware was written. Check the port, board model, chip and flash capacity before retrying.'
    case 'write': return 'The board may be partially programmed. Check the USB connection and retry the complete upload before using the board.'
    case 'restart': return 'Release BOOT. If the new firmware hasn’t started, press RESET or EN once, or reconnect USB. You don’t need to upload again.'
    case 'disconnect': return 'The restart was requested, but the USB port didn’t close cleanly. Check the board before trying another upload.'
    default: return 'Refresh the page and try again.'
  }
}

// Only include short error messages. Avoid copying stack traces, device logs,
// full browser fingerprints, local paths or URLs with private query strings.
function describe(error: unknown) {
  let detail = 'Unknown error'
  if (error instanceof Error || error instanceof DOMException) detail = [error.name, error.message].filter(Boolean).join(' — ')
  else if (typeof error === 'string') detail = error
  return detail
    .replace(/(?:https?|file|blob):\/\/\S+/gi, '[URL]')
    .replace(/(?:[a-z]:[\\/]|\/(?:Users|home)\/)[^\r\n]+/gi, '[local path]')
    .replace(/\b(?:[a-f\d]{2}[:-]){5}[a-f\d]{2}\b/gi, '[MAC]')
    .replace(/\b(serial(?: number|number)?|token|password|authorization|api[_-]?key)\s*[=:]\s*[^,\r\n]+/gi, '$1=[hidden]')
    .replace(/\s+/g, ' ').trim().slice(0, 450)
}

function usbInfo(port?: SerialPort) {
  try {
    const info = port?.getInfo()
    if (info?.usbVendorId == null || info.usbProductId == null) return
    return [info.usbVendorId, info.usbProductId].map(n => n.toString(16).padStart(4, '0')).join(':')
  } catch { return }
}

function browserName(agent: string) {
  const browser = agent.match(/\bEdg\/\d+/)?.[0] ?? agent.match(/\b(?:Chrome|Firefox)\/\d+/)?.[0]
  const os = agent.match(/Windows|Android|Mac OS|Linux|CrOS/)?.[0]
  return [browser?.replace('Edg/', 'Edge/'), os].filter(Boolean).join(' on ') || 'Unknown'
}

export function uploadFailure(
  error: unknown, context: UploadContext, board: Board, release: FirmwareRelease,
  progress: number, port?: SerialPort
) {
  const stage = stages[context.stage]
  const message = describe(error)
  const usb = usbInfo(port)
  const report = [
    'Workshop firmware uploader',
    'Time = ' + new Date().toISOString(),
    'Firmware = ' + release.name + ' v' + release.version + (release.projectId ? ' (' + release.projectId + ')' : ''),
    'Board = ' + board.name + ' (' + board.id + ')',
    'Expected = ' + board.chip + (board.flashBytes ? ', ' + board.flashBytes / 2 ** 20 + ' MiB flash' : ''),
    context.detectedChip && 'Detected chip = ' + context.detectedChip,
    context.detectedFlash && 'Detected flash = ' + context.detectedFlash,
    usb && 'USB VID:PID = ' + usb,
    'Browser = ' + browserName(navigator.userAgent),
    'Stage = ' + stage + ' (' + progress + '%)',
    'Write = ' + (context.written ? 'completed' : context.stage === 'write' ? 'possibly incomplete' : 'not started'),
    context.restartMethod && 'Restart method = ' + context.restartMethod,
    context.file && 'File = ' + context.file,
    context.offset !== undefined && 'Flash offset = 0x' + context.offset.toString(16).toUpperCase(),
    'Error = ' + message
  ]
  let cause = error
  for (let depth = 0; depth < 2 && cause instanceof Error && cause.cause != null; depth++) {
    cause = cause.cause
    report.push('Cause = ' + describe(cause))
  }
  for (const problem of context.cleanupErrors ?? []) report.push('Cleanup = ' + describe(problem))
  const title = context.written
    ? context.stage === 'restart' ? 'Firmware written. Restart unconfirmed.' : 'Firmware written. USB cleanup failed.'
    : 'Upload failed during “' + stage + '”'
  return { title, message, written: !!context.written, hint: advice(context.stage), report: report.filter(Boolean).join('\n') }
}
