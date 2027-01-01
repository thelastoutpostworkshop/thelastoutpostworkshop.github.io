const makerTools = { id: 'tools', title: 'Maker Tools', path: '/makertools/' } as const
export const firmware = { id: 'firmware', title: 'Firmware', path: '/firmware/' } as const

// The home page can change independently of the permanent Maker Tools link.
export const home = { ...makerTools, path: '/' } as const

export const pages = [
  makerTools,
  firmware,
  { id: 'about', title: 'About', path: '/about/' }
] as const

// Stable links follow a title across upgrades. A prerelease link targets that exact build.
export function firmwarePath({ id, version, channel }: { id: string; version: string; channel: string }) {
  // These segments also become filenames when the Pages build reads the public catalog.
  if (typeof id !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(id) ||
      typeof version !== 'string' || !version || !['stable', 'beta', 'rc'].includes(channel) ||
      (channel !== 'stable' && !/^\d+\.\d+(?:\.\d+)?-(beta|rc)\.[1-9]\d*$/.test(version))) {
    throw new Error('Invalid firmware path')
  }
  return firmware.path + id + '/' + (channel === 'stable' ? '' : version + '/')
}

export function pageAt(pathname: string) {
  const path = pathname.replace(/\/(index\.html)?$/, '') + '/'
  if (path === home.path) return home
  if (path.startsWith(firmware.path)) return { ...firmware, path }
  return pages.find(item => item.path === path) ?? { id: 'missing', title: 'Page not found', path } as const
}
