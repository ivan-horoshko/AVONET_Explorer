# Data

## Source

Tobias, J. A. et al. (2022). AVONET: morphological, ecological and geographical data for all
birds. _Ecology Letters_ 25: 581–597. <https://doi.org/10.1111/ele.13898>

Files come from the `ELEData.zip` archive on figshare (linked from the article).

Map outlines: [world-atlas](https://github.com/topojson/world-atlas) `countries-50m.json`
(Natural Earth 1:50m, public domain), installed with npm.

## Logo

`logo.jpg` and `logo-simplified.jpeg` are the original images of the two logos. The site uses crops
of them: `public/images/logo.png` (About page) and `public/images/logo-simplified.png` (header and
tab icon).

## How the data is prepared

The browser does not use the original files directly. The range table alone is 150 MB, the grid
is a GIS shapefile, and the files only connect to each other through species names and cell IDs.
`scripts/prepare-data.js` reads them once, links them, checks the result and writes compact files
to `public/data/`.

1. Download `ELEData.zip` and copy these files from `ELEData/SpatialData/` into `data/raw/`
   (this folder is not in git):
   - `AllSpeciesBirdLifeMaps2019.csv`
   - `BehrmannMeterGrid_WGS84_land.shp`, `.shx`, `.dbf`, `.prj`
   - `CountryBehrmannMeterGrid_WGS84_land.csv`
2. Run `npm install`, then `npm run data`.

The script prints a list of checks (number of species, cells, range rows, species matched…) and
stops with an error if any of them fails. It takes about 5 seconds.

## Input files

| Path                                               | In git? | Contents                                                  |
| -------------------------------------------------- | ------- | --------------------------------------------------------- |
| `AVONET1_BirdLife.csv`                             | yes     | One row per species (11,009). |
| `raw/AllSpeciesBirdLifeMaps2019.csv`               | no      | One row per (species, grid cell): 3,373,379 rows, 150 MB. |
| `raw/BehrmannMeterGrid_WGS84_land.*`               | no      | The 19,561 land cells of the equal-area grid.             |
| `raw/CountryBehrmannMeterGrid_WGS84_land.csv`      | no      | Cell -> country (a border cell has several rows).          |
| `raw/AVONET_Raw_Data.csv`                          | no      | Per specimen, the species name in BirdLife (Species1), eBird (Species2) and BirdTree (Species3); only for `fetch-sounds.py`. From `ELEData/TraitData`. |

## Output files (`public/data/`)

Species and cells are identified by their **position** in the lists below (species 0 … 11,008,
cells 0 … 19,560), not by name or WorldID.

### `species.json`

One array per column (all arrays have 11,009 entries; `null` = missing value).

| Field                                                                 | Original column          | Unit / values                                    |
| --------------------------------------------------------------------- | ------------------------ | ------------------------------------------------ |
| `name`, `family`, `order`                                             | `Species1`, `Family1`, `Order1` |                                           |
| `beakLengthCulmen`, `beakLengthNares`, `beakWidth`, `beakDepth`       | `Beak.*`                 | mm                                               |
| `tarsusLength`, `wingLength`, `kippsDistance`, `secondary1`, `tailLength` | same names           | mm                                               |
| `handWingIndex`                                                       | `Hand-Wing.Index`        | 100 × Kipp's distance ÷ wing length              |
| `mass`                                                                | `Mass`                   | g                                                |
| `habitat`                                                             | `Habitat`                | 11 categories (98 missing)                       |
| `habitatDensity`                                                      | `Habitat.Density`        | 1 dense, 2 semi-open, 3 open                     |
| `migration`                                                           | `Migration`              | 1 sedentary, 2 partial migrant, 3 migratory      |
| `trophicLevel`, `trophicNiche`                                        | `Trophic.*`              | diet categories                                  |
| `primaryLifestyle`                                                    | `Primary.Lifestyle`      | Aerial, Aquatic, Generalist, Insessorial, Terrestrial |
| `minLatitude`, `maxLatitude`, `centroidLatitude`, `centroidLongitude` | same names               | degrees                                          |
| `rangeSize`                                                           | `Range.Size`             | km²                                              |
| `inferred`                                                            | `Inference`              | `true` if traits were estimated from a relative  |

Also `rangeOffsets` (11,010 numbers): species `i` occupies `ranges.bin` entries
`rangeOffsets[i]` to `rangeOffsets[i + 1] - 1`. If both are equal, the species has no range
(55 species).

### `cells.json`

| Field           | Contents                                                                |
| --------------- | ----------------------------------------------------------------------- |
| `worldId`       | Original cell ID                                                        |
| `west`          | West edge (degrees longitude). Every cell is 1° wide: east = west + 1.  |
| `south`,`north` | South and north edges (degrees latitude)                                |
| `countries`     | List of country names                                                   |
| `cellCountries` | For each cell, the indices of its countries (empty for 288 cells)       |

### `ranges.bin`

All species' cells, one species after another, as unsigned 16-bit integers (cell indices,
little-endian). 3,364,542 entries. The 8,837 range rows of the 183 names that are not in AVONET
are left out.

### `world-50m.json`

Copy of `world-atlas/countries-50m.json` (TopoJSON), for land and border outlines.

### `sounds.json`

Built separately by `scripts/fetch-sounds.py` (Python 3, standard library only), not by
`npm run data`, because it queries the [xeno-canto API v3](https://xeno-canto.org/explore/api):

```sh
export XENO_CANTO_API_KEY=...                       # your key; never commit it
python3 scripts/fetch-sounds.py --test "Passer domesticus"   # check the API answer
python3 scripts/fetch-sounds.py --limit 20          # first 20 species
python3 scripts/fetch-sounds.py                     # all species (about 4-5 hours)
python3 scripts/fetch-sounds.py --offline           # rebuild the outputs from the cache only
```

For each species (`Species1`) it searches `gen:<genus> sp:<epithet>`. If no recording is usable
it tries the eBird and BirdTree names (from `raw/AVONET_Raw_Data.csv`). It keeps recordings that
are identified, downloadable (restricted ones have no file) and rated A–C, then picks: the best
quality, then a song before a call, a length of 5–30 s if possible, then the most recently
uploaded. (Quality comes first so that one poor song never beats many good calls, which is common
for birds that rarely sing, such as raptors.)
One request at a time, 1 s apart, with retries. The answers are cached in `raw/xeno-canto/`, so
the script can be stopped and run again to continue.

`sounds.json` holds links only (the mp3 files are not downloaded), keyed by `Species1`:

```json
{ "Passer domesticus": { "xc_id": "…", "file": "https://xeno-canto.org/…/download",
  "sono": { "small": "…", "med": "…", "large": "…" }, "type": "song", "quality": "A",
  "length": 12, "recordist": "…", "license": { "url": "…", "name": "CC BY-NC-SA 4.0" },
  "country": "…", "matched_name": "Passer domesticus", "page": "https://xeno-canto.org/…" } }
```

`length` is in seconds. Every recording has its own licence: show the recordist and licence with
it. The script also writes `sounds-report.txt` (chosen recording a song, a call, or none) and
`sounds-unmatched.csv` (species without a usable recording, and the names tried) in `data/`.
The report counts the type of the *chosen* recording: a species counted as "call" may have a
song of lower quality.

## In the browser

`src/data/load.js` turns these files into two lists of objects, linked by ids:

- `data.species[i]`: `id`, every field of the `species.json` table above, and `cells` (ids of the
  cells of its range, taken from `ranges.bin`).
- `data.cells[c]`: `id`, `worldId`, `west`, `south`, `north`, `countries` (country names) and
  `species` (ids of the species present, built from `ranges.bin` when the page loads). Some island
  cells have the name of the island group in `countries` (see `src/data/islands.js`).
- `data.world`: `land` and `borders` (GeoJSON) for the map background.
