// Keep validation independent of the USB library. Load the actual driver only on upload.
export const supportedChips = [
  'ESP8266', 'ESP32', 'ESP32-S2', 'ESP32-S3', 'ESP32-S31', 'ESP32-C2', 'ESP32-C3',
  'ESP32-C5', 'ESP32-C6', 'ESP32-C61', 'ESP32-H2', 'ESP32-H4', 'ESP32-H21', 'ESP32-P4'
] as const
