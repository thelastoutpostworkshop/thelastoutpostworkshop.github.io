import { BookOpen, CodeXml, Globe, Monitor } from '@lucide/vue'

export const github = 'https://github.com/thelastoutpostworkshop'
export const youtube = 'https://www.youtube.com/@thelastoutpostworkshop'
export const coffee = 'https://buymeacoffee.com/thelastoutpostworkshop'
export const paypal = 'https://www.paypal.com/donate/?hosted_button_id=GF3QFYJ2BX9SA'
const pages = 'https://thelastoutpostworkshop.github.io'
const marketplace = 'https://marketplace.visualstudio.com/items?itemName=TheLastOutpostWorkshop.arduino-maker-workshop'

export const categories = {
  web: { name: 'Web apps', label: 'Web app', icon: Globe },
  desktop: { name: 'Desktop apps', label: 'Desktop app', icon: Monitor },
  development: { name: 'Development', label: 'Development', icon: CodeXml },
  guide: { name: 'Guides', label: 'Guide', icon: BookOpen }
}

export type Category = keyof typeof categories

export interface Tool {
  title: string
  description: string
  image: string
  category: Category
  label?: string
  tutorial: string
  repository?: string
  url?: string
  action?: string
}

export const tools: Tool[] = [
  {
    title: 'ESPConnect',
    description: 'Inspect your ESP32, back up flash, manage files, and upload firmware over USB.',
    image: 'espconnect.jpg',
    category: 'web',
    tutorial: 'https://youtu.be/-nhDKzBxHiI',
    repository: 'ESPConnect',
    url: `${pages}/ESPConnect/`
  },
  {
    title: 'ESP Pinout Explorer',
    description: 'Find GPIO functions, power pins, and wiring limits for ESP boards and modules.',
    image: 'esp-pinout-explorer.webp',
    category: 'web',
    tutorial: 'https://youtu.be/l357x8bTJg0',
    repository: 'esp-pinout-explorer',
    url: `${pages}/esp-pinout-explorer/`
  },
  {
    title: 'ESP32 Partition Builder',
    description: 'Design custom flash partitions for your ESP32 and export a ready-to-use CSV file.',
    image: 'partition-builder.jpg',
    category: 'web',
    tutorial: 'https://youtu.be/EuHxodrye6E',
    repository: 'ESP32PartitionBuilder',
    url: `${pages}/ESP32PartitionBuilder/`
  },
  {
    title: 'GPIOViewer',
    description: 'Watch ESP32 pin states change in real time as your Arduino sketch runs.',
    image: 'gpio-viewer.jpg',
    category: 'development',
    label: 'Arduino library',
    tutorial: 'https://youtu.be/UxkOosaNohU',
    repository: 'gpio_viewer',
    url: `${github}/gpio_viewer/releases/latest`,
    action: 'Get library'
  },
  {
    title: 'Arduino Maker Workshop',
    description: 'Write, compile, and upload Arduino sketches directly from Visual Studio Code.',
    image: 'arduino-maker-workshop.jpg',
    category: 'development',
    label: 'VS Code extension',
    tutorial: 'https://youtu.be/rduTUUVkzqM',
    repository: 'arduino-maker-workshop',
    url: marketplace,
    action: 'Get extension'
  },
  {
    title: 'ESP Board Vault',
    description: 'Keep a local inventory of your ESP32 boards, photos, projects, and backups.',
    image: 'board-vault.jpg',
    category: 'desktop',
    tutorial: 'https://youtu.be/YwYP-eET9Oo',
    repository: 'ESPVault',
    url: `${github}/ESPVault/releases/latest`,
    action: 'Download'
  },
  {
    title: 'Video Conversion Studio',
    description: 'Convert video and audio files for playback on ESP32 displays.',
    image: 'video-conversion.jpg',
    category: 'web',
    tutorial: 'https://youtu.be/bFq05qXqin0',
    repository: 'video_conversion',
    url: `${pages}/video_conversion/`
  },
  {
    title: 'ESPImageServer',
    description: 'Generate images and videos on an NVIDIA GPU and stream them to ESP32 displays.',
    image: 'image-server.jpg',
    category: 'desktop',
    tutorial: 'https://youtu.be/4_eT38NmxBw',
    repository: 'ESPImageServer',
    url: `${github}/ESPImageServer/releases/latest`,
    action: 'Download'
  },
  {
    title: 'Slash Compile Time',
    description: 'Speed up Arduino builds with WSL, the Arduino IDE, or VS Code and Arduino Maker Workshop.',
    image: 'compile-time.jpg',
    category: 'guide',
    tutorial: 'https://youtu.be/7zbgSVHE4EE'
  }
]
