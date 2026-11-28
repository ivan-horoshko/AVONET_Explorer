// Compare › "Size and shape, to scale": two small charts drawn only from measured values.
// - Wings: one row per species, from the shoulder: a band up to Secondary1 (inner wing), then a
//   triangle up to Wing.Length (the tip, as long as Kipp's distance). The thickness is not data.
// - Beaks: triangles from the beak base, in side view (length × depth) and top view
//   (length × width), overlaid, largest first.
// Each chart has one scale (px per mm) for all species. Built like rangeMap.js:
// createTraitShapes(section, colorVars) builds the section once; update(entries) and resize().
import * as d3 from 'd3'
import { showTooltip, hideTooltip } from './tooltip.js'

const WING = { row: 46, thickness: 14, left: 4, right: 70, minPx: 8 }
const BEAK = { panel: 64, label: 18, left: 10, right: 10, minPx: 4 }
const SCALE_BAR_HEIGHT = 30
const DURATION = 350

export function createTraitShapes(section, colorVars) {
  section.innerHTML = `
    <h3 class="subhead">Size and shape, to scale</h3>
    <div class="trait-shapes">
      <div class="wings-chart">
        <p class="chart-cap">Wing (from the shoulder)</p>
        <svg class="wings" role="img" aria-label="Wings of the compared species, to scale">
          <g class="rows"></g><g class="scale-bar"></g>
        </svg>
      </div>
      <div class="beaks-chart">
        <p class="chart-cap">Beak (from its base)</p>
        <svg class="beaks" role="img" aria-label="Beaks of the compared species, to scale">
          <g class="panels"></g><g class="scale-bar"></g>
        </svg>
        <p class="no-data-list"></p>
      </div>
    </div>
    <p class="note">Drawn to scale from measured traits. Shapes are simplified: wing thickness is
      not measured.</p>`

  const wingsBox = section.querySelector('.wings-chart')
  const beaksBox = section.querySelector('.beaks-chart')
  const wingsSvg = d3.select(section).select('svg.wings')
  const beaksSvg = d3.select(section).select('svg.beaks')
  const noBeakData = section.querySelector('.no-data-list')
  let entries = []
  let drawnWidth = 0

  // Hovering a shape fades the other species in both charts.
  function focus(id) {
    d3.select(section)
      .selectAll('[data-species]')
      .classed('faded', function () {
        return id !== null && Number(this.dataset.species) !== id
      })
  }

  function update(newEntries) {
    entries = newEntries
    render(true)
  }

  // Only a change of width needs a new layout.
  function resize() {
    if (section.clientWidth !== drawnWidth) render(false)
  }

  function render(animate) {
    drawnWidth = section.clientWidth
    if (!drawnWidth || entries.length === 0) return
    const duration = animate ? DURATION : 0
    drawWings(wingsSvg, entries, wingsBox.clientWidth, { colorVars, duration, focus })
    const missing = drawBeaks(beaksSvg, entries, beaksBox.clientWidth, {
      colorVars,
      duration,
      focus,
    })
    noBeakData.textContent = missing.join(' · ')
  }

  return { update, resize }
}

const has = (...values) => values.every((v) => v != null && !Number.isNaN(v))

/* ---------- A. Wings ---------- */

function drawWings(svg, entries, width, { colorVars, duration, focus }) {
  const ok = (s) => has(s.wingLength, s.secondary1)
  const longest = d3.max(entries, ({ species: s }) => (ok(s) ? s.wingLength : null)) ?? 1
  const k = (width - WING.left - WING.right) / longest // px per mm
  const height = entries.length * WING.row + SCALE_BAR_HEIGHT
  svg.attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)

  const t = WING.thickness / 2
  // Band from the shoulder to Secondary1, then a triangle to the tip (Wing.Length).
  const wingPath = (s) => {
    const s1 = Math.min(s.secondary1, s.wingLength) * k
    return `M0,${-t}H${s1}L${s.wingLength * k},0L${s1},${t}H0Z`
  }

  svg
    .select('g.rows')
    .selectAll('g.row')
    .data(entries, (e) => e.species.id)
    .join(
      (enter) =>
        enter
          .append('g')
          .attr('class', 'row')
          .attr('transform', (_, i) => `translate(${WING.left},${i * WING.row + 30})`)
          .attr('opacity', 0)
          .call((g) => {
            g.append('text')
              .attr('class', 'name')
              .attr('y', -t - 6)
            g.append('path').attr('class', 'wing shape')
            g.append('line').attr('class', 'secondary-tick')
            g.append('text').attr('class', 'value').attr('dy', '0.35em')
            g.append('circle').attr('class', 'tiny-mark').attr('r', 3)
          })
          // Named 'fade': a transition without a name would be replaced by the one that
          // moves the row (below), and the row would stay invisible.
          .call((g) => g.transition('fade').duration(duration).attr('opacity', 1)),
      (update) => update,
      (exit) => exit.transition().duration(duration).attr('opacity', 0).remove(),
    )
    .each(function ({ species: s, slot }) {
      const g = d3.select(this).attr('data-species', s.id).style('--c', `var(${colorVars[slot]})`)
      g.select('.name').text(s.name)
      const tr = (sel) => sel.transition().duration(duration)
      if (!ok(s)) {
        g.select('.wing').attr('d', null)
        g.select('.secondary-tick').attr('visibility', 'hidden')
        g.select('.tiny-mark').attr('visibility', 'hidden')
        g.select('.value').attr('x', 0).text('no data')
        return
      }
      const tiny = s.wingLength * k < WING.minPx
      const s1 = Math.min(s.secondary1, s.wingLength) * k
      tr(g.select('.wing')).attr('d', wingPath(s))
      tr(g.select('.secondary-tick'))
        .attr('visibility', tiny ? 'hidden' : 'visible')
        .attr('x1', s1)
        .attr('x2', s1)
        .attr('y1', -t - 3)
        .attr('y2', t + 3)
      g.select('.tiny-mark').attr('visibility', tiny ? 'visible' : 'hidden')
      tr(g.select('.value'))
        .attr('x', Math.max(s.wingLength * k, tiny ? 6 : 0) + 6)
        .text(`${s.wingLength} mm${tiny ? ', too small at this scale' : ''}`)
    })
    .call((rows) =>
      rows
        .transition()
        .duration(duration)
        .attr('transform', (_, i) => `translate(${WING.left},${i * WING.row + 30})`),
    )
    .on('mousemove', (event, { species: s }) => {
      if (!ok(s)) return
      focus(s.id)
      showTooltip(event, wingTip(s))
    })
    .on('mouseleave', () => {
      focus(null)
      hideTooltip()
    })

  scaleBar(svg.select('g.scale-bar'), k, {
    steps: [10, 50, 100, 200],
    x: WING.left,
    y: height - 12,
    maxPx: width / 3,
  })
}

function wingTip(s) {
  return `<b><i>${s.name}</i></b> · Wing<br>
    Wing length: ${s.wingLength} mm<br>
    Secondary1: ${s.secondary1} mm<br>
    Kipp's distance: ${s.kippsDistance ?? '–'} mm<br>
    Hand-wing index: ${s.handWingIndex ?? '–'}<br>
    <em>Higher hand-wing index = more pointed wing, typical of long-distance fliers.</em>`
}

/* ---------- B. Beaks ---------- */

// Returns a line per view where a species has no data (listed under the chart), e.g.
// 'top: no data for Passer domesticus'.
function drawBeaks(svg, entries, width, { colorVars, duration, focus }) {
  const views = [
    { key: 'side', label: 'side: length × depth', base: 'beakDepth' },
    { key: 'top', label: 'top: length × width', base: 'beakWidth' },
  ]
  const ok = (s, base) => has(s.beakLengthCulmen, s[base])
  const all = entries.map((e) => e.species)
  const maxLength = d3.max(all, (s) => s.beakLengthCulmen) ?? 1
  const maxBase = d3.max(all, (s) => Math.max(s.beakDepth ?? 0, s.beakWidth ?? 0)) || 1
  const k = Math.min((width - BEAK.left - BEAK.right) / maxLength, (BEAK.panel - 8) / maxBase) // px per mm
  const height = views.length * (BEAK.label + BEAK.panel) + SCALE_BAR_HEIGHT
  svg.attr('viewBox', `0 0 ${width} ${height}`).attr('height', height)

  const panels = svg
    .select('g.panels')
    .selectAll('g.panel')
    .data(views, (v) => v.key)
    .join((enter) => {
      const g = enter.append('g').attr('class', 'panel')
      g.append('text').attr('class', 'panel-label').attr('y', 12)
      g.append('line').attr('class', 'beak-base')
      g.append('g').attr('class', 'shapes')
      g.append('g').attr('class', 'marks')
      return g
    })
    .attr('transform', (_, i) => `translate(0,${i * (BEAK.label + BEAK.panel)})`)

  panels.each(function (view) {
    const g = d3.select(this)
    const mid = BEAK.label + BEAK.panel / 2 // the beak axis
    g.select('.panel-label').attr('x', BEAK.left).text(view.label)
    g.select('.beak-base')
      .attr('x1', BEAK.left)
      .attr('x2', BEAK.left)
      .attr('y1', BEAK.label + 2)
      .attr('y2', BEAK.label + BEAK.panel - 2)

    // Largest beak first, so the smaller ones are drawn on top of it.
    const shown = entries
      .filter(({ species: s }) => ok(s, view.base))
      .sort((a, b) => area(b.species, view.base) - area(a.species, view.base))
    const triangle = (s) => {
      const half = (s[view.base] * k) / 2
      return `M0,${-half}L${s.beakLengthCulmen * k},0L0,${half}Z`
    }

    g.select('g.shapes')
      .attr('transform', `translate(${BEAK.left},${mid})`)
      .selectAll('path')
      .data(shown, (e) => e.species.id)
      .join(
        (enter) =>
          enter
            .append('path')
            .attr('class', 'beak shape')
            .attr('d', (e) => triangle(e.species))
            .attr('opacity', 0)
            // Named 'fade', so the transition of the shape (below) does not replace it.
            .call((p) => p.transition('fade').duration(duration).attr('opacity', 1)),
        (update) => update,
        (exit) => exit.transition().duration(duration).attr('opacity', 0).remove(),
      )
      .order() // drawing order = sorted order
      .attr('data-species', (e) => e.species.id)
      .style('--c', (e) => `var(${colorVars[e.slot]})`)
      .on('mousemove', (event, { species: s }) => {
        focus(s.id)
        showTooltip(event, beakTip(s))
      })
      .on('mouseleave', () => {
        focus(null)
        hideTooltip()
      })
      .transition()
      .duration(duration)
      .attr('d', (e) => triangle(e.species))

    // A beak too small to see at this scale: a ring at the beak base and its name.
    const tiny = shown.filter(
      ({ species: s }) => Math.max(s.beakLengthCulmen, s[view.base]) * k < BEAK.minPx,
    )
    const marks = g
      .select('g.marks')
      .attr('transform', `translate(${BEAK.left},${mid})`)
      .selectAll('g.tiny')
      .data(tiny, (e) => e.species.id)
      .join((enter) => {
        const m = enter.append('g').attr('class', 'tiny')
        m.append('circle').attr('r', 6)
        m.append('text').attr('x', 10).attr('dy', '0.35em')
        return m
      })
    marks
      .attr('data-species', (e) => e.species.id)
      .style('--c', (e) => `var(${colorVars[e.slot]})`)
      .attr('transform', (_, i) => `translate(0,${i * 12})`)
    marks.select('text').text((e) => e.species.name)
  })

  scaleBar(svg.select('g.scale-bar'), k, {
    steps: [5, 10, 20, 50],
    x: BEAK.left,
    y: height - 12,
    maxPx: width / 2,
  })
  return views
    .map((v) => [v, all.filter((s) => !ok(s, v.base)).map((s) => s.name)])
    .filter(([, names]) => names.length)
    .map(([v, names]) => `${v.key}: no data for ${names.join(', ')}`)
}

const area = (s, base) => s.beakLengthCulmen * s[base]

function beakTip(s) {
  return `<b><i>${s.name}</i></b> · Beak<br>
    Length (culmen): ${s.beakLengthCulmen ?? '–'} mm<br>
    Depth: ${s.beakDepth ?? '–'} mm<br>
    Width: ${s.beakWidth ?? '–'} mm`
}

/* ---------- Scale bar ---------- */

// A bar of the largest length in `steps` (mm) that fits in maxPx, labelled in cm.
function scaleBar(g, k, { steps, x, y, maxPx }) {
  const mm = steps.filter((s) => s * k <= maxPx).pop() ?? steps[0]
  const px = mm * k
  g.selectAll('*').remove()
  g.append('path').attr('d', `M${x},${y - 4}V${y}H${x + px}V${y - 4}`)
  g.append('text')
    .attr('x', x + px + 6)
    .attr('y', y)
    .attr('dy', '0.1em')
    .text(`${(mm / 10).toLocaleString('en-GB')} cm`)
}
