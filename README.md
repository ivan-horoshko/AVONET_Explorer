# AVONET_Explorer

Visualization Assignment

Made by:

- Gonçalo Silva 115950
- Ivan Horoshko 120603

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
│   └── prepare-data.js      # Converts data/ into compact files in public/data/
├── public/
│   └── data/                # Converted data loaded by the browser
└── src/
    ├── main.js              # Entry point of the explorer
    ├── state.js             # State shared between views
    ├── data/
    │   ├── load.js          # Loads the files in public/data/
    │   └── aggregate.js     # Mean trait value per map cell
    ├── views/
    │   ├── mapView.js       # World map (trait across the world)
    │   ├── groupView.js     # Box plots (trait across groups)
    │   └── compareView.js   # Species comparison
    ├── components/
    │   └── tooltip.js       # Tooltip shared by the views
    ├── utils/
    │   └── format.js        # Number and unit formatting
    └── styles/
        ├── variables.css    # Colours, fonts and sizes
        └── main.css         # Page and component styles
```
