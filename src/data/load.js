// Loads the files produced by `npm run data` (public/data/, see data/README.md) and turns them
// into two simple lists for the views:
//
//   data.species[i] = { id, name, family, wingLength, …, cells, photo, sound }
//                       cells: where it occurs; photo: Avicommons entry, null until
//                       data.photosLoaded resolves (and for species without one);
//                       sound: xeno-canto entry, null until data.loadSounds() resolves
//   data.cells[c]   = { id, west, south, north, countries, species } species: who lives there
//
// `cells` and `species` are numbers (ids): data.cells[id] and data.species[id] give the objects.
import { feature, mesh } from 'topojson-client'
import { placeNames } from './islands.js'

// import.meta.env.BASE_URL comes from `base` in vite.config.js, so the URLs work on any host.
const url = (file) => `${import.meta.env.BASE_URL}data/${file}`

async function fetchOk(file) {
  const response = await fetch(url(file))
  if (!response.ok) throw new Error(`${file}: ${response.status} ${response.statusText}`)
  return response
}

/** Returns { species, cells, world } (see the comment at the top of this file). */
export async function loadData() {
  // Photos (Avicommons, CC licensed, see utils/photo.js) are optional and big (1.6 MB), so the
  // app does not wait for them: they are fetched in the background, see `photosLoaded` below.
  const photoFile = fetchOk('photos.json')
    .then((r) => r.json())
    .catch(() => []) // no file: the app works, only without pictures

  // Download the four files in parallel.
  const [speciesFile, cellsFile, rangesBuffer, topology] = await Promise.all([
    fetchOk('species.json').then((r) => r.json()),
    fetchOk('cells.json').then((r) => r.json()),
    fetchOk('ranges.bin').then((r) => r.arrayBuffer()),
    fetchOk('world-50m.json').then((r) => r.json()),
  ])

  // ranges.bin: the cells of every species, one species after another.
  // rangeOffsets[i] … rangeOffsets[i + 1] is the part that belongs to species i.
  const ranges = new Uint16Array(rangesBuffer)
  const rangeOffsets = speciesFile.rangeOffsets

  // The files store one array per column; here we build one object per species.
  // `subarray` gives a view into `ranges`, not a copy, so this costs almost no memory.
  const columnNames = Object.keys(speciesFile.columns)
  const species = []
  for (let i = 0; i < speciesFile.count; i++) {
    const s = { id: i }
    for (const key of columnNames) s[key] = speciesFile.columns[key][i]
    s.cells = ranges.subarray(rangeOffsets[i], rangeOffsets[i + 1])
    s.photo = null // filled in by `photosLoaded`
    s.sound = null // filled in by `loadSounds()`
    species.push(s)
  }

  // The reverse direction (species of each cell) is not in the files: build it here.
  const speciesOfCell = invertRanges(species, cellsFile.count)

  const cells = []
  for (let c = 0; c < cellsFile.count; c++) {
    const cell = {
      id: c,
      worldId: cellsFile.worldId[c],
      west: cellsFile.west[c],
      south: cellsFile.south[c],
      north: cellsFile.north[c],
      countries: cellsFile.cellCountries[c].map((k) => cellsFile.countries[k]),
      species: speciesOfCell[c],
    }
    cell.countries = placeNames(cell) // e.g. 'Portugal' → 'Azores (Portugal)'
    cells.push(cell)
  }

  // `photosLoaded` resolves once every species that has a photo got it: one photo per species,
  // matched by the scientific name (species.name in our data, sciName in photos.json).
  // `photosReady` tells the views whether that has happened (to tell "loading" from "no photo").
  const data = {
    species,
    cells,
    photosReady: false,
    photosLoaded: null,
    world: {
      land: feature(topology, topology.objects.land),
      // Only borders shared by two countries (coastlines are already drawn by `land`).
      borders: mesh(topology, topology.objects.countries, (a, b) => a !== b),
    },
  }
  // Sounds (xeno-canto links, see utils/sound.js) are big too (6 MB): they are only downloaded
  // the first time they are needed, when a species is shown.
  let sounds = null
  data.soundsReady = false
  data.loadSounds = () => {
    sounds ??= fetchOk('sounds.json')
      .then((r) => r.json())
      .catch(() => ({})) // no file: the app works, only without sounds
      .then((bySpecies) => {
        for (const s of species) s.sound = bySpecies[s.name] ?? null
        data.soundsReady = true
      })
    return sounds
  }
  data.photosLoaded = photoFile.then((list) => {
    const bySciName = new Map(list.map((p) => [p.sciName, p]))
    for (const s of species) s.photo = bySciName.get(s.name) ?? null
    data.photosReady = true
  })
  return data
}

/**
 * For each cell, the ids of the species present in it.
 * All lists share one big Uint16Array (fast and compact), filled in three passes:
 * 1. count the species of each cell, 2. turn the counts into start positions, 3. fill.
 * @returns {Uint16Array[]}
 */
function invertRanges(species, cellCount) {
  const start = new Uint32Array(cellCount + 1)
  for (const s of species) for (const c of s.cells) start[c + 1]++
  for (let c = 0; c < cellCount; c++) start[c + 1] += start[c]

  const ids = new Uint16Array(start[cellCount])
  const next = start.slice(0, cellCount) // next free position of each cell
  for (const s of species) for (const c of s.cells) ids[next[c]++] = s.id

  const lists = []
  for (let c = 0; c < cellCount; c++) lists.push(ids.subarray(start[c], start[c + 1]))
  return lists
}
