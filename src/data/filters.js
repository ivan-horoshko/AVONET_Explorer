// The "Species shown" filters in the sidebar. state.filters holds the chosen value of each
// (e.g. { migration: 3, trophicNiche: 'Frugivore' }); null or missing means "All".
import { MIGRATION } from './fields.js'

export const FILTERS = {
  migration: { label: 'Migration', names: MIGRATION },
  primaryLifestyle: { label: 'Lifestyle' },
  trophicNiche: { label: 'Diet' },
}

/** True if species `s` passes every active filter (except `ignoreField`, if given). */
export function matchesFilters(s, filters, ignoreField = null) {
  return Object.keys(FILTERS).every(
    (field) => field === ignoreField || filters[field] == null || s[field] === filters[field],
  )
}
