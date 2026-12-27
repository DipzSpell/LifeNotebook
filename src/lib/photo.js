/** A square 192 px JPEG as text. Small, because it is saved with the rest of the app's data. */
export async function shrinkPhoto(file) {
  const picture = await createImageBitmap(file)
  const side = Math.min(picture.width, picture.height)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 192
  const brush = canvas.getContext('2d')
  brush.fillStyle = '#fff' // JPEG has no see-through parts
  brush.fillRect(0, 0, 192, 192)
  brush.imageSmoothingQuality = 'high'
  brush.drawImage(picture, (picture.width - side) / 2, (picture.height - side) / 2, side, side, 0, 0, 192, 192)
  return canvas.toDataURL('image/jpeg', 0.85)
}
