# AVONET Explorer

An interactive website to explore the shape, ecology and geography of the 11,009 bird species in the
[AVONET](https://doi.org/10.1111/ele.13898) dataset: how beaks, wings, legs and body mass vary
across the world, between groups of birds, and between individual species. Built with
[d3.js](https://d3js.org).

**Live site:** <https://ivan-horoshko.github.io/AVONET_Explorer/> · **Video demo:**
[demo/AVONET-demo.mp4](demo/AVONET-demo.mp4)

![The explorer: filters on the left, the world map in the middle and the species of one map cell on the right](public/images/home/explorer.webp)

Visualization Assignment for 44156 Information Visualization, University of Aveiro, 2026/27.

Made by:

- Gonçalo Silva 115950
- Ivan Horoshko 120603

## The views

The explorer follows Shneiderman's mantra: _overview first, zoom and filter, then details on
demand_.

| View        | What it shows                                                                                                                         |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **Map**     | The average of the chosen trait over the species in each 1° cell of the world. Zoom, move or jump to a region; click a cell.          |
| **Groups**  | Box plots of the trait for each group of birds (diet, lifestyle, habitat, migration…), with species as dots; click a group to filter. |
| **Compare** | Up to three species side by side: their ranges on a map, a star plot of their traits as percentiles, and a table of values.           |

The filters on the left (migration, lifestyle, diet) apply to Map and Groups. The right panel shows
the selected cell (its species and a histogram of the trait) or the selected species (photo, sound
and traits).

## How to run

Requirements:

- [Node.js](https://nodejs.org) 22 or newer (includes npm).
- An internet connection, for the bird photos, sounds, sonograms and fonts, which are loaded from
  other websites.

```sh
git clone https://github.com/ivan-horoshko/AVONET_Explorer.git
cd AVONET_Explorer
npm install      # install the dependencies
npm run dev      # start the development server
```

Then open the address printed in the terminal (usually <http://localhost:5173>). The pages do not
work when the HTML files are opened directly from disk.

The converted data in `public/data/` is already in the repository, so the original data files and API
keys are not needed to run the site.

### Other commands

| Command                | What it does                                                                           |
| ---------------------- | -------------------------------------------------------------------------------------- |
| `npm run build`        | Builds the site into `dist/` (static files, can be hosted anywhere)                    |
| `npm run preview`      | Serves the built `dist/` locally, to check the build                                   |
| `npm run data`         | Rebuilds `public/data/` from the original files (see [data/README.md](data/README.md)) |
| `npm run lint`         | Checks the code with ESLint                                                            |
| `npm run format`       | Formats the code with Prettier                                                         |
| `npm run format:check` | Checks the formatting without changing any file                                        |

`public/data/sounds.json` (one xeno-canto recording per species) is built separately, with Python 3
and your own [xeno-canto API](https://xeno-canto.org/explore/api) key. It takes hours, and can be
stopped and resumed (see [data/README.md](data/README.md)):

```sh
XENO_CANTO_API_KEY=… python3 scripts/fetch-sounds.py
```

### Deployment

Every push to `main` builds the site and publishes it to GitHub Pages
([.github/workflows/deploy.yml](.github/workflows/deploy.yml)).

## Project structure

```
AVONET_Explorer/
├── index.html               # Home page
├── explore.html             # Explorer page (the visualizations)
├── about.html               # About page (data source, methods, limitations, credits)
├── package.json             # npm scripts and dependencies
├── vite.config.js           # Vite build config (three pages, relative paths)
├── eslint.config.js         # Linting rules
├── .prettierrc              # Code formatting rules
├── .github/workflows/       # Deployment to GitHub Pages
├── demo/                    # Video demo
├── data/
│   ├── AVONET1_BirdLife.csv # Main AVONET table (one row per species)
│   ├── README.md            # Data source, how it is prepared, output file formats
│   ├── logo*.jp*g           # Original images of the logos
│   ├── sounds-report.txt    # Summary of the recordings found by fetch-sounds.py
│   ├── sounds-unmatched.csv # Species without a usable recording
│   └── raw/                 # Large files from ELEData.zip (not in git)
├── scripts/
│   ├── prepare-data.js      # Converts data/ into compact files in public/data/
│   └── fetch-sounds.py      # Looks up one xeno-canto recording per species (sounds.json)
├── public/
│   ├── data/                # Converted data, photo list and sound links loaded by the browser
│   ├── icons/               # Icons
│   └── images/              # Logos; home/ has screenshots, prototypes/ the hand-drawn sketches
└── src/
    ├── main.js              # Entry point of the explorer: creates the parts and connects them
    ├── about.js             # About page: shows a sketch bigger when clicked
    ├── state.js             # State shared between the parts (e.g. the selected species)
    ├── data/
    │   ├── load.js          # Loads the files in public/data/
    │   ├── aggregate.js     # Trait average and species count per map cell
    │   ├── fields.js        # Labels and units of the species fields
    │   ├── filters.js       # The "Species shown" filters
    │   └── islands.js       # Names of some island groups, shown with the country
    ├── components/
    │   ├── tabs.js          # Tab switching (views and details)
    │   ├── detailsPanel.js  # Opens and closes the right (Details) panel
    │   ├── search.js        # Species search with suggestions and "+" (add to comparison)
    │   ├── help.js          # "?" buttons with a short explanation
    │   ├── filters.js       # Sidebar › Species shown (Migration, Lifestyle, Diet)
    │   ├── comparisonList.js # Sidebar › Comparison (species compared, remove)
    │   ├── histogram.js     # Details › Cell histogram (click a bar to zoom into its range)
    │   ├── rangeMap.js      # Compare › range map (zoom, pan, hover a cell)
    │   ├── resize.js        # Redraws a chart once its size stops changing
    │   └── tooltip.js       # Tooltip shared by the views
    ├── panels/
    │   ├── cellPanel.js     # Details › Cell
    │   └── speciesPanel.js  # Details › Species (card of the selected species)
    ├── views/
    │   ├── mapView.js       # Map tab (trait across the world)
    │   ├── groupView.js     # Groups tab (trait across groups)
    │   └── compareView.js   # Compare tab (species comparison)
    ├── utils/
    │   ├── format.js        # Number and unit formatting
    │   ├── session.js       # Remembers the choices for a page refresh
    │   ├── photo.js         # Species photos (Avicommons) and their credit line
    │   └── sound.js         # Species sound player (xeno-canto) and its credit line
    └── styles/
        ├── variables.css    # Colours, fonts and sizes
        ├── main.css         # Page and component styles
        ├── theme.css        # Visual style on top of the layout
        ├── explore.css      # Explorer page only
        └── home.css         # Home page only
```

## Data

- Bird traits: AVONET. Tobias, J. A. et al. (2022). AVONET: morphological, ecological and
  geographical data for all birds. _Ecology Letters_ 25: 581–597.
  <https://doi.org/10.1111/ele.13898>
- Ranges: BirdLife International species distribution maps (2019), as provided in the AVONET data
  package.

Details in [data/README.md](data/README.md).

## External code, libraries and assets

Code:

- Box plots (`src/views/groupView.js`) adapted from the D3 Graph Gallery,
  [Boxplot with individual points](https://d3-graph-gallery.com/graph/boxplot_show_individual_points.html).

Libraries (installed by `npm install`):

- [d3.js](https://d3js.org) v7: scales, axes, statistics and drawing.
- [topojson-client](https://github.com/topojson/topojson-client) and
  [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth): map outlines.
- [shapefile](https://github.com/mbostock/shapefile): reads the grid in `npm run data`.
- Development tools: [Vite](https://vite.dev), [ESLint](https://eslint.org) and
  [Prettier](https://prettier.io).

Assets and services:

- Bird photos: [Avicommons](https://avicommons.org), each under its own Creative Commons licence,
  shown with the photographer's name.
- Bird sounds: links to recordings on [xeno-canto](https://xeno-canto.org) (API v3), each under its
  own Creative Commons licence (stored in `sounds.json`), shown with the recordist's name.
- Map colours (YlGnBu): [ColorBrewer](https://colorbrewer2.org).
- Fonts: Anton and Poppins, from [Google Fonts](https://fonts.google.com).
- Icons (`public/icons/`): [Icons8](https://icons8.com).

## Use of AI

We used Claude (Anthropic) as a programming assistant to write and review parts of the code (the data
scripts, the views and components, and the home page), to check the data processing, and to help with
the wording of explanations. The logos were AI-generated. We directed the design, made the
decisions, and reviewed and tested all of the code and text.
