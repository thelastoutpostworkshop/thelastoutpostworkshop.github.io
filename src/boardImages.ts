import type { CatalogChoice } from './firmwareCatalog'

export interface BoardImages {
  name: string
  front: string
  back: string
}

// Match hardware across projects, independent of firmware versions and build IDs.
export function boardImages(choices: CatalogChoice[], files: Record<string, string>) {
  function pair(folder: string, name: string): BoardImages | undefined {
    const front = files['./' + folder + '/front.webp']
    const back = files['./' + folder + '/back.webp']
    if (front && back) return { name, front, back }
  }

  const variants = choices.map(({ hardware: { id, name, model } }) => {
    // Always use both sides from one folder, even if a model has only one image.
    if (model && /^[a-z0-9_-]+$/i.test(model)) {
      const exact = pair(id + '/' + model.toLowerCase(), model)
      if (exact) return exact
    }
    return pair(id, name)
  })
  const first = variants[0]
  const shared = first && variants.every(item => item?.front === first.front && item.back === first.back)
    ? first : undefined
  return { shared, variants }
}
