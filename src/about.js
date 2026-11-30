// About page: clicking a prototype sketch shows it bigger, in the same dialog as the bird photos
// of the Explore page (.photo-dialog): it closes with Esc, the × button or a click outside.
const dialog = document.createElement('dialog')
dialog.className = 'photo-dialog'
document.body.append(dialog)
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) dialog.close() // the dialog itself is only hit outside the figure
})

for (const link of document.querySelectorAll('.sketches a')) {
  link.addEventListener('click', (e) => {
    e.preventDefault() // without this script, the link simply opens the image
    const figure = link.closest('figure')
    dialog.innerHTML = `
      <form method="dialog"><button class="close" aria-label="Close">×</button></form>
      <figure>
        <img src="${link.getAttribute('href')}" alt="${link.querySelector('img').alt}">
        <figcaption>${figure.querySelector('figcaption').textContent}</figcaption>
      </figure>`
    dialog.showModal()
  })
}
