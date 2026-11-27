// Calls `callback` when `element` changes size, to redraw a chart at its new size.
// When the element appears (its tab is shown, width 0 -> something) it is drawn at once. Other
// changes (window resized, a side panel sliding open or closed) change the size at every frame,
// and redrawing a whole chart every frame makes the page slow: the callback then runs only once
// the size has stopped changing for `delay` milliseconds.
// Returns a function that stops watching.
export function onResize(element, callback, delay = 120) {
  let timer = null
  let lastWidth = 0
  const observer = new ResizeObserver(() => {
    clearTimeout(timer)
    if (lastWidth === 0) callback()
    else timer = setTimeout(callback, delay)
    lastWidth = element.clientWidth
  })
  observer.observe(element)
  return () => {
    observer.disconnect()
    clearTimeout(timer)
  }
}
