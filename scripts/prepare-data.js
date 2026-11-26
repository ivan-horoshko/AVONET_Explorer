// Data preparation. Run with `npm run data`.
//
// Reads the original AVONET files and writes compact, pre-linked files to public/data/ that the
// browser can load quickly:
//
//   species.json   one array per column (11,009 species), cleaned and renamed, plus where each
//                  species' cells start in ranges.bin
//   cells.json     the 19,561 grid cells: position (lon/lat bounds) and countries
//   ranges.bin     every species' grid cells, as cell indices (Uint16), one species after another
//   world-50m.json land and country outlines for the map background (copied from world-atlas)
//
// Inputs (see data/README.md):
//   data/AVONET1_BirdLife.csv                          main table, Latin-1 encoded
//   data/raw/BehrmannMeterGrid_WGS84_land.shp/.dbf     the grid cells
//   data/raw/CountryBehrmannMeterGrid_WGS84_land.csv   cell -> country
//   data/raw/AllSpeciesBirdLifeMaps2019.csv            species -> cell (150 MB)

import { createReadStream } from 'node:fs'
import { copyFile, mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { csvParse, median } from 'd3'
import { open as openShapefile } from 'shapefile'

const ROOT = join(import.meta.dirname, '..')
const RAW = join(ROOT, 'data', 'raw')
const OUT = join(ROOT, 'public', 'data')

const FILES = {
  species: join(ROOT, 'data', 'AVONET1_BirdLife.csv'),
  grid: join(RAW, 'BehrmannMeterGrid_WGS84_land'),
  countries: join(RAW, 'CountryBehrmannMeterGrid_WGS84_land.csv'),
  ranges: join(RAW, 'AllSpeciesBirdLifeMaps2019.csv'),
  world: join(ROOT, 'node_modules', 'world-atlas', 'countries-50m.json'),
}

// Original column name -> name used in the app. Only these columns are kept.
const NUMERIC_COLUMNS = {
  'Beak.Length_Culmen': 'beakLengthCulmen',
  'Beak.Length_Nares': 'beakLengthNares',
  'Beak.Width': 'beakWidth',
  'Beak.Depth': 'beakDepth',
  'Tarsus.Length': 'tarsusLength',
  'Wing.Length': 'wingLength',
  'Kipps.Distance': 'kippsDistance',
  Secondary1: 'secondary1',
  'Hand-Wing.Index': 'handWingIndex',
  'Tail.Length': 'tailLength',
  Mass: 'mass',
  'Habitat.Density': 'habitatDensity', // 1 dense, 2 semi-open, 3 open
  Migration: 'migration', // 1 sedentary, 2 partial migrant, 3 migratory
  'Min.Latitude': 'minLatitude',
  'Max.Latitude': 'maxLatitude',
  'Centroid.Latitude': 'centroidLatitude',
  'Centroid.Longitude': 'centroidLongitude',
  'Range.Size': 'rangeSize',
}

const TEXT_COLUMNS = {
  Species1: 'name',
  Family1: 'family',
  Order1: 'order',
  Habitat: 'habitat',
  'Trophic.Level': 'trophicLevel',
  'Trophic.Niche': 'trophicNiche',
  'Primary.Lifestyle': 'primaryLifestyle',
}

// Values the main CSV uses for "missing".
const isMissing = (v) => v === undefined || v === '' || v === 'NA'

// Step 1. Species table

async function readSpecies() {
  // The file is Latin-1, not UTF-8: reading it as UTF-8 would garble accented characters.
  const text = await readFile(FILES.species, 'latin1')
  const rows = csvParse(text)

  const columns = {}
  for (const name of Object.values(TEXT_COLUMNS)) columns[name] = []
  for (const name of Object.values(NUMERIC_COLUMNS)) columns[name] = []
  columns.inferred = [] // true when the traits were estimated from a related species

  for (const row of rows) {
    for (const [raw, name] of Object.entries(TEXT_COLUMNS)) {
      columns[name].push(isMissing(row[raw]) ? null : row[raw])
    }
    for (const [raw, name] of Object.entries(NUMERIC_COLUMNS)) {
      columns[name].push(isMissing(row[raw]) ? null : Number(row[raw]))
    }
    columns.inferred.push(row.Inference === 'YES')
  }

  return { count: rows.length, columns }
}

// Step 2. Grid cells (shapefile) and their countries

async function readCells() {
  // Every cell is a rectangle exactly 1° of longitude wide (checked when writing this script),
  // so we keep only its west edge and its south/north edges instead of the full polygon.
  const source = await openShapefile(FILES.grid + '.shp', FILES.grid + '.dbf')
  const cells = []
  for (let r = await source.read(); !r.done; r = await source.read()) {
    const ring = r.value.geometry.coordinates[0]
    const lons = ring.map((p) => p[0])
    const lats = ring.map((p) => p[1])
    cells.push({
      worldId: r.value.properties.WorldID,
      west: Math.round(Math.min(...lons)), // stored as -179.99997…, really -180
      south: round(Math.min(...lats), 4),
      north: round(Math.max(...lats), 4),
    })
  }
  cells.sort((a, b) => a.worldId - b.worldId)

  // From here on a cell is identified by its position in this list (0 … 19,560),
  // which fits in a Uint16 (max 65,535). WorldIDs go up to 54,639 with gaps.
  const indexByWorldId = new Map(cells.map((c, i) => [c.worldId, i]))

  // Countries: a cell on a border belongs to several countries.
  const countryRows = csvParse(await readFile(FILES.countries, 'utf8'))
  const countryNames = [...new Set(countryRows.map((r) => r.Country))].sort()
  const countryIndex = new Map(countryNames.map((name, i) => [name, i]))
  const cellCountries = cells.map(() => [])
  let unknownCountryCells = 0
  for (const row of countryRows) {
    const cell = indexByWorldId.get(Number(row.WorldID))
    if (cell === undefined) unknownCountryCells++
    else cellCountries[cell].push(countryIndex.get(row.Country))
  }

  const json = {
    count: cells.length,
    worldId: cells.map((c) => c.worldId),
    west: cells.map((c) => c.west), // east edge = west + 1
    south: cells.map((c) => c.south),
    north: cells.map((c) => c.north),
    countries: countryNames,
    cellCountries, // for each cell, indices into `countries` (may be empty, e.g. open sea)
  }
  return { json, indexByWorldId, unknownCountryCells }
}

// Step 3. Ranges: species -> list of cells

async function readRanges(speciesNames, indexByWorldId) {
  const speciesIndex = new Map(speciesNames.map((name, i) => [name, i]))
  const cellsOfSpecies = speciesNames.map(() => [])
  const unmatchedNames = new Set()
  const unknownCells = new Set()
  let rows = 0

  // 150 MB is too big to read as one string comfortably, so read it line by line.
  // Each line looks like: "1",1,"Acanthis flammea",46267  (row name, row number, species, WorldID)
  const lines = createInterface({ input: createReadStream(FILES.ranges), crlfDelay: Infinity })
  let header = true
  for await (const line of lines) {
    if (header) {
      header = false
      continue
    }
    if (!line) continue
    rows++
    const fields = line.split(',')
    const name = fields[2].replaceAll('"', '')
    const worldId = Number(fields[3])

    const species = speciesIndex.get(name)
    const cell = indexByWorldId.get(worldId)
    if (species === undefined) unmatchedNames.add(name)
    else if (cell === undefined) unknownCells.add(worldId)
    else cellsOfSpecies[species].push(cell)
  }

  // Pack all lists into one Uint16Array. offsets[i] … offsets[i + 1] is species i's slice.
  const offsets = [0]
  const total = cellsOfSpecies.reduce((sum, list) => sum + new Set(list).size, 0)
  const ranges = new Uint16Array(total)
  let pos = 0
  for (const list of cellsOfSpecies) {
    const unique = [...new Set(list)].sort((a, b) => a - b)
    ranges.set(unique, pos)
    pos += unique.length
    offsets.push(pos)
  }

  return { rows, ranges, offsets, unmatchedNames, unknownCells }
}

// Main: run the steps, check the results, write the files

async function main() {
  const started = Date.now()
  await mkdir(OUT, { recursive: true })

  console.log('1/4 Reading species table…')
  const species = await readSpecies()

  console.log('2/4 Reading grid cells and countries…')
  const cells = await readCells()

  console.log('3/4 Reading ranges (150 MB, takes a few seconds)…')
  const r = await readRanges(species.columns.name, cells.indexByWorldId)

  console.log('4/4 Writing files…')
  const speciesJson = { count: species.count, columns: species.columns, rangeOffsets: r.offsets }
  await writeFile(join(OUT, 'species.json'), JSON.stringify(speciesJson))
  await writeFile(join(OUT, 'cells.json'), JSON.stringify(cells.json))
  // Typed arrays use the computer's byte order; all current browsers and PCs are little-endian.
  await writeFile(join(OUT, 'ranges.bin'), new Uint8Array(r.ranges.buffer))
  await copyFile(FILES.world, join(OUT, 'world-50m.json'))

  // Checks against the known numbers of the dataset
  const withRange = r.offsets.slice(1).filter((end, i) => end > r.offsets[i]).length
  const checks = [
    ['species in AVONET', species.count, 11009],
    ['grid cells', cells.json.count, 19561],
    ['rows in range file', r.rows, 3373379],
    ['species with a range', withRange, 10954],
    ['species without a range', species.count - withRange, 55],
    ['range names not in AVONET', r.unmatchedNames.size, 183],
    ['range cells not in the grid', r.unknownCells.size, 0],
  ]
  // Sanity check on the values: median hand-wing index by migration.
  const hwi = [1, 2, 3].map((m) =>
    median(species.columns.handWingIndex.filter((_, i) => species.columns.migration[i] === m)),
  )

  console.log('\nChecks')
  let failed = 0
  for (const [label, value, expected] of checks) {
    const ok = value === expected
    if (!ok) failed++
    console.log(
      `  ${ok ? 'ok  ' : 'FAIL'} ${label}: ${value}${ok ? '' : ` (expected ${expected})`}`,
    )
  }
  console.log(
    `  info cells with a country: ${cells.json.cellCountries.filter((c) => c.length).length}`,
  )
  console.log(`  info country rows for cells not in the grid: ${cells.unknownCountryCells}`)
  console.log(`  info presences kept: ${r.ranges.length}`)
  console.log(
    `  info median HWI sedentary / partial / migratory: ${hwi.map((v) => round(v, 1)).join(' / ')}`,
  )

  console.log('\nOutput (public/data/)')
  for (const file of ['species.json', 'cells.json', 'ranges.bin', 'world-50m.json']) {
    const { size } = await stat(join(OUT, file))
    console.log(`  ${file.padEnd(16)} ${(size / 1e6).toFixed(2)} MB`)
  }
  console.log(`\nDone in ${((Date.now() - started) / 1000).toFixed(1)} s`)

  if (failed) {
    console.error(`\n${failed} check(s) failed: see above.`)
    process.exitCode = 1
  }
}

function round(value, digits) {
  const f = 10 ** digits
  return Math.round(value * f) / f
}

main().catch((err) => {
  console.error(err)
  process.exitCode = 1
})
