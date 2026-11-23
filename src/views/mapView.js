// View 1: world map of the grid cells, each coloured by the mean of the chosen trait over
// the filtered species present in it. Canvas + d3.zoom (scroll to zoom, drag to move).
import { geoNaturalEarth1, geoPath, select, zoom, zoomIdentity } from 'd3'
import { hideTooltip, showTooltip } from '../components/tooltip.js'
import { getDerived } from '../data/aggregate.js'
import { fmt, traitByKey } from '../utils/format.js'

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
      <span class="hint">Scroll to zoom · drag to move · click a cell</span>
      <span class="help">
        <button type="button" class="ghost round" id="help-btn" aria-expanded="false" aria-controls="help-pop">?</button>
        <div class="popover" id="help-pop" role="note" hidden>
          Each square is a 1° cell of the world. Its colour is the average of the chosen trait over the
          species living there (after the filters on the left). Click a cell to see its species and
          trait distribution; click a histogram bar to highlight cells in that range.
        </div>
      </span>
    </div>
    <div class="map-box"><canvas id="map" role="img" aria-label="World map of the average trait per grid cell"></canvas></div>
    <div class="map-legend" id="legend"></div>`

  const box = container.querySelector('.map-box')
  const canvas = container.querySelector('#map')
  const ctx = canvas.getContext('2d')
  const legendEl = container.querySelector('#legend')

  // --- Geometry, built once: the projection and one Path2D per cell. ---
  const projection = geoNaturalEarth1()
  const path = geoPath(projection)
  let width = 0
  let height = 0
  let cellPaths = []
  let cellX = new Float32Array(0) // projected position of each cell, for culling
  let cellY = new Float32Array(0)
  let landPath = null
  let bordersPath = null
  let transform = zoomIdentity
  let hovered = -1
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
    cellX = new Float32Array(data.cells.length)
    cellY = new Float32Array(data.cells.length)
    cellPaths = data.cells.map((c) => {
      const p = new Path2D()
      const e = c.west + 1
      const corners = [
        [c.west, c.south],
        [c.west, c.north],
        [e, c.north],
        [e, c.south],
      ].map((pt) => projection(pt))
      cellX[c.id] = corners[0][0]
      cellY[c.id] = corners[0][1]
      p.moveTo(...corners[0])
      for (const pt of corners.slice(1)) p.lineTo(...pt)
      p.closePath()
      return p
    })
    spherePath = new Path2D(path({ type: 'Sphere' }))
    landPath = new Path2D(path(data.world.land))
    bordersPath = new Path2D(path(data.world.borders))
  }

  function colorFor(value, d) {
    let i = 0
    while (i < d.thresholds.length && value >= d.thresholds[i]) i++
    return RAMP[i]
  }

  // The map is drawn in two layers. The base layer (sphere, cells, borders) is expensive, so it
  // is rendered to an offscreen canvas and only redrawn when the data, size or zoom change.
  // Hover and selection outlines are drawn over a copy of it, which is cheap.
  const base = document.createElement('canvas')
  const baseCtx = base.getContext('2d')
  let baseDirty = true
  let frame = 0
  let spherePath = null
  let ruleColor = '#ccc'

  /** Redraw the base layer on the next animation frame (coalesces zoom/state events). */
  function invalidate() {
    baseDirty = true
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        draw()
      })
  }

  function renderBase() {
    const dpr = window.devicePixelRatio || 1
    ruleColor = getComputedStyle(container).getPropertyValue('--rule').trim() || '#ccc'
    const s = state.get()
    const d = getDerived(data, s)
    const range = s.histRange
    const k = transform.k

    baseCtx.setTransform(dpr, 0, 0, dpr, 0, 0)
    baseCtx.clearRect(0, 0, width, height)
    baseCtx.save()
    baseCtx.translate(transform.x, transform.y)
    baseCtx.scale(k, k)

    baseCtx.lineWidth = 1 / k
    baseCtx.strokeStyle = ruleColor
    baseCtx.stroke(spherePath)

    // Only cells inside the visible part of the map (in unzoomed coordinates) are drawn.
    const margin = width / 100
    const x0 = -transform.x / k - margin
    const x1 = (width - transform.x) / k + margin
    const y0 = -transform.y / k - margin
    const y1 = (height - transform.y) / k + margin

    baseCtx.lineWidth = 0.3 / k
    for (let c = 0; c < cellPaths.length; c++) {
      const v = d.mean[c]
      if (Number.isNaN(v)) continue
      const x = cellX[c]
      const y = cellY[c]
      if (x < x0 || x > x1 || y < y0 || y > y1) continue
      const inRange = !range || (v >= range[0] && v <= range[1])
      baseCtx.globalAlpha = inRange ? 1 : 0.12
      baseCtx.fillStyle = colorFor(v, d)
      baseCtx.fill(cellPaths[c])
      // Cells are drawn without gaps; a hairline of the same colour hides anti-aliasing seams.
      baseCtx.strokeStyle = baseCtx.fillStyle
      baseCtx.stroke(cellPaths[c])
    }
    baseCtx.globalAlpha = 1

    baseCtx.lineWidth = 0.5 / k
    baseCtx.strokeStyle = 'rgba(255,255,255,0.55)'
    baseCtx.stroke(bordersPath)
    baseCtx.lineWidth = 0.4 / k
    baseCtx.strokeStyle = 'rgba(80,90,100,0.35)'
    baseCtx.stroke(landPath)
    baseCtx.restore()
    baseDirty = false
  }

  function draw() {
    if (!width) return
    if (baseDirty) renderBase()
    const dpr = window.devicePixelRatio || 1
    const s = state.get()

    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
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
      ctx.stroke(cellPaths[c])
    }
    outline(hovered, '#ff9d00', 1.5)
    outline(s.selectedCell, '#e8261c', 2)
    ctx.restore()
  }

  function drawLegend(s) {
    const d = getDerived(data, s)
    const labels = [d.extent[0], ...d.thresholds, d.extent[1]]
    legendEl.innerHTML = `
      <p class="legend-title">Cell average, ${traitByKey(s.trait).label.toLowerCase()}${
        s.histRange ? ` · highlighting ${fmt(s.histRange[0])} – ${fmt(s.histRange[1])}` : ''
      }</p>
      <div class="swatches">${RAMP.map((c) => `<i style="background:${c}"></i>`).join('')}</div>
      <div class="ticks">${labels.map((l) => `<span>${fmt(l)}</span>`).join('')}</div>`
  }

  // --- Zoom and pan. ---
  const zoomBehavior = zoom()
    .scaleExtent([1, 60])
    .on('zoom', (event) => {
      transform = event.transform
      invalidate()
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
    .addEventListener('click', () => sel.transition().duration(250).call(zoomBehavior.scaleBy, 1.6))
  container.querySelector('#zoom-out').addEventListener('click', () =>
    sel
      .transition()
      .duration(250)
      .call(zoomBehavior.scaleBy, 1 / 1.6),
  )
  container
    .querySelector('#zoom-reset')
    .addEventListener('click', () =>
      sel.transition().duration(400).call(zoomBehavior.transform, zoomIdentity),
    )

  const jump = container.querySelector('#jump')
  jump.addEventListener('change', () => {
    const box = REGIONS[jump.value]
    if (jump.value === '') return
    if (!box) {
      sel.transition().duration(500).call(zoomBehavior.transform, zoomIdentity)
    } else {
      const [w, s, e, n] = box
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
      const t = zoomIdentity
        .translate(width / 2, height / 2)
        .scale(k)
        .translate(-(x0 + x1) / 2, -(y0 + y1) / 2)
      sel.transition().duration(600).call(zoomBehavior.transform, t)
    }
    jump.value = ''
  })

  // Help popover.
  const helpBtn = container.querySelector('#help-btn')
  const helpPop = container.querySelector('#help-pop')
  helpBtn.addEventListener('click', () => {
    helpPop.hidden = !helpPop.hidden
    helpBtn.setAttribute('aria-expanded', String(!helpPop.hidden))
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      helpPop.hidden = true
      helpBtn.setAttribute('aria-expanded', 'false')
    }
  })

  // --- Hit-testing: mouse -> cell. ---
  function cellAt(event) {
    const rect = canvas.getBoundingClientRect()
    const [bx, by] = transform.invert([event.clientX - rect.left, event.clientY - rect.top])
    const lonLat = projection.invert([bx, by])
    if (!lonLat) return -1
    const [lon, lat] = lonLat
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
    const id = cellAt(event)
    const d = getDerived(data, state.get())
    const next = id >= 0 && !Number.isNaN(d.mean[id]) ? id : -1
    if (next !== hovered) {
      hovered = next
      draw()
    }
    if (next >= 0) {
      showTooltip(event, cellTip(next))
    } else hideTooltip()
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
  })

  // --- Sizing. ---
  function resize() {
    const r = box.getBoundingClientRect()
    if (!r.width) return
    width = Math.round(r.width)
    height = Math.round(width / 1.95)
    box.style.height = `${height}px`
    const dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr
    canvas.height = height * dpr
    canvas.style.width = `${width}px`
    canvas.style.height = `${height}px`
    base.width = canvas.width
    base.height = canvas.height
    baseDirty = true
    constrain()
    buildGeometry()
    draw()
  }
  new ResizeObserver(resize).observe(box)

  return {
    /** @param {import('../state.js').AppState} s */
    update(s) {
      if (!width) resize()
      // Selecting a cell only moves an outline; the base layer needs redrawing only when the
      // trait, the filters or the highlighted range change.
      const key = JSON.stringify([s.trait, s.filters, s.histRange])
      if (key === shownKey) return draw()
      shownKey = key
      drawLegend(s)
      invalidate()
    },
  }
}
