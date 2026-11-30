// Compare › Geographic ranges: the ranges of the compared species on a canvas map, with a legend.
// - Cells of one species only are filled with its colour; cells shared by two species are striped
//   in the pair's colours; cells shared by all three are dark grey.
// - Legend: hover a row to highlight those cells; click it to keep the highlight and zoom to them
//   (click again to return to the full view).
// - Zoom with Ctrl + scroll (⌘ on a Mac) or the +/− buttons, out as far as the whole world;
//   drag to move, Reset to go back to the view of the ranges.
// - Looks like the Map view: same projection, grey land, white borders over the cells.
// - Hovering a cell shows where it is and which of the compared species occur there.
import * as d3 from 'd3'
import { helpButton } from './help.js'
import { showTooltip, hideTooltip } from './tooltip.js'

const MAX_ZOOM = 20
const STRIPE = 4 // width of each stripe (cells shared by two species), in screen pixels
const FADED = 0.35 // opacity of the other cells while a legend row is highlighted
const LAND = '#d3d8d5' // same grey as the land of the Map view (NO_DATA in mapView.js)
const IS_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)
const MODIFIER = IS_MAC ? '⌘' : 'Ctrl'

// Text of the "?" of the map.
const RANGES_HELP = `<p>Each square is a 1° cell of the world (the same grid as the Map view)
  where the species occurs, according to the BirdLife International range maps used by AVONET.</p>
  <p>Each species has its colour. A cell shared by two species is striped in both colours; one
  shared by all three is dark grey.</p>
  <p>Hover a cell for its countries and species. Hover a legend row to highlight those cells,
  and click it to zoom to them. ${MODIFIER} + scroll zooms (out to the whole world), drag moves
  the map, and Reset returns to the view of the ranges.</p>`

/**
 * @param {HTMLElement} section  Empty element to fill with the map and its legend.
 * @param {Object} data
 * @param {string[]} colorVars   CSS variable of each colour slot, e.g. ['--a', '--b', '--ab'].
 */
export function createRangeMap(section, data, colorVars) {
  section.innerHTML = `
    <div class="map-head">
      <div class="section-head">
        <h3 class="subhead">Geographic ranges</h3>
        ${helpButton('ranges-help', 'About the range map', RANGES_HELP)}
      </div>
      <div class="zoom-buttons">
        <button type="button" class="zoom-in" aria-label="Zoom in">+</button>
        <button type="button" class="zoom-out" aria-label="Zoom out">−</button>
        <button type="button" class="zoom-reset">Reset</button>
      </div>
      <span class="hint">${MODIFIER} + scroll to zoom · drag to move · hover a legend row to
        highlight, click to zoom to it</span>
    </div>
    <div class="range-wrap">
      <canvas role="img" aria-label="Map of the species' ranges"></canvas>
      <div class="zoom-hint" aria-hidden="true">Hold <kbd>${MODIFIER}</kbd> and scroll to zoom the map</div>
    </div>
    <div class="range-legend"></div>`

  const wrap = section.querySelector('.range-wrap')
  const canvas = section.querySelector('canvas')
  const ctx = canvas.getContext('2d')
  const resetButton = section.querySelector('.zoom-reset')
  const zoomHint = section.querySelector('.zoom-hint')
  const legend = section.querySelector('.range-legend')

  let entries = [] // the compared species: [{ species, slot }]
  let width = 0
  let height = 0
  let projection = null
  let shapes = null // background Path2D shapes in map pixels, built by layout()
  let groups = new Map() // legend key ('0', '01', '012'…) -> { slots, cells, shape }
  let owners = new Map() // cell id -> the entries whose range contains it
  let highlighted = null // legend key kept highlighted (clicked)
  let hovered = null // legend key under the mouse
  let transform = d3.zoomIdentity // current zoom: scale k and shift (x, y)
  let minZoom = 1 // scale at which the whole world fits (set by layout())

  // Cells grouped by their west edge (a whole number of degrees), to find the cell under the mouse.
  const cellsByColumn = d3.group(data.cells, (c) => c.west)

  // d3.zoom turns mouse wheel and drag events into a transform (k, x, y).
  const zoom = d3
    .zoom()
    .scaleExtent([1, MAX_ZOOM])
    // A plain scroll scrolls the page; the map only zooms while Ctrl (or ⌘) is held.
    .filter((event) => (event.type === 'wheel' ? event.ctrlKey || event.metaKey : !event.button))
    // How much one scroll step zooms. d3's default zooms 10× faster when Ctrl is held (for
    // touchpad pinching); since we require Ctrl for the wheel, use the normal speed instead.
    .wheelDelta(
      (event) => -event.deltaY * (event.deltaMode === 1 ? 0.05 : event.deltaMode ? 1 : 0.002),
    )
    .on('zoom', (event) => {
      transform = event.transform
      hideTooltip()
      paint()
    })
  const canvasSelection = d3.select(canvas)
  canvasSelection.call(zoom).on('dblclick.zoom', null)

  section.querySelector('.zoom-in').addEventListener('click', () => {
    canvasSelection.transition().duration(250).call(zoom.scaleBy, 1.6)
  })
  section.querySelector('.zoom-out').addEventListener('click', () => {
    canvasSelection
      .transition()
      .duration(250)
      .call(zoom.scaleBy, 1 / 1.6)
  })
  resetButton.addEventListener('click', () => zoomToAll())

  // A plain scroll over the map: briefly explain how to zoom.
  let hintTimer = 0
  canvas.addEventListener(
    'wheel',
    (event) => {
      if (event.ctrlKey || event.metaKey) return
      zoomHint.classList.add('show')
      clearTimeout(hintTimer)
      hintTimer = setTimeout(() => zoomHint.classList.remove('show'), 1200)
    },
    { passive: true },
  )

  canvas.addEventListener('mousemove', showCell)
  canvas.addEventListener('mouseleave', hideTooltip)

  // New list of compared species: rebuild everything and reset the zoom and highlight.
  function update(newEntries) {
    entries = newEntries
    highlighted = null
    hovered = null
    layout()
  }

  // Sizes the canvas, fits the projection, builds the shapes and the legend.
  function layout() {
    width = wrap.clientWidth
    if (width === 0) return // the Compare tab is hidden
    height = Math.round(width * Math.min(0.52, 460 / width))

    // A canvas is a grid of pixels: on high-resolution screens it needs more pixels than its
    // size on the page (devicePixelRatio), otherwise it looks blurry.
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    canvas.style.height = `${height}px`

    // Which compared species occur in each cell, and the legend groups: the cells of one species
    // only ('0', '1', '2'), of a pair ('01', '02', '12') or of all three ('012').
    owners = new Map()
    for (const entry of entries) {
      for (const c of entry.species.cells) {
        if (!owners.has(c)) owners.set(c, [])
        owners.get(c).push(entry)
      }
    }
    const cellsByGroup = d3.group(owners.keys(), (c) => groupKey(owners.get(c)))

    projection = d3.geoNaturalEarth1().fitExtent(
      [
        [6, 6],
        [width - 6, height - 6],
      ],
      areaAround([...owners.keys()]),
    )
    const path = d3.geoPath(projection)
    shapes = {
      sphere: new Path2D(path({ type: 'Sphere' })),
      land: new Path2D(path(data.world.land)),
      // Coastlines and borders between countries.
      outlines: new Path2D(path(data.world.land) + path(data.world.borders)),
    }
    groups = new Map(
      Array.from(cellsByGroup, ([key, cells]) => [
        key,
        { slots: key.split('').map(Number), cells, shape: cellsShape(cells) },
      ]),
    )

    renderLegend()

    // Reset the zoom; this calls the 'zoom' listener above, which paints the map.
    zoom.extent([
      [0, 0],
      [width, height],
    ])
    // The identity transform shows the ranges. The world (the projected sphere) is usually
    // bigger than that: allow zooming out until it fits, and moving anywhere on it.
    const [[x0, y0], [x1, y1]] = path.bounds({ type: 'Sphere' })
    minZoom = Math.min(1, width / (x1 - x0), height / (y1 - y0))
    zoom.scaleExtent([minZoom, MAX_ZOOM])
    zoom.translateExtent([
      [Math.min(0, x0), Math.min(0, y0)],
      [Math.max(width, x1), Math.max(height, y1)],
    ])
    canvasSelection.call(zoom.transform, d3.zoomIdentity)
  }

  // Area the map shows: a box around the cells with some margin (at least 50° × 30°), so that a
  // small range is not zoomed in too much. The whole world if there are no cells.
  function areaAround(cellIds) {
    if (cellIds.length === 0) return { type: 'Sphere' }
    const lons = cellIds.flatMap((c) => [data.cells[c].west, data.cells[c].west + 1])
    const lats = cellIds.flatMap((c) => [data.cells[c].south, data.cells[c].north])
    const [x0, x1] = d3.extent(lons)
    const [y0, y1] = d3.extent(lats)
    const midLon = (x0 + x1) / 2
    const midLat = (y0 + y1) / 2
    const halfW = Math.max(25, (x1 - x0) / 2 + 4)
    const halfH = Math.max(15, (y1 - y0) / 2 + 4)
    const west = Math.max(-180, midLon - halfW)
    const east = Math.min(180, midLon + halfW)
    const south = Math.max(-89, midLat - halfH)
    const north = Math.min(89, midLat + halfH)
    return {
      type: 'MultiPoint',
      coordinates: [
        [west, south],
        [east, north],
        [midLon, south],
        [midLon, north],
      ],
    }
  }

  // One shape with a rectangle per cell (its four corners projected).
  function cellsShape(cellIds) {
    const shape = new Path2D()
    for (const c of cellIds) {
      const { west, south, north } = data.cells[c]
      const corners = [
        [west, south],
        [west + 1, south],
        [west + 1, north],
        [west, north],
      ].map((corner) => projection(corner))
      shape.moveTo(...corners[0])
      for (const corner of corners.slice(1)) shape.lineTo(...corner)
      shape.closePath()
    }
    return shape
  }

  // Draws everything with the current zoom.
  function paint() {
    if (!shapes) return
    const dpr = window.devicePixelRatio || 1
    const { k, x, y } = transform
    const mapPixels = () => ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * x, dpr * y) // zoomed
    const screenPixels = () => ctx.setTransform(dpr, 0, 0, dpr, 0, 0) // not zoomed

    screenPixels()
    ctx.clearRect(0, 0, width, height)

    // Background: the outline of the globe and the land.
    mapPixels()
    ctx.lineWidth = 1 / k // keep lines equally thin at any zoom
    ctx.strokeStyle = cssColor('--rule')
    ctx.stroke(shapes.sphere)
    ctx.fillStyle = LAND
    ctx.fill(shapes.land)

    // The groups of cells. When a legend row is highlighted, the other groups are faded.
    const active = hovered ?? highlighted
    for (const [key, group] of groups) {
      ctx.globalAlpha = active !== null && key !== active ? FADED : 1
      mapPixels()
      if (group.slots.length === 1) {
        ctx.fillStyle = cssColor(colorVars[group.slots[0]])
        ctx.fill(group.shape)
      } else if (group.slots.length === 3) {
        ctx.fillStyle = cssColor('--ink-2')
        ctx.fill(group.shape)
      } else {
        // A pair: diagonal stripes in its two colours, drawn only inside the cells (clip).
        ctx.save()
        ctx.clip(group.shape)
        screenPixels() // stripes keep the same width at any zoom
        const colors = group.slots.map((slot) => cssColor(colorVars[slot]))
        for (let sx = -height - 2 * STRIPE, j = 0; sx < width + 2 * STRIPE; sx += STRIPE, j++) {
          ctx.fillStyle = colors[j % 2]
          ctx.beginPath()
          ctx.moveTo(sx, height)
          ctx.lineTo(sx + STRIPE + 0.5, height)
          ctx.lineTo(sx + STRIPE + 0.5 + height, 0)
          ctx.lineTo(sx + height, 0)
          ctx.closePath()
          ctx.fill()
        }
        ctx.restore()
      }
    }
    ctx.globalAlpha = 1

    // Outlines on top: the same white borders as in the Map view.
    mapPixels()
    ctx.lineWidth = 0.9 / k
    ctx.strokeStyle = '#fff'
    ctx.stroke(shapes.outlines)

    resetButton.disabled = k === 1 && x === 0 && y === 0
  }

  // Zoom (animated) to the cells of a legend group.
  function zoomToGroup(key) {
    const corners = groups.get(key).cells.flatMap((c) => {
      const { west, south, north } = data.cells[c]
      return [projection([west, south]), projection([west + 1, north])]
    })
    const [x0, x1] = d3.extent(corners, (p) => p[0])
    const [y0, y1] = d3.extent(corners, (p) => p[1])
    const fit = 0.85 / Math.max((x1 - x0) / width, (y1 - y0) / height)
    const k = Math.max(minZoom, Math.min(MAX_ZOOM, fit))
    // Move the centre of those cells to the centre of the map, at scale k.
    const target = d3.zoomIdentity
      .translate(width / 2, height / 2)
      .scale(k)
      .translate(-(x0 + x1) / 2, -(y0 + y1) / 2)
    canvasSelection.transition().duration(600).call(zoom.transform, target)
  }

  function zoomToAll() {
    canvasSelection.transition().duration(400).call(zoom.transform, d3.zoomIdentity)
  }

  // Legend: "Only one species" (one row per species) and "Shared" (each pair, and all three).
  function renderLegend() {
    const count = (key) => groups.get(key)?.cells.length ?? 0

    const singles = entries.map((entry) => {
      const key = groupKey([entry])
      const zero = entry.species.cells.length ? '0 cells' : 'no range data'
      const swatch = `background: var(${colorVars[entry.slot]})`
      return legendRow(key, count(key), swatch, `<i>${entry.species.name}</i>`, zero)
    })

    const sets = []
    for (let a = 0; a < entries.length; a++) {
      for (let b = a + 1; b < entries.length; b++) sets.push([entries[a], entries[b]])
    }
    if (entries.length === 3) sets.push(entries)
    const shared = sets.map((set) => {
      const key = groupKey(set)
      const swatch =
        set.length === 3
          ? 'background: var(--ink-2)'
          : `background: ${stripes(set.map((e) => colorVars[e.slot]))}`
      const label =
        set.length === 3 ? 'All three' : set.map((e) => `<i>${e.species.name}</i>`).join(' &amp; ')
      return legendRow(key, count(key), swatch, label, 'no overlap')
    })

    const sharedTitle =
      entries.length === 3 ? 'Shared (pairs striped, all three dark grey)' : 'Shared (striped)'
    legend.innerHTML = `
      <div class="legend-column">
        <span class="legend-title">Only one species</span>${singles.join('')}
      </div>
      ${
        shared.length
          ? `<div class="legend-column">
              <span class="legend-title">${sharedTitle}</span>${shared.join('')}
            </div>`
          : ''
      }`

    // Rows with cells: hover highlights them, click keeps the highlight and zooms to them.
    for (const element of legend.querySelectorAll('.legend-row[data-key]')) {
      const key = element.dataset.key
      element.addEventListener('mouseenter', () => {
        hovered = key
        paint()
      })
      element.addEventListener('mouseleave', () => {
        hovered = null
        paint()
      })
      const toggle = () => {
        highlighted = highlighted === key ? null : key
        hovered = null
        for (const other of legend.querySelectorAll('.legend-row[data-key]')) {
          other.classList.toggle('on', other.dataset.key === highlighted)
          other.setAttribute('aria-pressed', other.dataset.key === highlighted)
        }
        if (highlighted) zoomToGroup(highlighted)
        else zoomToAll()
      }
      element.addEventListener('click', toggle)
      element.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          toggle()
        }
      })
    }
  }

  // Tooltip for the cell under the mouse.
  function showCell(event) {
    if (!projection) return
    // Mouse position -> undo the zoom -> undo the projection -> longitude and latitude.
    const lonLat = projection.invert(transform.invert(d3.pointer(event)))
    if (!lonLat) return hideTooltip()
    const [lon, lat] = lonLat
    const cell = (cellsByColumn.get(Math.floor(lon)) ?? []).find(
      (c) => lat >= c.south && lat < c.north,
    )
    if (!cell) return hideTooltip()

    const here = owners.get(cell.id) ?? []
    const where = [cell.countries.join(', '), formatPosition(cell)].filter(Boolean).join(' · ')
    showTooltip(
      event,
      `<b>${where}</b><br>${
        here.length
          ? here.map((e) => `<i>${e.species.name}</i>`).join('<br>')
          : 'None of the compared species'
      }`,
    )
  }

  // The panel was resized (or the layout changed): lay out again only if the width really
  // changed, because this also resets the zoom.
  function resize() {
    if (wrap.clientWidth !== width) layout()
  }

  return { update, resize }
}

// Legend key of a list of entries: their slots, sorted, e.g. [slot 2, slot 0] -> '02'.
function groupKey(list) {
  return list
    .map((e) => e.slot)
    .sort()
    .join('')
}

// One legend row: swatch, label and number of cells. Rows with cells can be hovered and clicked.
function legendRow(key, count, swatchStyle, label, zeroText) {
  const text = count
    ? `${count.toLocaleString('en-GB')} ${count === 1 ? 'cell' : 'cells'}`
    : zeroText
  const interactive = count
    ? `data-key="${key}" tabindex="0" role="button" aria-pressed="false"`
    : ''
  return `<div class="legend-row${count ? '' : ' none'}" ${interactive}>
    <span class="swatch" style="${swatchStyle}"></span><span>${label} · <b>${text}</b></span></div>`
}

// CSS diagonal stripes in two colours (CSS variables), for the legend swatch of a pair.
function stripes(colorVars) {
  const parts = colorVars.map((name, j) => `var(${name}) ${j * 3}px ${(j + 1) * 3}px`)
  return `repeating-linear-gradient(135deg, ${parts.join(', ')})`
}

// Centre of a cell as text, e.g. "38.5°N, 9.5°W".
function formatPosition(cell) {
  const lat = (cell.south + cell.north) / 2
  const lon = cell.west + 0.5
  const ns = lat >= 0 ? 'N' : 'S'
  const ew = lon >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(1)}°${ns}, ${Math.abs(lon).toFixed(1)}°${ew}`
}

// The current value of a CSS variable, e.g. cssColor('--a') -> '#2a78d6'.
function cssColor(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim()
}
