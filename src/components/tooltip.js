// A single tooltip <div> shared by all views (details on demand).

let el = null
// Content and size of the tooltip as last measured. Writing the HTML and reading the size force
// the browser to lay out the page, which is too slow to do on every mouse move: both are redone
// only when the content changes, and a mouse move just moves the tooltip.
let shownHtml = null
let size = { width: 0, height: 0 }

function ensure() {
  if (!el) {
    el = document.createElement('div')
    el.className = 'tooltip'
    el.setAttribute('role', 'tooltip')
    el.hidden = true
    document.body.append(el)
  }
  return el
}

/**
 * Show the tooltip next to the mouse.
 * @param {MouseEvent} event
 * @param {string} html  Content, built only from our own data.
 */
export function showTooltip(event, html) {
  const t = ensure()
  t.hidden = false
  if (html !== shownHtml) {
    t.innerHTML = html
    shownHtml = html
    size = { width: t.offsetWidth, height: t.offsetHeight }
  }
  moveTooltip(event)
}

/** @param {MouseEvent} event */
export function moveTooltip(event) {
  const t = ensure()
  const pad = 12
  // Flip to the other side of the cursor near the window edges so it stays visible.
  const x =
    event.clientX + pad + size.width > window.innerWidth
      ? event.clientX - pad - size.width
      : event.clientX + pad
  const y =
    event.clientY + pad + size.height > window.innerHeight
      ? event.clientY - pad - size.height
      : event.clientY + pad
  t.style.transform = `translate(${x}px, ${y}px)`
}

export function hideTooltip() {
  ensure().hidden = true
}
