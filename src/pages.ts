// The build uses the same paths as the navigation so each view can be opened directly.
export const pages = [
  { id: 'tools', title: 'Maker Tools', path: '/' },
  { id: 'firmware', title: 'Firmware', path: '/firmware/' },
  { id: 'about', title: 'About', path: '/about/' }
] as const

export type Page = typeof pages[number]
