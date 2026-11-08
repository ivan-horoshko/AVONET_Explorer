// A single tooltip <div> shared by all views (details on demand).

let el = null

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
  t.innerHTML = html
  t.hidden = false
  moveTooltip(event)
}

/** @param {MouseEvent} event */
export function moveTooltip(event) {
  const t = ensure()
  const pad = 12
  // Flip to the other side of the cursor near the window edges so it stays visible.
  const x =
    event.clientX + pad + t.offsetWidth > window.innerWidth
      ? event.clientX - pad - t.offsetWidth
      : event.clientX + pad
  const y =
    event.clientY + pad + t.offsetHeight > window.innerHeight
      ? event.clientY - pad - t.offsetHeight
      : event.clientY + pad
  t.style.transform = `translate(${x}px, ${y}px)`
}

export function hideTooltip() {
  ensure().hidden = true
}
