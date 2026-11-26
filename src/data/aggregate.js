// Per-cell aggregation of a trait over the currently filtered species: for each filtered
// species, loop over the grid cells of its range and accumulate sum and count per cell.
import { scaleQuantile } from 'd3'

/**
 * @typedef {Object} Derived
 * @property {Object[]} species        Filtered species that have a value for the trait.
 * @property {Uint8Array} included     included[speciesId] = 1 if the species is in `species`.
 * @property {Float32Array} mean       Mean trait per cell (NaN where no species).
 * @property {Uint16Array} count       Species per cell.
 * @property {number} overallMean      Mean over all `species`.
 * @property {number[]} thresholds     Class breaks of the colour scale (6 for 7 classes).
 * @property {[number, number]} extent  Min and max cell mean.
 */

export const CLASSES = 7

/** A filter value that keeps every species: missing, null, '' or 'all'. */
const isWildcard = (v) => v == null || v === '' || v === 'all'

/**
 * Species passing the sidebar filters: `filters` maps a species field to the value to keep
 * (e.g. { migration: 3, primaryLifestyle: 'Aerial' }). Wildcard values are ignored, and values
 * are compared as text so that menu strings match numeric fields such as `migration`.
 */
export function filterSpecies(data, filters) {
  const active = Object.entries(filters ?? {}).filter(([, v]) => !isWildcard(v))
  if (!active.length) return data.species
  return data.species.filter((s) => active.every(([field, v]) => String(s[field]) === String(v)))
}

/** Sum and count of `trait` per cell over `species` (species without a value are skipped). */
export function aggregateByCell(data, trait, species) {
  const n = data.cells.length
  const sum = new Float64Array(n)
  const count = new Uint16Array(n)
  for (const s of species) {
    const v = s[trait]
    if (v == null) continue
    for (const c of s.cells) {
      sum[c] += v
      count[c]++
    }
  }
  const mean = new Float32Array(n)
  for (let c = 0; c < n; c++) mean[c] = count[c] ? sum[c] / count[c] : NaN
  return { mean, count }
}

let cache = { key: '', value: /** @type {Derived|null} */ (null) }

/**
 * Everything the views need for the current trait and filters. Memoised: views call it freely
 * and it only recomputes when the trait or a filter changes.
 * @returns {Derived}
 */
export function getDerived(data, state) {
  const { trait, filters } = state
  const key = JSON.stringify([trait, filters])
  if (cache.key === key && cache.value) return cache.value

  const species = filterSpecies(data, filters).filter((s) => s[trait] != null)
  const included = new Uint8Array(data.species.length)
  let total = 0
  for (const s of species) {
    included[s.id] = 1
    total += s[trait]
  }
  const { mean, count } = aggregateByCell(data, trait, species)
  const means = Array.from(mean).filter((v) => !Number.isNaN(v))
  means.sort((a, b) => a - b)
  const thresholds = means.length
    ? scaleQuantile().domain(means).range(Array.from({ length: CLASSES }, (_, i) => i)).quantiles()
    : []
  const extent = means.length ? [means[0], means[means.length - 1]] : [0, 1]

  const value = {
    species,
    included,
    mean,
    count,
    overallMean: species.length ? total / species.length : NaN,
    thresholds,
    extent: /** @type {[number, number]} */ (extent),
  }
  cache = { key, value }
  return value
}

/** Mean of `trait` over `species` (skipping missing). */
export function meanOf(species, trait) {
  let sum = 0
  let n = 0
  for (const s of species) {
    if (s[trait] == null) continue
    sum += s[trait]
    n++
  }
  return n ? sum / n : NaN
}
