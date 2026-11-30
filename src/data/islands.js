// Names of some well-known island groups. The data only gives the country of each cell, so a cell in
// the Azores is just "Portugal". This list is ours (not part of AVONET): a cell of `country` whose
// centre is inside the box gets the name of the islands.

const ISLAND_GROUPS = [
  // lon and lat are [from, to], in degrees (negative: west and south)
  { name: 'Azores', country: 'Portugal', lon: [-32, -24], lat: [36, 40.5] },
  { name: 'Madeira', country: 'Portugal', lon: [-18.5, -15], lat: [29.5, 34] },
  { name: 'Canary Islands', country: 'Spain', lon: [-19, -13], lat: [27, 30] },
  { name: 'Galápagos', country: 'Ecuador', lon: [-93, -88], lat: [-2, 2.5] },
  { name: 'Hawaii', country: 'United States of America', lon: [-180, -154], lat: [18, 29.5] },
]

const inside = (value, [from, to]) => value >= from && value <= to

/**
 * The countries of a cell, with the island group where there is one, e.g. 'Azores (Portugal)'.
 * @param {{west: number, south: number, north: number, countries: string[]}} cell
 * @returns {string[]}
 */
export function placeNames({ west, south, north, countries }) {
  const lon = west + 0.5 // every cell is 1° wide
  const lat = (south + north) / 2
  return countries.map((country) => {
    const group = ISLAND_GROUPS.find(
      (g) => g.country === country && inside(lon, g.lon) && inside(lat, g.lat),
    )
    return group ? `${group.name} (${country})` : country
  })
}
