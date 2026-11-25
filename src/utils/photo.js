// Species photos from Avicommons (https://github.com/rawcomposition/avicommons).
// Every photo has its own Creative Commons license (photos.json › license), and all of them
// require attribution, so a photo is always shown together with its credit line (see credit()).

const SIZES = [320, 480] // widths used: 320 px, and 480 px for high-density screens

/** Address of a photo at a given width (Avicommons offers 160, 240, 320, 480 and 900). */
export function photoUrl(photo, width = 320) {
  return `https://static.avicommons.org/${photo.code}-${photo.key}-${width}.jpg`
}

/** src and srcset for an <img>. */
export function photoSources(photo) {
  const [small, large] = SIZES
  return { src: photoUrl(photo, small), srcset: `${photoUrl(photo, large)} 2x` }
}

/**
 * Name and legal text of a license written the way photos.json writes it:
 * 'cc-by-nc' (version not given), 'CC BY-NC 2.0', 'CC BY-SA 3.0-de' (version and country), 'cc0'.
 * @returns {{name: string, url: string}}
 */
export function licenseInfo(text) {
  const match = /^cc[ -]?(0|by(?:-nc)?(?:-sa)?)\s*(\d\.\d)?(?:-([a-z]{2}))?$/i.exec(text.trim())
  if (!match) return { name: text, url: 'https://creativecommons.org/licenses/' }
  const kind = match[1].toLowerCase()
  if (kind === '0') {
    return { name: 'CC0', url: 'https://creativecommons.org/publicdomain/zero/1.0/' }
  }
  const version = match[2] ?? '4.0' // no version given: the current one
  const country = match[3] ? `${match[3].toLowerCase()}/` : ''
  const name = `CC ${kind.toUpperCase()}${match[2] ? ` ${match[2]}` : ''}${match[3] ? ` ${match[3].toUpperCase()}` : ''}`
  return { name, url: `https://creativecommons.org/licenses/${kind}/${version}/${country}` }
}

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/**
 * The credit line required by the licenses: who took the photo, under which license (linked),
 * where it comes from, and that it was cropped and resized (done by Avicommons).
 * The photographer's name comes from a file, so it is escaped.
 */
export function credit(photo) {
  const { name, url } = licenseInfo(photo.license)
  const by = photo.by ? escapeHtml(photo.by) : 'Unknown photographer'
  return `Photo: ${by} · <a href="${url}" target="_blank" rel="noopener noreferrer license">${escapeHtml(name)}</a>
    · via <a href="https://avicommons.org" target="_blank" rel="noopener noreferrer">Avicommons</a>
    · cropped and resized by Avicommons`
}
