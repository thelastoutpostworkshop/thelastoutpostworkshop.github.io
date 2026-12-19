const makerTools = { id: 'tools', title: 'Maker Tools', path: '/makertools/' } as const

// The home page can change independently of the permanent Maker Tools link.
export const home = { ...makerTools, path: '/' } as const

export const pages = [
  makerTools,
  { id: 'firmware', title: 'Firmware', path: '/firmware/' },
  { id: 'about', title: 'About', path: '/about/' }
] as const

export type Page = typeof home | typeof pages[number]
