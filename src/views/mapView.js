// View 1: world map of the grid cells, each coloured by the mean of the chosen trait over
// the filtered species present in it. Canvas + d3.zoom (scroll to zoom, drag to move).
import { geoNaturalEarth1, geoPath, select, zoom, zoomIdentity } from 'd3'
import { hideTooltip, moveTooltip, showTooltip } from '../components/tooltip.js'
import { getDerived } from '../data/aggregate.js'
import { onResize } from '../components/resize.js'
import { fmt, traitByKey } from '../utils/format.js'

// The base layer is rendered this much larger than the visible map on every side (as a fraction
// of its width/height), so panning shows already rendered map instead of blank edges.
const OVERSCAN = 0.3
// Browsers limit the size of a canvas (Safari: about 16.7 million pixels; past it nothing is
// drawn), so the margin shrinks on big or high-DPI screens to keep the base layer below this.
const MAX_BASE_PIXELS = 16e6
// A pan makes the base layer render again once this fraction of the extra margin is used up.
const REFRESH_AT = 0.7

// Milliseconds without zoom or pan events after which the map is rendered sharp again.
const SETTLE_MS = 120

// Land without data (no species there, or none left after the filters).
const NO_DATA = '#d3d8d5'

// Sequential blue ramp, light to dark (7 classes, as in the reference design).
const RAMP = ['#cddbff', '#a3b8f7', '#7d97ee', '#5872e0', '#4152cc', '#2e3492', '#1d1f66']

/** [west, south, east, north] boxes for the "Jump to" menu. */
const REGIONS = {
  World: null,
  'North America': [-170, 7, -50, 75],
  'South America': [-85, -57, -33, 13],
  Europe: [-12, 35, 40, 72],
  Africa: [-20, -36, 52, 38],
  Asia: [25, -10, 150, 78],
  Oceania: [110, -50, 180, 0],
  Antarctica: [-180, -90, 180, -60],
}

/**
 * @param {HTMLElement} container
 * @param {Object} data
 * @param {ReturnType<typeof import('../state.js').createState>} state
 */
export function create(container, data, state) {
  container.innerHTML = `
    <h2 class="view-title" id="map-title"></h2>
    <div class="map-toolbar">
      <div class="btn-group">
        <button type="button" class="ghost" id="zoom-in" aria-label="Zoom in">+</button>
        <button type="button" class="ghost" id="zoom-out" aria-label="Zoom out">−</button>
        <button type="button" class="ghost" id="zoom-reset">Reset</button>
      </div>
      <label class="inline">Jump to
        <select id="jump">
          <option value="">Region…</option>
          ${Object.keys(REGIONS)
            .map((r) => `<option>${r}</option>`)
            .join('')}
        </select>
      </label>
      <span class="hint">Scroll to zoom · drag to move · click a cell, Esc to deselect it</span>
      <span class="help">
        <button type="button" class="ghost round" id="help-btn" aria-expanded="false" aria-controls="help-pop">?</button>
        <div class="popover" id="help-pop" role="note" hidden>
          Each square is a 1° cell of the world. Its colour is the average of the chosen trait over the
          species living there (after the filters on the left). Click a cell to see its species and
          trait distribution; click a histogram bar to zoom into its range. Press Esc (or
          “All species” in the Cell tab) to deselect the cell.
        </div>
      </span>
    </div>
    <div class="map-stage"><div class="map-box"><canvas id="map" role="img" aria-label="World map of the average trait per grid cell"></canvas></div></div>
    <div class="map-legend" id="legend"></div>`

  const stage = container.querySelector('.map-stage')
  const box = container.querySelector('.map-box')
  const canvas = container.querySelector('#map')
  const ctx = canvas.getContext('2d')
  const legendEl = container.querySelector('#legend')
  const titleEl = container.querySelector('#map-title')

  // --- Geometry, built once: the projection and one Path2D per cell. ---
  const projection = geoNaturalEarth1()
  const path = geoPath(projection)
  let width = 0
  let height = 0
  // Projected corners of every cell (8 numbers each: x, y of the 4 corners). No Path2D per cell:
  // the cells are drawn through one combined path per colour (see classPaths) and the few that
  // are outlined get their path on demand (see cellPath).
  let corners = new Float32Array(0)
  let geometryVersion = 0
  let landPath = null
  let bordersPath = null
  let transform = zoomIdentity
  let hovered = -1
  let moving = false // a drag or a zoom gesture is in progress: no hover or tooltip
  let shownKey = ''

  // Cells grouped by their longitude column, for fast hit-testing.
  const columns = new Map()
  data.cells.forEach((c) => {
    const k = Math.floor(c.west)
    if (!columns.has(k)) columns.set(k, [])
    columns.get(k).push(c.id)
  })

  function buildGeometry() {
    projection.fitSize([width, height], { type: 'Sphere' })
    corners = new Float32Array(data.cells.length * 8)
    for (const c of data.cells) {
      const e = c.west + 1
      const pts = [
        [c.west, c.south],
        [c.west, c.north],
        [e, c.north],
        [e, c.south],
      ]
      for (let i = 0; i < 4; i++) {
        const [x, y] = projection(pts[i])
        corners[c.id * 8 + i * 2] = x
        corners[c.id * 8 + i * 2 + 1] = y
      }
    }
    geometryVersion++
    spherePath = new Path2D(path({ type: 'Sphere' }))
    landPath = new Path2D(path(data.world.land))
    bordersPath = new Path2D(path(data.world.borders))
  }

  /** Colour class (index in RAMP) of a cell mean. */
  function classOf(value, d) {
    let i = 0
    while (i < d.thresholds.length && value >= d.thresholds[i]) i++
    return i
  }

  /** The outline of one cell, built when needed (hover and selection). */
  function cellPath(c) {
    const p = new Path2D()
    p.moveTo(corners[c * 8], corners[c * 8 + 1])
    for (let i = 1; i < 4; i++) p.lineTo(corners[c * 8 + i * 2], corners[c * 8 + i * 2 + 1])
    p.closePath()
    return p
  }

  // One path per colour with all the cells of that colour, so a render is 7 fills and 7 strokes
  // instead of two canvas calls per cell. Rebuilt only when the data or the geometry change.
  let classCache = { derived: null, version: -1, paths: /** @type {Path2D[]} */ ([]) }
  function classPaths(d) {
    if (classCache.derived === d && classCache.version === geometryVersion) return classCache.paths
    const paths = RAMP.map(() => new Path2D())
    for (let c = 0; c < d.mean.length; c++) {
      const v = d.mean[c]
      if (Number.isNaN(v)) continue
      const p = paths[classOf(v, d)]
      const o = c * 8
      p.moveTo(corners[o], corners[o + 1])
      p.lineTo(corners[o + 2], corners[o + 3])
      p.lineTo(corners[o + 4], corners[o + 5])
      p.lineTo(corners[o + 6], corners[o + 7])
      p.closePath()
    }
    classCache = { derived: d, version: geometryVersion, paths }
    return paths
  }

  // The map is drawn in two layers. The base layer (sphere, cells, borders) is expensive, so it
  // is rendered to an offscreen canvas and only redrawn when the data, size or zoom change.
  // Hover and selection outlines are drawn over a copy of it, which is cheap.
  const base = document.createElement('canvas')
  const baseCtx = base.getContext('2d')
  let baseDirty = true
  let baseTransform = zoomIdentity // the zoom the base layer was rendered at
  let marginX = 0 // extra pixels of the base layer around the visible map
  let marginY = 0
  let frame = 0
  let settleTimer = 0
  let spherePath = null
  let ruleColor = '#ccc'

  /** Draw on the next animation frame (coalesces bursts of events). */
  function schedule() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        draw()
      })
  }

  /** The data or the size changed: the base layer must be rendered again. */
  function invalidate() {
    baseDirty = true
    schedule()
  }

  function renderBase() {
    const dpr = window.devicePixelRatio || 1
    const s = state.get()
    const d = getDerived(data, s)
    const k = transform.k

    baseCtx.setTransform(1, 0, 0, 1, 0, 0)
    baseCtx.clearRect(0, 0, base.width, base.height)
    // The visible map starts (marginX, marginY) inside the base layer.
    baseCtx.setTransform(dpr, 0, 0, dpr, dpr * marginX, dpr * marginY)
    baseCtx.save()
    baseCtx.translate(transform.x, transform.y)
    baseCtx.scale(k, k)

    baseCtx.lineWidth = 1 / k
    baseCtx.strokeStyle = ruleColor
    baseCtx.stroke(spherePath)

    // Land is filled grey first: whatever the cells do not cover has no data.
    baseCtx.fillStyle = NO_DATA
    baseCtx.fill(landPath)

    // Cells, one colour at a time. They are drawn without gaps; a hairline of the same colour
    // hides the anti-aliasing seams.
    baseCtx.lineWidth = 0.3 / k
    classPaths(d).forEach((p, i) => {
      baseCtx.fillStyle = RAMP[i]
      baseCtx.strokeStyle = RAMP[i]
      baseCtx.fill(p)
      baseCtx.stroke(p)
    })

    baseCtx.lineWidth = 0.5 / k
    baseCtx.strokeStyle = 'rgba(255,255,255,0.55)'
    baseCtx.stroke(bordersPath)
    baseCtx.stroke(landPath) // coastlines: the same line as the borders inside the countries
    baseCtx.restore()
    baseDirty = false
    baseTransform = transform
  }

  /**
   * Does the rendered base layer still cover the visible map? `use` is the fraction of the
   * extra margin that may be used (1 = until the very edge, less = refresh early).
   */
  function baseCovers(use) {
    const r = transform.k / baseTransform.k
    // The visible map, in the coordinates of the base layer's render.
    const left = (r * baseTransform.x - transform.x) / r
    const top = (r * baseTransform.y - transform.y) / r
    return (
      left >= -marginX * use &&
      top >= -marginY * use &&
      left + width / r <= width + marginX * use &&
      top + height / r <= height + marginY * use
    )
  }

  function draw() {
    if (!width) return
    // Panning: render again before the margin runs out, so no blank edge is ever seen. (While
    // zooming the settle timer does it, otherwise every frame would render.)
    const panning = Math.abs(transform.k - baseTransform.k) < 1e-6
    const hasMargin = marginX >= width * 0.1 // with no room to pan the settle timer does it
    if (!baseDirty && panning && hasMargin && !baseCovers(REFRESH_AT)) baseDirty = true
    if (baseDirty) renderBase()
    const dpr = window.devicePixelRatio || 1
    const s = state.get()

    // While zooming the base layer is not rendered again for each frame (that is ~19k cells plus
    // the outlines): the picture of the last render is moved and scaled to the current zoom. It
    // is only approximate (blurry when zoomed in), so a sharp render follows once the gesture
    // has paused (see the zoom handler).
    const r = transform.k / baseTransform.k
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.setTransform(
      r,
      0,
      0,
      r,
      dpr * (transform.x - r * (baseTransform.x + marginX)),
      dpr * (transform.y - r * (baseTransform.y + marginY)),
    )
    ctx.drawImage(base, 0, 0)

    // Hover and selection outlines.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.save()
    ctx.translate(transform.x, transform.y)
    ctx.scale(transform.k, transform.k)
    const outline = (c, color, w) => {
      if (c == null || c < 0) return
      ctx.lineWidth = w / transform.k
      ctx.strokeStyle = color
      ctx.stroke(cellPath(c))
    }
    outline(hovered, '#ff9d00', 1.5)
    outline(s.selectedCell, '#e8261c', 2)
    ctx.restore()
  }

  function drawLegend(s) {
    const d = getDerived(data, s)
    const labels = [d.extent[0], ...d.thresholds, d.extent[1]]
    titleEl.innerHTML = `<span>Average trait per cell</span> ${traitByKey(s.trait).label}`
    legendEl.innerHTML = `
      <p class="legend-title">Cell average, ${traitByKey(s.trait).label.toLowerCase()}</p>
      <div class="swatches">${RAMP.map((c) => `<i style="background:${c}"></i>`).join('')}</div>
      <div class="ticks">${labels.map((l) => `<span>${fmt(l)}</span>`).join('')}</div>
      <p class="no-data"><i style="background:${NO_DATA}"></i>No data</p>`
  }

  // --- Zoom and pan. ---
  // The "Jump to" menu keeps showing the chosen region while the map stays where it took it;
  // any other move of the map clears it: a drag or the wheel (the zoom event has a
  // sourceEvent; the jump and resizes have none) or the +, − and Reset buttons (see below).
  const clearJump = () => {
    if (jump.value !== '') jump.value = ''
  }
  const zoomBehavior = zoom()
    .scaleExtent([1, 60])
    .on('start', () => {
      moving = true
      hovered = -1
      hideTooltip()
      schedule() // removes the hover outline
    })
    .on('end', () => (moving = false))
    .on('zoom', (event) => {
      transform = event.transform
      if (event.sourceEvent) clearJump()
      schedule() // cheap: moves the last render
      clearTimeout(settleTimer)
      // Sharp render when the gesture pauses, but only if the picture is out of date: after a
      // pan the base layer is still exact, so there is nothing to do.
      settleTimer = setTimeout(() => {
        if (Math.abs(transform.k - baseTransform.k) > 1e-6 || !baseCovers(0.5)) invalidate()
      }, SETTLE_MS)
    })
  const sel = select(canvas)
  sel.call(zoomBehavior).on('dblclick.zoom', null)

  function constrain() {
    zoomBehavior.translateExtent([
      [0, 0],
      [width, height],
    ])
    zoomBehavior.extent([
      [0, 0],
      [width, height],
    ])
  }

  container
    .querySelector('#zoom-in')
    .addEventListener('click', () => {
      clearJump()
      sel.transition().duration(250).call(zoomBehavior.scaleBy, 1.6)
    })
  container.querySelector('#zoom-out').addEventListener('click', () => {
    clearJump()
    sel
      .transition()
      .duration(250)
      .call(zoomBehavior.scaleBy, 1 / 1.6)
  })
  container
    .querySelector('#zoom-reset')
    .addEventListener('click', () => {
      clearJump()
      sel.transition().duration(400).call(zoomBehavior.transform, zoomIdentity)
    })

  const jump = container.querySelector('#jump')
  jump.addEventListener('change', () => {
    const region = REGIONS[jump.value]
    if (jump.value === '') return
    let target = zoomIdentity
    let duration = 500
    if (region) {
      const [w, s, e, n] = region
      const pts = [
        [w, s],
        [w, n],
        [e, n],
        [e, s],
      ].map((p) => projection(p))
      const x0 = Math.min(...pts.map((p) => p[0]))
      const x1 = Math.max(...pts.map((p) => p[0]))
      const y0 = Math.min(...pts.map((p) => p[1]))
      const y1 = Math.max(...pts.map((p) => p[1]))
      const k = Math.min(60, 0.9 / Math.max((x1 - x0) / width, (y1 - y0) / height))
      target = zoomIdentity
        .translate(width / 2, height / 2)
        .scale(k)
        .translate(-(x0 + x1) / 2, -(y0 + y1) / 2)
      duration = 600
    }
    sel.transition().duration(duration).call(zoomBehavior.transform, target)
  })

  // Help popover.
  const helpBtn = container.querySelector('#help-btn')
  const helpPop = container.querySelector('#help-pop')
  helpBtn.addEventListener('click', () => {
    helpPop.hidden = !helpPop.hidden
    helpBtn.setAttribute('aria-expanded', String(!helpPop.hidden))
  })
  const onKeydown = (e) => {
    if (e.key === 'Escape') {
      helpPop.hidden = true
      helpBtn.setAttribute('aria-expanded', 'false')
    }
  }
  document.addEventListener('keydown', onKeydown)

  // --- Hit-testing: mouse -> cell. ---
  function cellAt(event) {
    const rect = canvas.getBoundingClientRect()
    const [bx, by] = transform.invert([event.clientX - rect.left, event.clientY - rect.top])
    const lonLat = projection.invert([bx, by])
    if (!lonLat) return -1
    const [lon, lat] = lonLat
    // The inverse also answers for points outside the outline of the world (the corners);
    // projecting the result again lands elsewhere there, so reject those points.
    const back = projection([lon, lat])
    if (!back || Math.hypot(back[0] - bx, back[1] - by) > 1) return -1
    const list = columns.get(Math.floor(lon))
    if (!list) return -1
    for (const id of list) {
      const c = data.cells[id]
      if (lat >= c.south && lat < c.north) return id
    }
    return -1
  }

  const cellTip = (id) => {
    const s = state.get()
    const d = getDerived(data, s)
    const c = data.cells[id]
    const trait = traitByKey(s.trait)
    const countries = c.countries.length ? c.countries.slice(0, 3).join(', ') : 'Open land'
    return Number.isNaN(d.mean[id])
      ? `<strong>${countries}</strong><br>No species match the filters`
      : `<strong>${countries}</strong><br>${d.count[id]} species<br>Mean ${trait.short}: ${fmt(d.mean[id])}`
  }

  canvas.addEventListener('mousemove', (event) => {
    if (moving) return
    const id = cellAt(event)
    const d = getDerived(data, state.get())
    const next = id >= 0 && !Number.isNaN(d.mean[id]) ? id : -1
    if (next !== hovered) {
      // A different cell: redraw the outline and rebuild the tooltip.
      hovered = next
      draw()
      if (next >= 0) showTooltip(event, cellTip(next))
      else hideTooltip()
    } else if (next >= 0) moveTooltip(event) // same cell: the tooltip only follows the mouse
  })
  canvas.addEventListener('mouseleave', () => {
    hovered = -1
    hideTooltip()
    draw()
  })
  canvas.addEventListener('click', (event) => {
    const id = cellAt(event)
    const d = getDerived(data, state.get())
    if (id >= 0 && !Number.isNaN(d.mean[id]))
      state.set({ selectedCell: state.get().selectedCell === id ? null : id })
    else if (state.get().selectedCell != null) state.set({ selectedCell: null }) // empty spot
  })
  // The space around the map also deselects.
  stage.addEventListener('click', (event) => {
    if (event.target === stage && state.get().selectedCell != null) state.set({ selectedCell: null })
  })

  // --- Sizing. ---
  let sizedDpr = 0
  function resize() {
    // The map fills the free space under the toolbar (the legend stays visible below it),
    // keeping its aspect ratio.
    const r = stage.getBoundingClientRect()
    if (!r.width || !r.height) return
    const dpr = window.devicePixelRatio || 1
    const newWidth = Math.max(1, Math.floor(Math.min(r.width, r.height * 1.95)))
    const newHeight = Math.round(newWidth / 1.95)
    // Resizing `box` does not change the stage, but skip the expensive geometry build anyway
    // when nothing changed.
    if (newWidth === width && newHeight === height && dpr === sizedDpr) return
    const oldWidth = width
    width = newWidth
    height = newHeight
    sizedDpr = dpr
    // Read here, not on every render: reading a style forces the browser to recalculate them.
    ruleColor = getComputedStyle(container).getPropertyValue('--rule').trim() || '#ccc'
    box.style.width = `${width}px`
    box.style.height = `${height}px`
    canvas.width = width * dpr
    canvas.height = height * dpr
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    // Margin around the visible map, reduced if the base layer would be too big for a canvas.
    const fits = Math.sqrt(MAX_BASE_PIXELS / (width * height * dpr * dpr)) // allowed growth
    const overscan = Math.max(0, Math.min(OVERSCAN, (fits - 1) / 2))
    marginX = Math.round(width * overscan)
    marginY = Math.round(height * overscan)
    base.width = (width + 2 * marginX) * dpr
    base.height = (height + 2 * marginY) * dpr
    baseDirty = true
    constrain()
    // The zoom is in pixels of the old size: scale it, so the same part of the map stays in view.
    if (oldWidth) {
      const f = width / oldWidth
      const t = transform
      sel.call(zoomBehavior.transform, zoomIdentity.translate(t.x * f, t.y * f).scale(t.k))
    }
    buildGeometry()
    draw()
  }
  const stopResize = onResize(stage, resize)

  return {
    /** @param {import('../state.js').AppState} s */
    update(s) {
      if (!width) resize()
      // Selecting a cell only moves an outline; the base layer needs redrawing only when the
      // trait or the filters change.
      const key = JSON.stringify([s.trait, s.filters])
      if (key === shownKey) return draw()
      shownKey = key
      drawLegend(s)
      invalidate()
    },

    /** Releases what the map registered outside its own container. */
    destroy() {
      document.removeEventListener('keydown', onKeydown)
      stopResize()
      clearTimeout(settleTimer)
      cancelAnimationFrame(frame)
      hideTooltip()
    },
  }
}
