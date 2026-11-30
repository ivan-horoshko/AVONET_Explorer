# AVONET_Explorer

Visualization Assignment

Made by:

- Gonçalo Silva 115950
- Ivan Horoshko 120603

## How to run

Requirements: [Node.js](https://nodejs.org) 22 or newer (includes npm).

```sh
git clone git@github.com:ivan-horoshko/AVONET_Explorer.git
cd AVONET_Explorer
npm install      # install the dependencies
npm run dev      # start the development server
```

Then open the address printed in the terminal (usually <http://localhost:5173>).

The converted data in `public/data/` is already in the repository, so the original data files are
not needed to run the site.

### Other commands

| Command                                                | What it does                                                                                                                                                               |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                                        | Builds the site into `dist/` (static files, can be hosted anywhere)                                                                                                        |
| `npm run preview`                                      | Serves the built `dist/` locally, to check the build                                                                                                                       |
| `npm run data`                                         | Rebuilds `public/data/` from the original files (see [data/README.md](data/README.md))                                                                                     |
| `npm run lint`                                         | Checks the code with ESLint                                                                                                                                                |
| `XENO_CANTO_API_KEY=… python3 scripts/fetch-sounds.py` | Builds `public/data/sounds.json` (one xeno-canto recording per species; needs your API key, takes hours, can be stopped and resumed; see [data/README.md](data/README.md)) |
| `npm run format`                                       | Formats the code with Prettier                                                                                                                                             |

## Project structure

```
AVONET_Explorer/
├── index.html               # Home page
├── explore.html             # Explorer page (the visualizations)
├── about.html               # About page (data source, methods, credits)
├── package.json             # npm scripts and dependencies
├── vite.config.js           # Vite build config (three pages, relative paths)
├── eslint.config.js         # Linting rules
├── .prettierrc              # Code formatting rules
├── data/
│   ├── AVONET1_BirdLife.csv # Main AVONET table (one row per species)
│   ├── README.md            # Data source and how to get the raw files
│   └── raw/                 # Large files from ELEData.zip (not in git)
├── scripts/
│   ├── prepare-data.js      # Converts data/ into compact files in public/data/
│   └── fetch-sounds.py      # Looks up one xeno-canto recording per species (sounds.json)
├── public/
│   ├── data/                # Converted data loaded by the browser
│   └── images/              # Logos; home/ has the screenshots of the home page
└── src/
    ├── main.js              # Entry point of the explorer: creates the parts and connects them
    ├── state.js             # State shared between the parts (e.g. the selected species)
    ├── data/
    │   ├── load.js          # Loads the files in public/data/
    │   ├── fields.js        # Labels and units of the species fields
    │   └── islands.js       # Names of some island groups, shown with the country
    ├── components/
    │   ├── tabs.js          # Tab switching (views and details)
    │   ├── detailsPanel.js  # Opens and closes the right (Details) panel
    │   ├── search.js        # Species search with suggestions and "+" (add to comparison)
    │   ├── help.js          # "?" buttons with a short explanation (Compare)
    │   ├── filters.js       # Sidebar › Species shown (Migration, Lifestyle, Diet)
    │   ├── comparisonList.js # Sidebar › Comparison (species compared, remove)
    │   ├── rangeMap.js      # Compare › range map (zoom, pan, hover a cell)
    │   ├── resize.js        # Redraw a chart once its size stops changing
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
        ├── theme.css        # Visual style on top of the layout
        ├── main.css         # Page and component styles
        └── home.css         # Home page only
```

## External code and libraries

- Icons (`public/icons/`): [Icons8](https://icons8.com).
- [d3.js](https://d3js.org) v7: scales, axes, statistics and drawing.
- [topojson-client](https://github.com/topojson/topojson-client) and
  [world-atlas](https://github.com/topojson/world-atlas) (Natural Earth): map outlines.
- Bird sounds: links to recordings on [xeno-canto](https://xeno-canto.org) (API v3), each under
  its own Creative Commons licence (stored in `sounds.json`, to be credited with the recordist).
- Box plots (`src/views/groupView.js`) adapted from the D3 Graph Gallery,
  [Boxplot with individual points](https://d3-graph-gallery.com/graph/boxplot_show_individual_points.html).
