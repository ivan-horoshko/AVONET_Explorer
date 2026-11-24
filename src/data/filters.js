// The "Species shown" filters in the sidebar. state.filters holds the chosen value of each
// (e.g. { migration: 3, trophicNiche: 'Frugivore' }); null or missing means "All".
import { MIGRATION } from './fields.js'

export const FILTERS = {
  migration: {
    label: 'Migration',
    names: MIGRATION,
    help: 'Whether the species stays in one place all year (sedentary), moves only in part of its population (partial migrant) or makes regular seasonal journeys (migratory).',
  },
  primaryLifestyle: {
    label: 'Lifestyle',
    help: 'How the species mainly lives and moves, for example aerial, terrestrial, perching (insessorial) or aquatic.',
  },
  trophicNiche: {
    label: 'Diet',
    help: 'The main food the species eats (its trophic niche), for example frugivore, nectarivore or invertivore.',
  },
}

/** True if species `s` passes every active filter (except `ignoreField`, if given). */
export function matchesFilters(s, filters, ignoreField = null) {
  return Object.keys(FILTERS).every(
    (field) => field === ignoreField || filters[field] == null || s[field] === filters[field],
  )
}
