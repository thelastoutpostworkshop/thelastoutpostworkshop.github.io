import type { CatalogChoice, CatalogProject } from './firmwareCatalog'

// Variant IDs and labels belong to a release. Hardware is shared across titles.
function boardKey({ hardware }: CatalogChoice) {
  const { id, model, revision, touch } = hardware
  return JSON.stringify([id, model?.trim().toLowerCase() ?? touch, revision])
}

export function boardOptions(projects: CatalogProject[]) {
  const boards = new Map<string, string>()
  for (const project of projects) {
    for (const choice of project.choices) {
      const { name, model, revision, touchType, touch } = choice.hardware
      const label = model && !name.includes(model) ? model : name
      const detail = model ? touchType : touch
      boards.set(boardKey(choice), [label, revision, detail].filter(Boolean).join(' · '))
    }
  }
  return [...boards].sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }))
}

export function matchingBoards(item: CatalogProject, selectedBoard: string) {
  return selectedBoard ? item.choices.filter(choice => boardKey(choice) === selectedBoard) : item.choices
}

export function filterFirmware(projects: CatalogProject[], selectedBoard: string, query: string) {
  const words = query.trim().toLowerCase().split(/\s+/)
  return projects.filter(item => {
    const choices = matchingBoards(item, selectedBoard)
    if (!choices.length) return false
    if (!query) return true
    const terms = [item.name, item.category, item.summary, item.description, item.version]
    for (const { board, hardware } of choices) {
      terms.push(board.name, board.chip, hardware.name, hardware.model, hardware.revision,
        hardware.display, hardware.touch, hardware.touchType)
    }
    const haystack = terms.join(' ').toLowerCase()
    return words.every(word => haystack.includes(word))
  })
}
