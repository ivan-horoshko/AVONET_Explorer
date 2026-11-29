// Species sounds from xeno-canto (https://xeno-canto.org), one recording per species, chosen by
// scripts/fetch-sounds.py. Only links are stored: the audio and the sonogram are loaded from
// xeno-canto. Every recording has its own Creative Commons license and requires attribution, so
// the player is always shown together with its credit line.

const escapeHtml = (text) =>
  String(text ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )

const link = (url, text) =>
  `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(text)}</a>`

// What the two kinds of sound are (shown in a tooltip).
const KIND_MEANING = {
  Song: 'A longer, often musical sound, mostly used to defend a territory or attract a mate.',
  Call: 'A short, simple sound with a specific use, such as raising the alarm or keeping contact.',
}

/** A line of text in the place of the player (loading, no recording). */
export function soundNote(text) {
  return `<figure class="sound"><p class="sound-note">${text}</p></figure>`
}

/** The credit line required by the license of a recording: who, which license, where. */
export function soundCredit(sound) {
  return `Recording: ${escapeHtml(sound.recordist)} · ${link(sound.license.url, sound.license.name)}
    · ${link(sound.page, `XC${sound.xc_id}`)} on xeno-canto`
}

/** Address of the biggest sonogram of a recording (for the enlarged view), or null. */
export function largeSonogram(sound) {
  return sound.sono?.large ?? sound.sono?.med ?? sound.sono?.small ?? null
}

/** The player of one recording: sonogram, audio controls and credit line. */
export function soundFigure(sound, species) {
  const kind = sound.type === 'song' ? 'Song' : 'Call'
  // "Song · 12 s · recorded in Netherlands"; hovering "Song" or "Call" says what it is.
  const details = [
    `<span class="sound-kind" data-tip="${KIND_MEANING[kind]}">${kind}</span>`,
    sound.length != null && `${escapeHtml(sound.length)} s`,
    // The country where this recording was made, not where the species lives.
    sound.country && `recorded in ${escapeHtml(sound.country)}`,
  ]
    .filter(Boolean)
    .join(' · ')
  // Recorded under another name (eBird or BirdTree taxonomy): say which one.
  const otherName =
    sound.matched_name && sound.matched_name !== species.name
      ? ` · recorded as <i>${escapeHtml(sound.matched_name)}</i>`
      : ''
  // The colour sonogram of the whole recording; the panel shows its beginning (see the CSS).
  const sonogram = largeSonogram(sound)
  // preload="none": nothing is downloaded until the user presses play (some files are large).
  return `<figure class="sound">
    <p class="sound-title">
      <span class="tab-icon" aria-hidden="true"
        style="-webkit-mask-image: url(./icons/music.png); mask-image: url(./icons/music.png)"></span>
      ${details}
    </p>
    ${
      sonogram
        ? `<button type="button" class="sonogram-open" title="Click to enlarge">
             <img class="sonogram" loading="lazy" src="${escapeHtml(sonogram)}"
               alt="Sonogram of the recording: time from left to right, pitch from bottom to top">
           </button>
           <p class="sound-note">Sonogram (spectrogram). Click to enlarge.</p>`
        : ''
    }
    <audio controls preload="none" src="${escapeHtml(sound.file)}"></audio>
    <figcaption>${soundCredit(sound)}${otherName}</figcaption>
  </figure>`
}
